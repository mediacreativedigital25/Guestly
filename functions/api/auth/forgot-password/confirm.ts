import {
  constantTimeEqualStrings,
  findUserForAuth,
  hashPasswordPbkdf2,
  jsonResponse,
  normalizePhoneDigits62,
  normalizePhoneTarget,
  sha256Hex,
  supabaseDeleteSetting,
  supabaseFetch,
  supabaseGetSetting,
  supabaseUpsertSetting,
} from '../_utils';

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

export async function onRequestPost(context: any) {
  const { request, env } = context;
  try {
    const body: any = await request.json().catch(() => ({}));
    const trimmedId = String(body?.identifier || '').trim();
    const cleanOtp = String(body?.otp || '').replace(/\D/g, '').trim();
    const cleanPassword = String(body?.newPassword || '');

    if (!trimmedId || !cleanOtp || !cleanPassword) {
      return jsonResponse(
        { success: false, error: 'Lengkapi kode OTP dan kata sandi baru Anda.' },
        400
      );
    }

    if (!/^\d{6}$/.test(cleanOtp)) {
      return jsonResponse({ success: false, error: 'Kode OTP harus berupa 6 digit angka.' }, 400);
    }

    if (cleanPassword.length < 6) {
      return jsonResponse(
        { success: false, error: 'Kata sandi baru minimal harus 6 karakter.' },
        400
      );
    }

    const user = await findUserForAuth(env, trimmedId);
    if (!user) {
      return jsonResponse(
        { success: false, error: 'Akun tidak ditemukan. Silakan ulangi proses dari awal.' },
        404
      );
    }

    const otpDocId = `doc:password_reset_otp:${user.id}`;
    const otpRow = await supabaseGetSetting(env, otpDocId);
    const otpData = otpRow?.data;
    if (!otpData || !otpData.otpHash) {
      return jsonResponse(
        {
          success: false,
          error: 'Kode OTP tidak ditemukan atau sudah digunakan. Silakan minta kode OTP baru.',
        },
        400
      );
    }

    const nowMs = Date.now();
    if (nowMs > Number(otpData.expiresAtMs || 0)) {
      await supabaseDeleteSetting(env, otpDocId);
      return jsonResponse(
        {
          success: false,
          code: 'OTP_EXPIRED',
          error: 'Kode OTP sudah kedaluwarsa (lebih dari 5 menit). Silakan minta kode OTP baru.',
        },
        400
      );
    }

    const currentAttempts = Number(otpData.attempts || 0);
    const maxAttempts = Number(otpData.maxAttempts || 5);
    if (currentAttempts >= maxAttempts) {
      await supabaseDeleteSetting(env, otpDocId);
      return jsonResponse(
        {
          success: false,
          code: 'OTP_LOCKED',
          error: 'Terlalu banyak percobaan kode OTP yang salah. Silakan minta kode OTP baru.',
        },
        400
      );
    }

    const incomingHash = await sha256Hex(`${user.id}:${cleanOtp.trim()}:guestly-otp-v1`);
    const isMatch = constantTimeEqualStrings(String(otpData.otpHash), incomingHash);

    if (!isMatch) {
      const nextAttempts = currentAttempts + 1;
      const remaining = Math.max(0, maxAttempts - nextAttempts);
      if (remaining === 0) {
        await supabaseDeleteSetting(env, otpDocId);
        return jsonResponse(
          {
            success: false,
            code: 'OTP_LOCKED',
            error: 'Kode OTP salah dan batas percobaan habis. Silakan minta kode OTP baru.',
          },
          400
        );
      }
      await supabaseUpsertSetting(env, otpDocId, { ...otpData, attempts: nextAttempts });
      return jsonResponse(
        {
          success: false,
          code: 'OTP_INVALID',
          error: `Kode OTP tidak sesuai. Sisa percobaan: ${remaining}x.`,
        },
        400
      );
    }

    const nowIso = new Date().toISOString();
    const userDocId = `doc:users:${user.id}`;
    const latestUserMetaRow = await supabaseGetSetting(env, userDocId);

    const updatedUserMeta: Record<string, any> = {
      ...(latestUserMetaRow?.data || user.meta || {}),
      id: user.id,
      email: user.email,
      name: user.name,
      _passwordHash: await hashPasswordPbkdf2(cleanPassword),
      activeDevices: [],
      activeDeviceId: null,
      activeDeviceName: null,
      sessionRevoked: true,
      passwordResetAt: nowIso,
      updatedAt: nowIso,
    };
    delete updatedUserMeta._password;
    delete updatedUserMeta.password;

    const updated = await supabaseUpsertSetting(env, userDocId, updatedUserMeta, nowIso);
    if (!updated) {
      return jsonResponse(
        { success: false, error: 'Gagal memperbarui kata sandi. Silakan coba lagi.' },
        500
      );
    }

    await supabaseFetch(env, `/users?id=eq.${encodeURIComponent(user.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updated_at: nowIso }),
    }).catch(() => {});

    await supabaseDeleteSetting(env, otpDocId);

    if (user.phone) {
      const token = await resolveServerFonnteToken(env);
      if (token) {
        const chars = Array.from(cleanPassword);
        const maskedPassword =
          chars.length >= 8
            ? `${chars.slice(0, 2).join('')}${'•'.repeat(Math.max(4, chars.length - 4))}${chars.slice(-2).join('')}`
            : chars.length >= 3
            ? `${chars[0]}${'•'.repeat(Math.max(4, chars.length - 2))}${chars[chars.length - 1]}`
            : '••••••';

        const adminPhone62 = await resolveAdminWhatsappNumber(env);
        const d = String(adminPhone62 || '').replace(/\D/g, '');
        const local = d.startsWith('62') ? '0' + d.slice(2) : d;
        const adminPhoneDisplay =
          local.length >= 10
            ? `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`
            : local || '0851-5863-6606';

        const origin = env?.APP_URL || new URL(request.url).origin || 'https://guestly.yulovi.com';
        const loginUrl = `${String(origin).replace(/\/+$/, '')}/auth/login`;
        const formattedTimeWib =
          new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
            .format(new Date())
            .replace(/\./g, ':') + ' WIB';

        const confirmMsg = `✅ *Kata Sandi Guestly Berhasil Diperbarui*

Halo Kak *${user.name}*,

Kata sandi akun Guestly Anda telah berhasil diperbarui pada *${formattedTimeWib}*. Berikut ringkasan akses akun Anda:

📧 *Username / Email* : ${user.email || user.phone}
🔑 *Kata Sandi Baru* : ${maskedPassword} _(${chars.length} karakter — disamarkan demi keamanan)_
🌐 *Link Login* : ${loginUrl}

🔒 Demi keamanan akun, seluruh sesi login pada perangkat lama telah otomatis dikeluarkan. Silakan masuk kembali menggunakan kata sandi baru Anda.

Jika Anda *tidak merasa* melakukan perubahan ini, segera hubungi Admin Guestly:
📞 ${adminPhoneDisplay}

─────────────────
*Guestly*
Smart Digital Guestbook & Event Management`;

        const targetPhone = normalizePhoneTarget(user.phone);
        if (targetPhone) {
          context.waitUntil(
            fetch('https://api.fonnte.com/send', {
              method: 'POST',
              headers: { Authorization: token },
              body: new URLSearchParams({
                target: targetPhone,
                message: confirmMsg,
                countryCode: '62',
              }),
            }).catch(() => {})
          );
        }
      }
    }

    return jsonResponse({
      success: true,
      email: user.email,
      message: 'Kata sandi berhasil diperbarui dan semua sesi perangkat lama telah dikeluarkan.',
    });
  } catch {
    return jsonResponse(
      {
        success: false,
        error: 'Gagal memperbarui kata sandi. Silakan coba lagi beberapa saat.',
      },
      500
    );
  }
}
