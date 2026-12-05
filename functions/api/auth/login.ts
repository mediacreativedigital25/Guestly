import {
  SESSION_TTL_MS,
  buildSessionCookie,
  constantTimeEqualStrings,
  findUserForAuth,
  hashPasswordPbkdf2,
  issueSessionToken,
  jsonResponse,
  supabaseUpsertSetting,
  verifyPasswordPbkdf2,
} from './_utils';

export async function onRequestPost(context: any) {
  try {
    const { request, env } = context;
    const body: any = await request.json().catch(() => ({}));
    const cleanEmail = String(body?.email || '').trim().toLowerCase();
    const plainPassword = String(body?.password || '');

    if (!cleanEmail || !plainPassword) {
      return jsonResponse({ success: false, error: 'Email dan password wajib diisi.' }, 400);
    }

    const found = await findUserForAuth(env, cleanEmail);
    if (!found) {
      return jsonResponse(
        { success: false, error: 'Akun dengan email tersebut tidak ditemukan.' },
        401
      );
    }

    const storedHash =
      typeof found.meta?._passwordHash === 'string' ? found.meta._passwordHash : '';
    const legacyPlain =
      typeof found.meta?._password === 'string' ? found.meta._password : '';

    let isAuthenticated = false;
    let needsUpgradeToPbkdf2 = false;

    if (storedHash.startsWith('pbkdf2:')) {
      isAuthenticated = await verifyPasswordPbkdf2(plainPassword, storedHash);
    } else if (legacyPlain) {
      isAuthenticated = constantTimeEqualStrings(legacyPlain, plainPassword);
      if (isAuthenticated) {
        needsUpgradeToPbkdf2 = true;
      }
    } else if (storedHash) {
      return jsonResponse(
        {
          success: false,
          error:
            'Format kata sandi memerlukan penyetelan ulang. Silakan gunakan menu Lupa Kata Sandi atau hubungi Admin.',
        },
        401
      );
    } else {
      return jsonResponse(
        {
          success: false,
          error:
            'Kata sandi akun belum disetel. Gunakan menu Lupa Kata Sandi atau hubungi Admin.',
        },
        401
      );
    }

    if (!isAuthenticated) {
      return jsonResponse({ success: false, error: 'Password yang Anda masukkan salah.' }, 401);
    }

    if (needsUpgradeToPbkdf2) {
      const upgradedMeta = { ...(found.meta || {}) };
      upgradedMeta._passwordHash = await hashPasswordPbkdf2(plainPassword);
      delete upgradedMeta._password;
      delete upgradedMeta.password;
      upgradedMeta.updatedAt = new Date().toISOString();
      await supabaseUpsertSetting(env, `doc:users:${found.id}`, upgradedMeta, upgradedMeta.updatedAt);
    }

    const token = await issueSessionToken(env, {
      uid: found.id,
      email: found.email,
      role: found.role || 'client',
    });

    return jsonResponse(
      {
        success: true,
        token,
        user: {
          uid: found.id,
          email: found.email,
          displayName: found.name,
          role: found.role || 'client',
        },
      },
      200,
      {
        'Set-Cookie': buildSessionCookie(request, token, Math.floor(SESSION_TTL_MS / 1000)),
      }
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Gagal memproses login.' },
      500
    );
  }
}
