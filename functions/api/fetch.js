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

function extractImagesFromHtml(html, baseUrl, maxCount = 10) {
  const raw = String(html || '');
  const found = [];
  const seen = new Set();
  let baseObj = null;
  try { baseObj = new URL(String(baseUrl || '')); } catch (_) {}

  const decodeEnt = (s) => String(s || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');

  const resolveAbs = (u) => {
    const clean = decodeEnt(u).trim().replace(/^['"]|['"]$/g, '');
    if (!clean || /^(?:data:|blob:|javascript:|about:|#)/i.test(clean)) return '';
    if (/^https?:\/\//i.test(clean)) return clean;
    if (clean.startsWith('//')) return 'https:' + clean;
    if (baseObj) {
      try { return new URL(clean, baseObj.href).href; } catch (_) { return ''; }
    }
    return '';
  };

  const pushImg = (rawUrl, altText) => {
    if (found.length >= maxCount) return;
    const abs = resolveAbs(rawUrl);
    if (!abs || seen.has(abs)) return;
    const low = abs.toLowerCase();
    if (/\/(?:favicon|sprite|spacer|pixel|tracking|beacon|1x1|blank|analytics|doubleclick)\b/i.test(low)) return;
    if (/\.ico(?:\?|$)/i.test(low)) return;
    if (/\.svg(?:\?|$)/i.test(low) && /(?:icon|logo|badge|arrow|chevron|spinner|star|check)/i.test(low + ' ' + String(altText || ''))) return;
    seen.add(abs);
    const alt = decodeEnt(altText).replace(/[\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Webpage image';
    found.push({ url: abs, alt });
  };

  // 1) OpenGraph / Twitter Card cover images
  const metaRe = /<meta\b[^>]*>/gi;
  let mm;
  while ((mm = metaRe.exec(raw)) !== null && found.length < maxCount) {
    const tag = mm[0];
    if (!/(?:property|name)\s*=\s*["'](?:og:image|og:image:secure_url|twitter:image|twitter:image:src)["']/i.test(tag)) continue;
    const cM = tag.match(/\bcontent\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    if (cM) pushImg(cM[1] || cM[2], 'Featured image');
  }

  // 2) Content <img> tags (strip nav/footer/header/aside first)
  const contentHtml = raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(?:nav|footer|header|aside)[^>]*>[\s\S]*?<\/(?:nav|footer|header|aside)>/gi, ' ');

  const imgRe = /<img\b[^>]*>/gi;
  let im;
  while ((im = imgRe.exec(contentHtml)) !== null && found.length < maxCount) {
    const tag = im[0];
    // Skip tiny 1px-32px icons declared via width/height
    const wM = tag.match(/\bwidth\s*=\s*["']?(\d{1,3})\b/i);
    const hM = tag.match(/\bheight\s*=\s*["']?(\d{1,3})\b/i);
    if ((wM && parseInt(wM[1], 10) > 0 && parseInt(wM[1], 10) < 40) ||
        (hM && parseInt(hM[1], 10) > 0 && parseInt(hM[1], 10) < 40)) {
      continue;
    }
    const attrGet = (name) => {
      const m = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]+)"|\'([^\']+)\')', 'i'));
      return m ? (m[1] || m[2] || '') : '';
    };
    let src = attrGet('data-src') || attrGet('data-original') || attrGet('data-lazy-src') || attrGet('src');
    if (!src || /^data:/i.test(src)) {
      const srcset = attrGet('data-srcset') || attrGet('srcset');
      if (srcset) {
        const firstCand = srcset.split(',')[0].trim().split(/\s+/)[0];
        if (firstCand) src = firstCand;
      }
    }
    const alt = attrGet('alt') || attrGet('title') || '';
    if (src) pushImg(src, alt);
  }

  return found;
}

function htmlToReadableText(html, baseUrl, withImages) {
  const raw = String(html || '');
  const titleMatch = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch
    ? titleMatch[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    : '';

  const images = withImages ? extractImagesFromHtml(raw, baseUrl, 10) : [];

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
  const imgBlock = images.length
    ? ('\n\n## Images\n' + images.map((im) => `![${im.alt}](${im.url})`).join('\n'))
    : '';
  return (title ? `# ${title}\n\n` : '') + text + imgBlock;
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
  let fetchMode = '';
  if (request.method === 'GET') {
    const reqUrl = new URL(request.url);
    rawUrl = reqUrl.searchParams.get('url') || '';
    withImages = reqUrl.searchParams.get('images') === '1';
    fetchMode = String(reqUrl.searchParams.get('mode') || '').trim().toLowerCase();
  } else if (request.method === 'POST') {
    try {
      const body = await request.json();
      rawUrl = body && body.url ? String(body.url) : '';
      withImages = !!(body && body.images);
      fetchMode = body && body.mode ? String(body.mode).trim().toLowerCase() : '';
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

  // 0) 远程 Markdown 原始直取模式（仅允许 .md / .markdown，不走 HTML 转换或 Jina 改写）
  if (fetchMode === 'raw_md') {
    let mdUrlObj;
    try {
      mdUrlObj = new URL(safeUrl);
    } catch (_) {
      return new Response(JSON.stringify({ ok: false, error: 'Invalid URL' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
    if (mdUrlObj.hostname.toLowerCase() === 'github.com') {
      const ghMatch = mdUrlObj.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
      if (ghMatch) {
        mdUrlObj = new URL(`https://raw.githubusercontent.com/${ghMatch[1]}/${ghMatch[2]}/${ghMatch[3]}`);
      }
    }
    if (!/\.(md|markdown)$/i.test(mdUrlObj.pathname)) {
      return new Response(JSON.stringify({ ok: false, error: 'Only .md or .markdown URLs are supported' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
    const mdTargetUrl = mdUrlObj.href;
    const mdCache = caches.default;
    const mdCacheKey = new Request(`https://ayn-edge-cache.local/fetch-raw-md?url=${encodeURIComponent(mdTargetUrl)}`);
    const mdCached = await mdCache.match(mdCacheKey);
    if (mdCached) {
      const hitRes = new Response(mdCached.body, mdCached);
      hitRes.headers.set('X-Cache', 'HIT');
      return hitRes;
    }

    try {
      const mdResp = await fetchWithTimeout(mdTargetUrl, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AyuniRemoteMd/1.0)',
          'Accept': 'text/markdown, text/plain;q=0.9, */*;q=0.5'
        }
      }, 10000);

      if (!mdResp || !mdResp.ok) {
        return new Response(JSON.stringify({
          ok: false,
          status: mdResp ? mdResp.status : 0,
          error: `Remote Markdown fetch failed (HTTP ${mdResp ? mdResp.status : 0})`
        }), {
          status: 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }

      const ctype = String(mdResp.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('text/html') || ctype.includes('application/pdf') || ctype.startsWith('image/') || ctype.includes('application/octet-stream')) {
        return new Response(JSON.stringify({
          ok: false,
          error: `URL did not return Markdown text (Content-Type: ${ctype})`
        }), {
          status: 415,
          headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }

      const mdText = String(await mdResp.text() || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
      if (!mdText) {
        return new Response(JSON.stringify({ ok: false, error: 'Remote Markdown file is empty' }), {
          status: 422,
          headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }
      if (/^\s*<(?:!doctype\s+html|html\b)/i.test(mdText)) {
        return new Response(JSON.stringify({ ok: false, error: 'Response appears to be an HTML page, not raw Markdown' }), {
          status: 415,
          headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
        });
      }

      const clipped = mdText.length > 220000 ? mdText.slice(0, 220000) : mdText;
      let fName = 'remote.md';
      try {
        fName = decodeURIComponent(mdUrlObj.pathname.split('/').pop() || 'remote.md');
      } catch (_) {}

      const outResp = new Response(JSON.stringify({
        ok: true,
        source: 'direct_md',
        url: mdTargetUrl,
        fileName: fName,
        text: clipped
      }), {
        status: 200,
        headers: {
          ...corsHeaders,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
          'X-Fetch-Source': 'direct_md',
          'X-Cache': 'MISS'
        }
      });
      context.waitUntil(mdCache.put(mdCacheKey, outResp.clone()));
      return outResp;
    } catch (err) {
      return new Response(JSON.stringify({
        ok: false,
        error: err && err.message ? err.message : String(err)
      }), {
        status: 502,
        headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' }
      });
    }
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
        ? htmlToReadableText(rawBody, safeUrl, withImages)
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
