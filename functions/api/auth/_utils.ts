const SUPABASE_URL = 'https://ryixdkgfunuhwxwiivyh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_2We9njw3nI0zZqCwkYTvuA_1PargAED';

export const SESSION_COOKIE_NAME = 'guestly_session';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

export interface SessionPayload {
  uid: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

export function getSupabaseConfig(env: any): { url: string; key: string } {
  const url = String(env?.VITE_SUPABASE_URL || env?.SUPABASE_URL || SUPABASE_URL).replace(/\/+$/, '');
  const key = String(
    env?.SUPABASE_SERVICE_ROLE_KEY || env?.VITE_SUPABASE_ANON_KEY || SUPABASE_ANON_KEY
  ).trim();
  return { url, key };
}

export async function supabaseFetch(
  env: any,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const { url, key } = getSupabaseConfig(env);
  const headers = new Headers(init.headers || {});
  headers.set('apikey', key);
  headers.set('Authorization', `Bearer ${key}`);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  return fetch(`${url}/rest/v1${path}`, { ...init, headers });
}

export async function supabaseUpsertSetting(
  env: any,
  id: string,
  data: Record<string, any>,
  updatedAt?: string
): Promise<boolean> {
  const res = await supabaseFetch(env, '/settings?on_conflict=id', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      id,
      data,
      updated_at: updatedAt || new Date().toISOString(),
    }),
  });
  return res.ok;
}

export async function supabaseGetSetting(env: any, id: string): Promise<any | null> {
  const res = await supabaseFetch(
    env,
    `/settings?id=eq.${encodeURIComponent(id)}&select=id,data&limit=1`
  );
  if (!res.ok) return null;
  const rows: any = await res.json().catch(() => []);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

export async function supabaseDeleteSetting(env: any, id: string): Promise<void> {
  await supabaseFetch(env, `/settings?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).catch(() => {});
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = String(hex || '').trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

export function constantTimeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
  const enc = new TextEncoder();
  return constantTimeEqualBytes(enc.encode(a), enc.encode(b));
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return bytesToHex(new Uint8Array(buf));
}

export async function hashPasswordPbkdf2(plain: string, iterations = 100000): Promise<string> {
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(saltBytes);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(plain),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  const hashHex = bytesToHex(new Uint8Array(derivedBits));
  return `pbkdf2:${iterations}:${saltHex}:${hashHex}`;
}

export async function verifyPasswordPbkdf2(plain: string, storedHash: string): Promise<boolean> {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!iterations || iterations < 1000 || !saltHex || !expectedHex) return false;

  try {
    const saltBytes = hexToBytes(saltHex);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(plain),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derivedBits = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      256
    );
    return constantTimeEqualBytes(new Uint8Array(derivedBits), hexToBytes(expectedHex));
  } catch {
    return false;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? '' : '='.repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function signHmacBase64Url(secret: string, bodyB64: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(bodyB64));
  return toBase64Url(new Uint8Array(sig));
}

export async function issueSessionToken(
  env: any,
  payload: { uid: string; email: string; role: string }
): Promise<string> {
  const now = Date.now();
  const fullPayload: SessionPayload = {
    uid: payload.uid,
    email: payload.email,
    role: payload.role,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };

  const secret = String(env?.SESSION_SECRET || '').trim();
  if (secret) {
    const bodyB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
    const sigB64 = await signHmacBase64Url(secret, bodyB64);
    return `${bodyB64}.${sigB64}`;
  }

  // Stateless Cloudflare Workers without SESSION_SECRET: store SHA-256 hash of 256-bit opaque token
  const rawToken = `sess_${bytesToHex(crypto.getRandomValues(new Uint8Array(32)))}`;
  const tokenHash = await sha256Hex(rawToken);
  await supabaseUpsertSetting(env, `doc:auth_sessions:${tokenHash}`, fullPayload);
  return rawToken;
}

export async function verifySessionToken(env: any, token: string): Promise<SessionPayload | null> {
  const raw = String(token || '').trim();
  if (!raw) return null;

  if (raw.startsWith('sess_')) {
    const tokenHash = await sha256Hex(raw);
    const row = await supabaseGetSetting(env, `doc:auth_sessions:${tokenHash}`);
    const data = row?.data;
    if (!data?.uid || typeof data.exp !== 'number' || data.exp <= Date.now()) {
      if (row) {
        await supabaseDeleteSetting(env, `doc:auth_sessions:${tokenHash}`);
      }
      return null;
    }
    return data as SessionPayload;
  }

  const secret = String(env?.SESSION_SECRET || '').trim();
  const dotIdx = raw.indexOf('.');
  if (!secret || dotIdx <= 0) return null;

  const bodyB64 = raw.slice(0, dotIdx);
  const sigB64 = raw.slice(dotIdx + 1);
  if (!bodyB64 || !sigB64) return null;

  try {
    const expectedSig = await signHmacBase64Url(secret, bodyB64);
    if (!constantTimeEqualStrings(sigB64, expectedSig)) return null;
    const decoded = new TextDecoder().decode(fromBase64Url(bodyB64));
    const parsed = JSON.parse(decoded);
    if (!parsed?.uid || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed as SessionPayload;
  } catch {
    return null;
  }
}

export async function revokeSessionToken(env: any, token: string): Promise<void> {
  const raw = String(token || '').trim();
  if (raw.startsWith('sess_')) {
    const tokenHash = await sha256Hex(raw);
    await supabaseDeleteSetting(env, `doc:auth_sessions:${tokenHash}`);
  }
}

export function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get('cookie') || '';
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function buildSessionCookie(request: Request, value: string, maxAgeSec: number): string {
  const url = new URL(request.url);
  const proto = String(request.headers.get('x-forwarded-proto') || url.protocol || '').toLowerCase();
  const isHttps = proto.includes('https');
  const encoded = encodeURIComponent(value);
  if (isHttps) {
    return `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; Max-Age=${maxAgeSec}; SameSite=None; Secure; Partitioned`;
  }
  return `${SESSION_COOKIE_NAME}=${encoded}; Path=/; HttpOnly; Max-Age=${maxAgeSec}; SameSite=Lax`;
}

export function extractRawTokenFromRequest(request: Request): string {
  const xAuth = (request.headers.get('X-Auth-Token') || '').trim();
  const authHdr = (request.headers.get('Authorization') || '').trim();
  const bearer = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';
  if (xAuth) return xAuth;
  if (bearer) return bearer;
  const cookies = parseCookies(request);
  return cookies[SESSION_COOKIE_NAME] || '';
}

export async function extractSessionFromRequest(
  request: Request,
  env: any
): Promise<SessionPayload | null> {
  const xAuth = (request.headers.get('X-Auth-Token') || '').trim();
  const authHdr = (request.headers.get('Authorization') || '').trim();
  const bearer = authHdr.toLowerCase().startsWith('bearer ') ? authHdr.slice(7).trim() : '';

  for (const candidate of [xAuth, bearer]) {
    if (candidate) {
      const verified = await verifySessionToken(env, candidate);
      if (verified) return verified;
    }
  }

  const cookies = parseCookies(request);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    const isMutating = !['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase());
    if (isMutating) {
      const origin = (request.headers.get('origin') || '').trim();
      const host = new URL(request.url).host;
      const hasCustomHeader = Boolean(
        request.headers.get('x-requested-with') || request.headers.get('x-auth-token')
      );
      let sameHostOrigin = true;
      if (origin && host) {
        try {
          sameHostOrigin = new URL(origin).host === host;
        } catch {
          sameHostOrigin = false;
        }
      }
      if (!sameHostOrigin && !hasCustomHeader) {
        return null;
      }
    }
    return verifySessionToken(env, cookieToken);
  }
  return null;
}

export function normalizePhoneDigits62(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function normalizePhoneTarget(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase().includes('@g.us')) return trimmed.replace(/\s+/g, '');
  const cleaned = trimmed.replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+62')) return '0' + cleaned.slice(3);
  if (cleaned.startsWith('62') && cleaned.length > 9) return '0' + cleaned.slice(2);
  return cleaned;
}

export function extractUserPhone(userRow: any, meta: any): string {
  const candidates = [
    meta?.phone,
    meta?.whatsapp,
    meta?.whatsappNumber,
    meta?.phoneNumber,
    meta?.noWa,
    userRow?.phone,
    userRow?.whatsapp,
  ];
  for (const c of candidates) {
    const str = String(c || '').trim();
    const digits = str.replace(/\D/g, '');
    if (digits.length >= 9) return str;
  }
  return '';
}

export async function findUserForAuth(
  env: any,
  identifier: string
): Promise<{
  id: string;
  email: string;
  name: string;
  phone: string;
  role: string;
  meta: any;
} | null> {
  const trimmed = String(identifier || '').trim();
  if (!trimmed) return null;
  const isEmail = trimmed.includes('@');
  const cleanEmail = trimmed.toLowerCase();
  const cleanPhone62 = !isEmail ? normalizePhoneDigits62(trimmed) : '';

  if (isEmail) {
    const uRes = await supabaseFetch(
      env,
      `/users?email=ilike.${encodeURIComponent(cleanEmail)}&select=*&limit=1`
    );
    if (uRes.ok) {
      const uRows: any = await uRes.json().catch(() => []);
      const userRow = Array.isArray(uRows) && uRows.length > 0 ? uRows[0] : null;
      if (userRow) {
        const metaRow = await supabaseGetSetting(env, `doc:users:${userRow.id}`);
        const meta = metaRow?.data || {};
        return {
          id: userRow.id,
          email: userRow.email || meta.email || cleanEmail,
          name: meta.name || userRow.name || 'Pengguna',
          phone: extractUserPhone(userRow, meta),
          role: meta.role || userRow.role || 'client',
          meta,
        };
      }
    }
  }

  const mRes = await supabaseFetch(
    env,
    `/settings?id=like.${encodeURIComponent('doc:users:%')}&select=id,data`
  );
  if (mRes.ok) {
    const metaRows: any = await mRes.json().catch(() => []);
    for (const row of metaRows || []) {
      const d = row?.data || {};
      const uid = String(row.id || '').replace('doc:users:', '');
      if (!uid) continue;

      if (isEmail) {
        if (d.email && String(d.email).trim().toLowerCase() === cleanEmail) {
          return {
            id: uid,
            email: d.email,
            name: d.name || 'Pengguna',
            phone: extractUserPhone(null, d),
            role: d.role || 'client',
            meta: d,
          };
        }
      } else if (cleanPhone62.length >= 9) {
        const extracted = extractUserPhone(null, d);
        if (extracted && normalizePhoneDigits62(extracted) === cleanPhone62) {
          return {
            id: uid,
            email: d.email || '',
            name: d.name || 'Pengguna',
            phone: extracted,
            role: d.role || 'client',
            meta: d,
          };
        }
      }
    }
  }

  return null;
}

export function generateUserId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  let id = '';
  for (let i = 0; i < 20; i++) {
    id += chars.charAt(bytes[i] % chars.length);
  }
  return id;
}

export function jsonResponse(body: any, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });
}
