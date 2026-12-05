import {
  buildSessionCookie,
  extractRawTokenFromRequest,
  jsonResponse,
  revokeSessionToken,
} from './_utils';

export async function onRequestPost(context: any) {
  const { request, env } = context;
  const rawToken = extractRawTokenFromRequest(request);
  if (rawToken) {
    await revokeSessionToken(env, rawToken);
  }
  return jsonResponse({ success: true }, 200, {
    'Set-Cookie': buildSessionCookie(request, '', 0),
  });
}
