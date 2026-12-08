// Cloudflare Pages Function: /api/fetch
// 策略：1) 边缘缓存检查 -> 2) 服务端直接访问目标地址并提取正文 -> 3) 遇反爬/403/429/空壳/异常则降级使用 r.jina.ai

const BLOCKED_HOST_RE = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/i;
const PRIVATE_172_RE = /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/;

function isSafePublicUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch (_) {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  if (!host || BLOCKED_HOST_RE.test(host) || PRIVATE_172_RE.test(host) || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  return u.href;
}

function htmlToReadableText(html) {
  const raw = String(html || '');
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    : '';

  let body = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(?:nav|footer|header|aside)[^>]*>[\s\S]*?<\/(?:nav|footer|header|aside)>/gi, ' ')
    .replace(/<\/(?:p|div|li|h[1-6]|tr|blockquote|section|article|br)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  const lines = body
    .split('\n')
    .map((ln) => ln.replace(/[ \t]+/g, ' ').trim())
    .filter((ln) => ln.length >= 2);

  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return (title ? `# ${title}\n\n` : '') + text;
}

async function fetchWithTimeout(url, init, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  let rawUrl = '';
  let withImages = false;
  if (request.method === 'GET') {
    const reqUrl = new URL(request.url);
    rawUrl = reqUrl.searchParams.get('url') || '';
    withImages = reqUrl.searchParams.get('images') === '1';
  } else if (request.method === 'POST') {
    try {
      const body = await request.json();
      rawUrl = body && body.url ? String(body.url) : '';
      withImages = !!(body && body.images);
    } catch (_) {}
  } else {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  const safeUrl = isSafePublicUrl(rawUrl);
  if (!safeUrl) {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid or restricted URL' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  // 1) 边缘缓存检查（10 分钟）
  const cache = caches.default;
  const cacheKey = new Request(`https://ayn-edge-cache.local/fetch?url=${encodeURIComponent(safeUrl)}&img=${withImages ? 1 : 0}`);
  const cached = await cache.match(cacheKey);
  if (cached) {
    const res = new Response(cached.body, cached);
    res.headers.set('X-Cache', 'HIT');
    return res;
  }

  // 2) 先正常直接访问目标地址
  try {
    const directResp = await fetchWithTimeout(safeUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,text/plain,text/markdown,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
      }
    }, 8500);

    if (directResp && directResp.ok) {
      const ctype = String(directResp.headers.get('content-type') || '').toLowerCase();
      const rawBody = await directResp.text();
      const extracted = (ctype.includes('text/html') || /<html[\s>]/i.test(rawBody))
        ? htmlToReadableText(rawBody)
        : rawBody.trim();

      // 确认抓到了实质正文（避免把反爬空壳页误当成功）
      if (extracted && extracted.length >= 60 && !/just a moment\.\.\.|enable javascript and cookies to continue/i.test(extracted.slice(0, 400))) {
        const payload = JSON.stringify({ ok: true, source: 'direct', url: safeUrl, text: extracted });
        const outResp = new Response(payload, {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=600',
            'X-Fetch-Source': 'direct',
            'X-Cache': 'MISS'
          }
        });
        context.waitUntil(cache.put(cacheKey, outResp.clone()));
        return outResp;
      }
    }
  } catch (_) {
    // 直连超时、网络错误或被拦截，进入 Jina 降级
  }

  // 3) 出错或内容无效时，降级使用 r.jina.ai
  try {
    const jinaHeaders = { 'Accept': 'text/plain' };
    if (withImages) jinaHeaders['X-With-Images-Summary'] = 'true';
    if (env && env.JINA_API_KEY) {
      jinaHeaders['Authorization'] = `Bearer ${env.JINA_API_KEY}`;
    }
    const jinaResp = await fetchWithTimeout(`https://r.jina.ai/${safeUrl}`, {
      headers: jinaHeaders
    }, 11000);

    if (!jinaResp || !jinaResp.ok) {
      return new Response(JSON.stringify({
        ok: false,
        source: 'jina',
        status: jinaResp ? jinaResp.status : 0,
        error: `Fetch failed (HTTP ${jinaResp ? jinaResp.status : 0})`
      }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const jinaText = await jinaResp.text();
    const payload = JSON.stringify({ ok: true, source: 'jina', url: safeUrl, text: jinaText });
    const outResp = new Response(payload, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
        'X-Fetch-Source': 'jina',
        'X-Cache': 'MISS'
      }
    });
    context.waitUntil(cache.put(cacheKey, outResp.clone()));
    return outResp;
  } catch (err) {
    return new Response(JSON.stringify({
      ok: false,
      source: 'jina',
      error: err && err.message ? err.message : String(err)
    }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
    });
  }
}
