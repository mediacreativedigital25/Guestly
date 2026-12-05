import {
  findUserForAuth,
  jsonResponse,
  normalizePhoneDigits62,
  normalizePhoneTarget,
  sha256Hex,
  supabaseFetch,
  supabaseGetSetting,
  supabaseUpsertSetting,
} from '../_utils';

function maskPhoneForDisplay(raw: string): string {
  const target = normalizePhoneTarget(raw);
  const digits = target.replace(/\D/g, '');
  if (digits.length <= 6) return digits;
  const prefix = digits.slice(0, 4);
  const suffix = digits.slice(-3);
  const hidden = '•'.repeat(Math.max(3, digits.length - 7));
  return `${prefix}${hidden}${suffix}`;
}

async function resolveAdminWhatsappNumber(env: any): Promise<string> {
  try {
    const res = await supabaseFetch(
      env,
      `/settings?or=(id.eq.global,id.eq.${encodeURIComponent('doc:settings:global')})&select=id,data`
    );
    if (res.ok) {
      const rows: any = await res.json().catch(() => []);
      for (const r of rows || []) {
        const raw = r?.data?.adminPhone;
        if (raw && String(raw).replace(/\D/g, '').length >= 9) {
          return normalizePhoneDigits62(String(raw));
        }
      }
    }
  } catch {
    // ignore
  }
  return '6285158636606';
}

async function resolveServerFonnteToken(env: any): Promise<string> {
  if (env?.FONNTE_TOKEN && String(env.FONNTE_TOKEN).trim()) {
    return String(env.FONNTE_TOKEN).trim();
  }
  try {
    const res = await supabaseFetch(
      env,
      `/settings?or=(id.eq.global,id.eq.${encodeURIComponent('doc:settings:global')})&select=id,data`
    );
    if (res.ok) {
      const rows: any = await res.json().catch(() => []);
      for (const r of rows || []) {
        const dbToken = r?.data?.fonnteToken;
        if (dbToken && String(dbToken).trim()) {
          return String(dbToken).trim();
        }
      }
    }
  } catch {
    // ignore
  }
  return '';
}

function randomOtp6(): string {
  const arr = crypto.getRandomValues(new Uint32Array(1));
  return String(100000 + (arr[0] % 900000));
}

export async function onRequestPost(context: any) {
  const { request, env } = context;
  try {
    const body: any = await request.json().catch(() => ({}));
    const trimmed = String(body?.identifier || '').trim();
    if (!trimmed) {
      return jsonResponse(
        { success: false, error: 'Masukkan email atau nomor WhatsApp yang terdaftar.' },
        400
      );
    }

    const adminPhone = await resolveAdminWhatsappNumber(env);
    const user = await findUserForAuth(env, trimmed);
    if (!user) {
      return jsonResponse(
        {
          success: false,
          code: 'ACCOUNT_NOT_FOUND',
          adminPhone,
          error:
            'Akun dengan email atau nomor WhatsApp tersebut tidak ditemukan. Periksa kembali ejaan Anda.',
        },
        404
      );
    }

    if (!user.phone) {
      return jsonResponse({
        success: false,
        code: 'NO_WHATSAPP',
        fallbackAdminWa: true,
        adminPhone,
        userName: user.name,
        userEmail: user.email,
        error:
          'Akun ini belum mendaftarkan nomor WhatsApp, sehingga kode OTP tidak dapat dikirim otomatis. Silakan hubungi Admin via WhatsApp untuk bantuan reset kata sandi.',
      });
    }

    const otpDocId = `doc:password_reset_otp:${user.id}`;
    const existingOtpRow = await supabaseGetSetting(env, otpDocId);

    const nowMs = Date.now();
    const COOLDOWN_MS = 60 * 1000;
    const EXPIRY_MS = 5 * 60 * 1000;
    const maskedPhone = maskPhoneForDisplay(user.phone);

    if (existingOtpRow?.data?.createdAtMs) {
      const elapsed = nowMs - Number(existingOtpRow.data.createdAtMs);
      if (elapsed < COOLDOWN_MS) {
        const retryAfterSec = Math.max(1, Math.ceil((COOLDOWN_MS - elapsed) / 1000));
        return jsonResponse(
          {
            success: false,
            code: 'COOLDOWN',
            retryAfterSec,
            maskedPhone,
            error: `Kode OTP baru saja dikirim ke ${maskedPhone}. Tunggu ${retryAfterSec} detik untuk mengirim ulang.`,
          },
          429
        );
      }
    }

    const token = await resolveServerFonnteToken(env);
    if (!token) {
      return jsonResponse({
        success: false,
        code: 'FONNTE_NOT_CONFIGURED',
        fallbackAdminWa: true,
        adminPhone,
        userName: user.name,
        userEmail: user.email,
        error:
          'Layanan pengiriman OTP WhatsApp otomatis sedang tidak tersedia. Silakan hubungi Admin via WhatsApp untuk reset kata sandi manual.',
      });
    }

    const otpCode = randomOtp6();
    const otpHash = await sha256Hex(`${user.id}:${otpCode.trim()}:guestly-otp-v1`);
    const targetPhone = normalizePhoneTarget(user.phone);

    const message = `🔐 *Kode Reset Kata Sandi Guestly*

Halo Kak *${user.name}*,

Kami menerima permintaan reset kata sandi untuk akun Guestly Anda (*${user.email || maskedPhone}*).

Kode OTP Anda:
*${otpCode}*

⏱️ Berlaku selama *5 menit* (hanya dapat digunakan 1 kali).
⚠️ *Jangan bagikan kode ini kepada siapa pun*, termasuk pihak yang mengaku admin.

Jika Anda tidak merasa meminta reset kata sandi, abaikan pesan ini — kata sandi Anda tetap aman.

─────────────────
*Guestly* · Smart Guest Management`;

    const waBody = new URLSearchParams({
      target: targetPhone,
      message,
      countryCode: '62',
    });

    const waRes = await fetch('https://api.fonnte.com/send', {
      method: 'POST',
      headers: { Authorization: token },
      body: waBody,
    });
    const waResult: any = await waRes.json().catch(() => ({}));

    if (!waResult?.status) {
      return jsonResponse({
        success: false,
        code: 'FONNTE_FAILED',
        fallbackAdminWa: true,
        adminPhone,
        userName: user.name,
        userEmail: user.email,
        error:
          'Pengiriman OTP WhatsApp otomatis sedang terkendala. Silakan hubungi Admin via WhatsApp untuk bantuan reset kata sandi.',
      });
    }

    await supabaseUpsertSetting(env, otpDocId, {
      userId: user.id,
      email: user.email,
      maskedPhone,
      otpHash,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + EXPIRY_MS,
      attempts: 0,
      maxAttempts: 5,
    });

    return jsonResponse({
      success: true,
      maskedPhone,
      expiresInSec: Math.floor(EXPIRY_MS / 1000),
      cooldownSec: Math.floor(COOLDOWN_MS / 1000),
      resolvedEmail: user.email,
    });
  } catch {
    const adminPhone = await resolveAdminWhatsappNumber(env);
    return jsonResponse(
      {
        success: false,
        fallbackAdminWa: true,
        adminPhone,
        error:
          'Terjadi kesalahan saat memproses permintaan reset kata sandi. Silakan coba lagi atau hubungi Admin via WhatsApp.',
      },
      500
    );
  }
}
