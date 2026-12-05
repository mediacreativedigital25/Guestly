import { extractSessionFromRequest, jsonResponse, supabaseGetSetting } from '../auth/_utils';

export async function onRequest(context: any) {
  const { request, env, next } = context;
  const url = new URL(request.url);

  // Skip authentication for health, proxy, wa-thumbnail, and r2 public media endpoints
  if (
    url.pathname === '/api/media/health' ||
    url.pathname === '/api/media/proxy' ||
    url.pathname.startsWith('/api/media/wa-thumbnail/') ||
    url.pathname.startsWith('/api/media/r2/')
  ) {
    return next();
  }

  const session = await extractSessionFromRequest(request, env);
  if (!session) {
    return jsonResponse(
      {
        success: false,
        error: { message: 'Sesi autentikasi tidak valid. Silakan login kembali.', code: 'UNAUTHORIZED' },
      },
      401
    );
  }

  let role = session.role || 'client';
  let tenantId = session.uid;
  try {
    const metaRow = await supabaseGetSetting(env, `doc:users:${session.uid}`);
    const meta = metaRow?.data || {};
    if (meta.role) role = String(meta.role);
    if (meta.partnerId) tenantId = String(meta.partnerId);
  } catch {
    // keep verified session claims on transient read error
  }

  context.data = context.data || {};
  context.data.user = {
    uid: session.uid,
    sub: session.uid,
    email: session.email,
    role,
    tenantId,
  };

  return next();
}
