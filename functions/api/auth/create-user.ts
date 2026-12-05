import {
  extractSessionFromRequest,
  findUserForAuth,
  generateUserId,
  hashPasswordPbkdf2,
  jsonResponse,
  supabaseFetch,
  supabaseUpsertSetting,
} from './_utils';

export async function onRequestPost(context: any) {
  try {
    const { request, env } = context;
    const session = await extractSessionFromRequest(request, env);
    if (!session) {
      return jsonResponse(
        { success: false, error: 'Sesi autentikasi tidak valid. Silakan login kembali.' },
        401
      );
    }

    const allowedCreators = ['superadmin', 'owner', 'partner', 'admin', 'client'];
    if (!allowedCreators.includes(session.role)) {
      return jsonResponse(
        { success: false, error: 'Anda tidak memiliki izin membuat akun baru.' },
        403
      );
    }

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
      return jsonResponse({ success: true, uid: existing.id, email: existing.email, existed: true });
    }

    const uid = generateUserId();
    const nowIso = new Date().toISOString();
    const displayName = cleanEmail.split('@')[0] || 'User';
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
        role: 'client',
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
        role: 'client',
        _passwordHash: passwordHash,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      nowIso
    );

    return jsonResponse({ success: true, uid, email: cleanEmail });
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Gagal membuat akun baru.' },
      500
    );
  }
}
