/* ============================================================================
 * Cloudflare Pages Function: /s/[id] -> Share Reading Page
 * 修复说明：
 * - Cloudflare Pages 默认开启 Pretty URLs，用 ASSETS.fetch('/share.html')
 *   会返回 308 永久重定向到 /share，导致 res.ok === false 并误报 "Share page not found"。
 * - 本实现优先请求 /share，并兼容 301/302/307/308 重定向与 /share.html 回退，
 *   确保线上 Pretty URLs 与本地 Wrangler 均可稳定返回 200 OK。
 * ============================================================================ */

async function fetchShareTemplate(env, requestUrl) {
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return null;
  }

  const candidates = ['/share', '/share.html'];
  for (let i = 0; i < candidates.length; i++) {
    const targetUrl = new URL(candidates[i], requestUrl);
    let res = await env.ASSETS.fetch(new Request(targetUrl.toString(), { method: 'GET' }));

    // 兼容 Cloudflare Pages Pretty URLs 返回 301/302/307/308 重定向
    let hops = 0;
    while (res && res.status >= 300 && res.status < 400 && hops < 3) {
      const loc = res.headers.get('Location');
      if (!loc) break;
      const nextUrl = new URL(loc, targetUrl);
      res = await env.ASSETS.fetch(new Request(nextUrl.toString(), { method: 'GET' }));
      hops++;
    }

    if (res && res.ok) {
      return await res.text();
    }
  }
  return null;
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function onRequestGet(context) {
  const { request, env, params } = context;
  const rawId = Array.isArray(params && params.id) ? params.id[0] : (params && params.id);
  const id = String(rawId || '').trim();

  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    return new Response('Invalid share ID', {
      status: 400,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  const html = await fetchShareTemplate(env, request.url);
  if (!html) {
    return new Response('Share page not found (please ensure share.html exists in site root)', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }

  // 若为公开分享（非端到端加密），顺带注入动态标题与 OG 元信息便于社交卡片预览
  let ogMeta = '';
  try {
    if (env && env.AYUNI_SHARE_KV && typeof env.AYUNI_SHARE_KV.get === 'function') {
      const raw = await env.AYUNI_SHARE_KV.get('share:' + id) || await env.AYUNI_SHARE_KV.get(id);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && !parsed.encrypted && parsed.title) {
          const safeTitle = escapeHtmlAttr(String(parsed.title).slice(0, 80));
          ogMeta =
            '<meta property="og:title" content="' + safeTitle + ' · Ayuni" />\n' +
            '<meta name="twitter:title" content="' + safeTitle + ' · Ayuni" />\n';
        }
      }
    }
  } catch (_) {
    // 忽略 KV 读取异常，不影响前端页面渲染
  }

  const injectScript = ogMeta + '<script>window.__AYUNI_SHARE_ID__ = ' + JSON.stringify(id) + ';</script>\n';
  const outHtml = html.includes('</head>')
    ? html.replace('</head>', injectScript + '</head>')
    : (injectScript + html);

  return new Response(outHtml, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}
