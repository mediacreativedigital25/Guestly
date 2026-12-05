import {
  buildSessionCookie,
  extractRawTokenFromRequest,
  extractSessionFromRequest,
  issueSessionToken,
  jsonResponse,
  revokeSessionToken,
  supabaseFetch,
  supabaseGetSetting,
} from './_utils';

export async function onRequestGet(context: any) {
  const { request, env } = context;
  const session = await extractSessionFromRequest(request, env);
  if (!session) {
    return jsonResponse({ success: false, authenticated: false }, 401);
  }

  try {
    const [uRes, metaRow] = await Promise.all([
      supabaseFetch(
        env,
        `/users?id=eq.${encodeURIComponent(session.uid)}&select=id,email,name,role&limit=1`
      ),
      supabaseGetSetting(env, `doc:users:${session.uid}`),
    ]);

    let userRow: any = null;
    if (uRes.ok) {
      const uRows: any = await uRes.json().catch(() => []);
      userRow = Array.isArray(uRows) && uRows.length > 0 ? uRows[0] : null;
    }

    const meta = metaRow?.data || {};
    const role = meta.role || userRow?.role || session.role || 'client';
    const isUnlimited =
      role === 'superadmin' || role === 'greeting' || meta.staffType === 'greeting';

    if (!isUnlimited && meta.sessionRevoked) {
      const rawToken = extractRawTokenFromRequest(request);
      if (rawToken) await revokeSessionToken(env, rawToken);
      return jsonResponse(
        { success: false, authenticated: false, revoked: true },
        401,
        { 'Set-Cookie': buildSessionCookie(request, '', 0) }
      );
    }

    const rawToken = extractRawTokenFromRequest(request);
    const activeToken =
      rawToken && rawToken.startsWith('sess_')
        ? rawToken
        : await issueSessionToken(env, {
            uid: session.uid,
            email: meta.email || userRow?.email || session.email,
            role,
          });

    return jsonResponse({
      success: true,
      authenticated: true,
      token: activeToken,
      user: {
        uid: session.uid,
        email: meta.email || userRow?.email || session.email,
        displayName: meta.name || userRow?.name || 'User',
        role,
      },
    });
  } catch {
    const rawToken = extractRawTokenFromRequest(request);
    return jsonResponse({
      success: true,
      authenticated: true,
      token:
        rawToken ||
        (await issueSessionToken(env, {
          uid: session.uid,
          email: session.email,
          role: session.role,
        })),
      user: {
        uid: session.uid,
        email: session.email,
        displayName: session.email,
        role: session.role,
      },
    });
  }
}
