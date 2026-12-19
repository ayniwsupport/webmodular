// Cloudflare Pages Function: /s/:id
// 为公开分享链接动态注入 OpenGraph / Twitter Card 元信息

function escapeAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function onRequestGet(context) {
  const { params, request, env } = context;
  const id = String((params && params.id) || '').trim();
  const url = new URL(request.url);

  const assetUrl = new URL('/share.html', url.origin);
  const assetResp = await env.ASSETS.fetch(new Request(assetUrl.toString(), request));
  if (!assetResp || !assetResp.ok) {
    return new Response('Share reader page not found', { status: 404 });
  }

  let html = await assetResp.text();
  let title = 'Ayuni · 分享文章';
  let desc = '通过 Ayuni 分享的精排版文章';

  if (env && env.AYUNI_SHARE_KV && /^[a-zA-Z0-9_-]{6,24}$/.test(id)) {
    try {
      const raw = await env.AYUNI_SHARE_KV.get(`share:${id}`);
      if (raw) {
        const rec = JSON.parse(raw);
        if (rec && !rec.encrypted) {
          if (rec.title) title = `${rec.title} · Ayuni`;
          if (rec.summary) desc = rec.summary;
        }
      }
    } catch (_) {}
  }

  const safeTitle = escapeAttr(title);
  const safeDesc = escapeAttr(desc);
  const safeUrl = escapeAttr(url.href);

  const ogTags = [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDesc}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<script>window.__AYUNI_SHARE_ID__ = ${JSON.stringify(id)};</script>`
  ].join('\n  ');

  html = html.replace(/<title>[\s\S]*?<\/title>/i, ogTags);

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=180'
    }
  });
}
