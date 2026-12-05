function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, Array.from(chunk));
  }
  return btoa(binary);
}

function guessMimeFromUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  return 'image/jpeg';
}

function isPrivateOrLocalHostname(rawHost: string): boolean {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // Block raw IPv4 private/loopback/link-local ranges
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((n) => isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  // Block raw IPv6 loopback / ULA / link-local literals
  if (host.includes(':')) {
    if (host === '::' || host === '::1') return true;
    if (
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe8') ||
      host.startsWith('fe9') ||
      host.startsWith('fea') ||
      host.startsWith('feb') ||
      host.includes('::ffff:')
    ) {
      return true;
    }
  }

  return false;
}

function isAllowedPublicImageUrl(rawUrl: string, sameOriginHost: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  if (parsed.username || parsed.password) {
    return false;
  }
  if (parsed.host === sameOriginHost) {
    return true;
  }
  return !isPrivateOrLocalHostname(parsed.hostname);
}

export async function onRequestGet(context: any) {
  const { request, env } = context;
  const corsHeaders = {
    'Content-Type': 'application/json',
    'Cache-Control': 'public, max-age=86400',
  };

  try {
    const reqUrl = new URL(request.url);
    const targetUrl = (reqUrl.searchParams.get('url') || '').trim();
    if (!targetUrl) {
      return new Response(
        JSON.stringify({ success: false, error: 'Missing url parameter' }),
        { status: 400, headers: corsHeaders }
      );
    }

    if (targetUrl.startsWith('data:image/')) {
      return new Response(
        JSON.stringify({ success: true, dataUrl: targetUrl }),
        { status: 200, headers: corsHeaders }
      );
    }

    const r2KeyMatch =
      targetUrl.match(/^https?:\/\/cdn\.guestly\.yulovi\.com\/+(.+)$/i) ||
      targetUrl.match(/^\/api\/media\/r2\/+(.+)$/i);
    const r2Key = r2KeyMatch?.[1] ? decodeURIComponent(r2KeyMatch[1]) : null;
    if (r2Key && (r2Key.includes('..') || r2Key.includes('\0'))) {
      return new Response(
        JSON.stringify({ success: false, error: 'Invalid media key' }),
        { status: 400, headers: corsHeaders }
      );
    }

    // 1. If R2_BUCKET binding is available on Cloudflare Pages, read directly from R2
    if (r2Key && env?.R2_BUCKET) {
      try {
        const obj = await env.R2_BUCKET.get(r2Key);
        if (obj) {
          const buf = await obj.arrayBuffer();
          const mime = obj.httpMetadata?.contentType || guessMimeFromUrl(r2Key);
          const b64 = arrayBufferToBase64(buf);
          return new Response(
            JSON.stringify({ success: true, dataUrl: `data:${mime};base64,${b64}` }),
            { status: 200, headers: corsHeaders }
          );
        }
      } catch {
        // fallback to HTTP fetch below
      }
    }

    // 2. Fetch via HTTP (resolving relative paths against CDN or origin)
    let fetchUrl = targetUrl;
    if (r2Key) {
      const cdnDomain = (
        env?.CDN_DOMAIN ||
        env?.R2_PUBLIC_URL ||
        'https://cdn.guestly.yulovi.com'
      ).replace(/\/+$/, '');
      fetchUrl = `${cdnDomain}/${r2Key}`;
    } else if (targetUrl.startsWith('/')) {
      fetchUrl = `${reqUrl.origin}${targetUrl}`;
    }

    if (!isAllowedPublicImageUrl(fetchUrl, reqUrl.host)) {
      return new Response(
        JSON.stringify({ success: false, error: 'URL tidak diizinkan untuk proxy media.' }),
        { status: 403, headers: corsHeaders }
      );
    }

    const response = await fetch(fetchUrl, {
      redirect: 'error',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GuestlyCardExporter/1.0)',
        Accept: 'image/*,*/*;q=0.8',
      },
    });

    if (!response.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Upstream returned ${response.status}`,
        }),
        { status: response.status, headers: corsHeaders }
      );
    }

    const rawCt = (response.headers.get('content-type') || '').toLowerCase();
    if (rawCt && !rawCt.startsWith('image/') && !rawCt.includes('octet-stream')) {
      return new Response(
        JSON.stringify({ success: false, error: 'Upstream media bukan gambar yang valid.' }),
        { status: 415, headers: corsHeaders }
      );
    }

    const contentType = rawCt || guessMimeFromUrl(fetchUrl);
    const buf = await response.arrayBuffer();
    if (buf.byteLength > 15 * 1024 * 1024) {
      return new Response(
        JSON.stringify({ success: false, error: 'Ukuran media melebihi batas 15MB.' }),
        { status: 413, headers: corsHeaders }
      );
    }
    const b64 = arrayBufferToBase64(buf);

    return new Response(
      JSON.stringify({
        success: true,
        dataUrl: `data:${contentType};base64,${b64}`,
      }),
      { status: 200, headers: corsHeaders }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err?.message || 'Proxy error',
      }),
      { status: 500, headers: corsHeaders }
    );
  }
}
