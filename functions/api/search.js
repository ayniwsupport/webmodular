// Cloudflare Pages Function: /api/search
// 免费联网搜索统一接口（零 API Key，支持后期无缝替换上游搜索服务）
// 策略：1) 边缘缓存检查 (10 分钟) -> 2) DuckDuckGo HTML 静态通道 -> 3) Bing RSS 自动降级

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function stripTags(str) {
  return decodeHtmlEntities(String(str || '').replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapDdgUrl(rawHref) {
  const href = decodeHtmlEntities(String(rawHref || '').trim());
  if (!href) return '';
  try {
    const full = href.startsWith('//') ? ('https:' + href) : (href.startsWith('/') ? ('https://duckduckgo.com' + href) : href);
    const u = new URL(full);
    const uddg = u.searchParams.get('uddg');
    if (uddg && /^https?:\/\//i.test(uddg)) return uddg;
    if (/^https?:\/\//i.test(full) && !/duckduckgo\.com\/y\.js/i.test(full)) return full;
  } catch (_) {}
  return '';
}

function parseDdgHtml(html, limit) {
  const text = String(html || '');
  if (!text || /anomaly-modal|bot-detect|challenge-form/i.test(text.slice(0, 6000))) {
    return [];
  }
  const results = [];
  const seen = new Set();

  // Match result blocks or anchor + following snippet
  const linkRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = linkRe.exec(text)) !== null && results.length < limit) {
    const url = unwrapDdgUrl(m[1]);
    const title = stripTags(m[2]);
    if (!url || !title || seen.has(url)) continue;
    seen.add(url);

    // Search forward within a bounded window for the matching snippet
    const tail = text.slice(m.index, m.index + 2400);
    const snipMatch = tail.match(/<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i);
    const snippet = snipMatch ? stripTags(snipMatch[1]).slice(0, 260) : '';
    if (/\/(?:login|signin|sign-in|signup|sign-up|auth|oauth)(?:[/?#]|$)/i.test(url)) continue;
    results.push({ title: title.slice(0, 140), url, snippet });
  }
  return results;
}

function parseBingRss(xml, limit) {
  const text = String(xml || '');
  const results = [];
  const seen = new Set();
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let m;
  while ((m = itemRe.exec(text)) !== null && results.length < limit) {
    const block = m[1];
    const titleM = block.match(/<title>([\s\S]*?)<\/title>/i);
    const linkM = block.match(/<link>([\s\S]*?)<\/link>/i);
    const descM = block.match(/<description>([\s\S]*?)<\/description>/i);
    const url = decodeHtmlEntities(linkM ? linkM[1] : '').trim();
    const title = stripTags(titleM ? titleM[1] : '');
    const snippet = stripTags(descM ? descM[1] : '').slice(0, 260);
    if (!/^https?:\/\//i.test(url) || !title || seen.has(url)) continue;
    seen.add(url);
    if (/\/(?:login|signin|sign-in|signup|sign-up|auth|oauth)(?:[/?#]|$)/i.test(url)) continue;
    results.push({ title: title.slice(0, 140), url, snippet });
  }
  return results;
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
  const { request } = context;
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept'
  };
  const jsonHeaders = {
    ...corsHeaders,
    'Content-Type': 'application/json; charset=utf-8'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  let query = '';
  let limit = 6;
  if (request.method === 'GET') {
    const u = new URL(request.url);
    query = String(u.searchParams.get('q') || u.searchParams.get('query') || '').trim();
    const lim = parseInt(u.searchParams.get('limit') || '6', 10);
    if (Number.isFinite(lim)) limit = Math.min(10, Math.max(1, lim));
  } else if (request.method === 'POST') {
    try {
      const body = await request.json();
      query = String((body && (body.q || body.query)) || '').trim();
      const lim = parseInt(String((body && body.limit) || '6'), 10);
      if (Number.isFinite(lim)) limit = Math.min(10, Math.max(1, lim));
    } catch (_) {}
  } else {
    return new Response(JSON.stringify({ ok: false, error: 'Method Not Allowed' }), { status: 405, headers: jsonHeaders });
  }

  if (!query) {
    return new Response(JSON.stringify({ ok: false, error: 'Missing query parameter' }), { status: 400, headers: jsonHeaders });
  }

  // 1) 边缘缓存检查（10 分钟）
  const cache = caches.default;
  const cacheKey = new Request(`https://ayn-edge-cache.local/search?q=${encodeURIComponent(query.toLowerCase())}&limit=${limit}`);
  const cached = await cache.match(cacheKey);
  if (cached) {
    const res = new Response(cached.body, cached);
    res.headers.set('X-Cache', 'HIT');
    return res;
  }

  const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  let results = [];
  let provider = '';

  // 2) 主通道：DuckDuckGo HTML 静态版（免 Key、无 JS 依赖）
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const ddgResp = await fetchWithTimeout(ddgUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': ua,
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
      }
    }, 4500);
    if (ddgResp && ddgResp.ok) {
      const html = await ddgResp.text();
      results = parseDdgHtml(html, limit);
      if (results.length) provider = 'duckduckgo';
    }
  } catch (_) {
    // 静默切到 Bing RSS 兜底
  }

  // 3) 备用通道：Bing RSS（纯 XML，解析稳定）
  if (!results.length) {
    try {
      const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}&format=rss&count=${limit}`;
      const bingResp = await fetchWithTimeout(bingUrl, {
        redirect: 'follow',
        headers: {
          'User-Agent': ua,
          'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
        }
      }, 4500);
      if (bingResp && bingResp.ok) {
        const xml = await bingResp.text();
        results = parseBingRss(xml, limit);
        if (results.length) provider = 'bing_rss';
      }
    } catch (_) {}
  }

  if (!results.length) {
    return new Response(JSON.stringify({
      ok: false,
      provider: provider || 'none',
      query,
      results: [],
      error: 'No search results returned from free search channels'
    }), { status: 200, headers: jsonHeaders });
  }

  const outResp = new Response(JSON.stringify({
    ok: true,
    provider,
    query,
    results
  }), {
    status: 200,
    headers: {
      ...jsonHeaders,
      'Cache-Control': 'public, max-age=600',
      'X-Search-Provider': provider,
      'X-Cache': 'MISS'
    }
  });
  context.waitUntil(cache.put(cacheKey, outResp.clone()));
  return outResp;
}
