import {
  extractSessionFromRequest,
  hashPasswordPbkdf2,
  jsonResponse,
  supabaseGetSetting,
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

    const body: any = await request.json().catch(() => ({}));
    const resolvedUid = String(body?.targetUid || session.uid).trim();
    const cleanPassword = String(body?.newPassword || '');
    if (cleanPassword.length < 6) {
      return jsonResponse({ success: false, error: 'Password baru minimal 6 karakter.' }, 400);
    }

    const isSelf = resolvedUid === session.uid;
    const canManageOthers = ['superadmin', 'owner', 'partner', 'admin'].includes(session.role);
    if (!isSelf && !canManageOthers) {
      return jsonResponse(
        { success: false, error: 'Anda tidak memiliki izin mengubah password pengguna lain.' },
        403
      );
    }

    const userDocId = `doc:users:${resolvedUid}`;
    const metaRow = await supabaseGetSetting(env, userDocId);

    if (!isSelf && session.role !== 'superadmin') {
      const callerMetaRow = await supabaseGetSetting(env, `doc:users:${session.uid}`);
      const callerPartnerId = callerMetaRow?.data?.partnerId || session.uid;
      const targetPartnerId = metaRow?.data?.partnerId;
      if (targetPartnerId && targetPartnerId !== callerPartnerId) {
        return jsonResponse(
          { success: false, error: 'Pengguna tidak berada di bawah bisnis Anda.' },
          403
        );
      }
    }

    const nowIso = new Date().toISOString();
    const nextMeta: Record<string, any> = {
      ...(metaRow?.data || {}),
      _passwordHash: await hashPasswordPbkdf2(cleanPassword),
      updatedAt: nowIso,
    };
    delete nextMeta._password;
    delete nextMeta.password;

    const ok = await supabaseUpsertSetting(env, userDocId, nextMeta, nowIso);
    if (!ok) {
      return jsonResponse({ success: false, error: 'Gagal menyimpan kata sandi baru.' }, 500);
    }

    return jsonResponse({ success: true });
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Gagal memperbarui kata sandi.' },
      500
    );
  }
}
