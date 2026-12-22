// Cloudflare Pages Function: /api/share
// 存储加密或公开的文章分享快照至 Cloudflare KV (需绑定 KV Namespace: AYUNI_SHARE_KV)

const MAX_PAYLOAD_BYTES = 2097152; // 2 MB
const MIN_TTL_DAYS = 1;
const MAX_TTL_DAYS = 30;
const ID_ALPHABET = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function makeShortId(len = 8) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return out;
}

function jsonResp(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Accept',
      ...extraHeaders
    }
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept'
      }
    });
  }

  const kv = env && env.AYUNI_SHARE_KV;
  if (!kv) {
    return jsonResp({
      ok: false,
      code: 'KV_NOT_BOUND',
      error: '服务端尚未绑定 Cloudflare KV（AYUNI_SHARE_KV），请先在 Pages 后台完成绑定。'
    }, 503);
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const id = String(url.searchParams.get('id') || '').trim();
    if (!/^[a-zA-Z0-9_-]{6,24}$/.test(id)) {
      return jsonResp({ ok: false, error: 'Invalid share ID' }, 400);
    }
    const raw = await kv.get(`share:${id}`);
    if (!raw) {
      return jsonResp({ ok: false, code: 'NOT_FOUND', error: '该分享链接已过期或不存在' }, 404);
    }
    try {
      const parsed = JSON.parse(raw);
      return jsonResp({ ok: true, id, data: parsed }, 200, {
        'Cache-Control': 'public, max-age=300'
      });
    } catch (_) {
      return jsonResp({ ok: false, error: 'Corrupted share record' }, 500);
    }
  }

  if (request.method === 'POST') {
    const rawText = await request.text();
    const byteLen = new TextEncoder().encode(rawText || '').length;
    if (!rawText || byteLen > MAX_PAYLOAD_BYTES) {
      return jsonResp({ ok: false, error: '分享内容过大（上限 2 MB）' }, 413);
    }

    let body;
    try {
      body = JSON.parse(rawText);
    } catch (_) {
      return jsonResp({ ok: false, error: 'Invalid JSON body' }, 400);
    }

    const encrypted = !!body.encrypted;
    const ttlDays = Math.min(MAX_TTL_DAYS, Math.max(MIN_TTL_DAYS, Number(body.ttlDays) || 7));
    const ttlSec = Math.round(ttlDays * 86400);
    const now = Date.now();
    const expiresAt = now + ttlSec * 1000;

    let record;
    if (encrypted) {
      const ciphertext = String(body.ciphertext || '').trim();
      const iv = String(body.iv || '').trim();
      if (!ciphertext || !iv) {
        return jsonResp({ ok: false, error: 'Missing ciphertext or iv' }, 400);
      }
      record = {
        v: 1,
        encrypted: true,
        ciphertext,
        iv,
        theme: ['mono', 'light', 'dark'].includes(body.theme) ? body.theme : 'mono',
        createdAt: now,
        expiresAt
      };
    } else {
      const title = String(body.title || 'Untitled').trim().slice(0, 140);
      const markdown = String(body.markdown || '').trim();
      const summary = String(body.summary || '').trim().slice(0, 220);
      if (!markdown) {
        return jsonResp({ ok: false, error: 'Empty article content' }, 400);
      }
      record = {
        v: 1,
        encrypted: false,
        title,
        summary,
        markdown,
        theme: ['mono', 'light', 'dark'].includes(body.theme) ? body.theme : 'mono',
        createdAt: now,
        expiresAt
      };
    }

    let id = makeShortId(8);
    const exists = await kv.get(`share:${id}`);
    if (exists) id = makeShortId(10);

    await kv.put(`share:${id}`, JSON.stringify(record), { expirationTtl: ttlSec });

    return jsonResp({
      ok: true,
      id,
      encrypted,
      expiresAt,
      ttlDays
    }, 200);
  }

  return jsonResp({ ok: false, error: 'Method Not Allowed' }, 405);
}
