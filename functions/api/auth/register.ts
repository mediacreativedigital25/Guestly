import {
  SESSION_TTL_MS,
  buildSessionCookie,
  findUserForAuth,
  generateUserId,
  hashPasswordPbkdf2,
  issueSessionToken,
  jsonResponse,
  supabaseFetch,
  supabaseUpsertSetting,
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
    if (plainPassword.length < 6) {
      return jsonResponse({ success: false, error: 'Password minimal 6 karakter.' }, 400);
    }

    const existing = await findUserForAuth(env, cleanEmail);
    if (existing) {
      return jsonResponse(
        { success: false, error: 'Email sudah terdaftar. Silakan gunakan email lain atau login.' },
        409
      );
    }

    const uid = generateUserId();
    const role = cleanEmail === '64.iklas@gmail.com' ? 'superadmin' : 'client';
    const displayName = String(body?.name || cleanEmail.split('@')[0] || 'User').trim();
    const nowIso = new Date().toISOString();
    const passwordHash = await hashPasswordPbkdf2(plainPassword);

    await supabaseFetch(env, '/users?on_conflict=id', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        id: uid,
        email: cleanEmail,
        name: displayName,
        role,
        updated_at: nowIso,
      }),
    });

    await supabaseUpsertSetting(
      env,
      `doc:users:${uid}`,
      {
        id: uid,
        uid,
        email: cleanEmail,
        name: displayName,
        role,
        _passwordHash: passwordHash,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      nowIso
    );

    const token = await issueSessionToken(env, { uid, email: cleanEmail, role });

    return jsonResponse(
      {
        success: true,
        token,
        user: { uid, email: cleanEmail, displayName, role },
      },
      200,
      {
        'Set-Cookie': buildSessionCookie(request, token, Math.floor(SESSION_TTL_MS / 1000)),
      }
    );
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Gagal mendaftarkan akun.' },
      500
    );
  }
}
