/* ============================================================================
 * Ayuni Social API Client (Standalone Worker + No-Cache Realtime Pull)
 * - 鉴权复用 window.AuthSDK / localStorage['site_auth_token']
 * - 所有请求强制 cache: 'no-store'，GET 接口附带时间戳防边缘缓存
 * ============================================================================ */
(function (globalScope) {
  'use strict';

  function getBase() {
    const raw = (globalScope.AYN_SOCIAL_CONFIG && globalScope.AYN_SOCIAL_CONFIG.apiBase) || '';
    return String(raw).trim().replace(/\/+$/, '');
  }

  function getToken() {
    if (globalScope.AuthSDK && typeof globalScope.AuthSDK.getToken === 'function') {
      const t = globalScope.AuthSDK.getToken();
      if (t) return t;
    }
    try {
      return localStorage.getItem('site_auth_token') || '';
    } catch (_) {
      return '';
    }
  }

  function encodePayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function decodePayload(ciphertext) {
    try {
      const bin = atob(String(ciphertext || ''));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const json = new TextDecoder().decode(bytes);
      return JSON.parse(json);
    } catch (_) {
      return { text: String(ciphertext || '') };
    }
  }

  // ==========================================================================
  // Web Crypto E2EE Engine (ECDH P-256 + HKDF-SHA256 + AES-256-GCM + ECDSA)
  // - 100% 向前兼容旧版 v1_b64 消息，确保已上线用户平滑升级零中断
  // ==========================================================================
  const keyMemCache = new Map();

  function hasWebCrypto() {
    return Boolean(globalScope.crypto && globalScope.crypto.subtle);
  }

  function bytesToB64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(String(b64 || ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function ensureE2EEKeys(actorId) {
    if (!actorId || !hasWebCrypto()) return null;
    const keyId = String(actorId);
    if (keyMemCache.has(keyId)) return keyMemCache.get(keyId);

    let bundle = null;
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.getKeyPair === 'function') {
      bundle = await globalScope.SocialIDB.getKeyPair(keyId).catch(() => null);
    }
    if (!bundle || !bundle.enc_priv_jwk || !bundle.enc_pub_jwk || !bundle.sign_priv_jwk || !bundle.sign_pub_jwk) {
      const [encPair, signPair] = await Promise.all([
        globalScope.crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']),
        globalScope.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
      ]);
      const [enc_pub_jwk, enc_priv_jwk, sign_pub_jwk, sign_priv_jwk] = await Promise.all([
        globalScope.crypto.subtle.exportKey('jwk', encPair.publicKey),
        globalScope.crypto.subtle.exportKey('jwk', encPair.privateKey),
        globalScope.crypto.subtle.exportKey('jwk', signPair.publicKey),
        globalScope.crypto.subtle.exportKey('jwk', signPair.privateKey)
      ]);
      bundle = {
        v: 2,
        enc_pub_jwk,
        enc_priv_jwk,
        sign_pub_jwk,
        sign_priv_jwk,
        created_at: Date.now()
      };
      if (globalScope.SocialIDB && typeof globalScope.SocialIDB.saveKeyPair === 'function') {
        await globalScope.SocialIDB.saveKeyPair(keyId, bundle).catch(() => {});
      }
    }
    keyMemCache.set(keyId, bundle);
    return bundle;
  }

  async function deriveAesKeyFromShared(sharedBits, ivBytes, convId) {
    const baseKey = await globalScope.crypto.subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
    const info = new TextEncoder().encode('ayuni-e2ee-v2:' + String(convId || ''));
    return globalScope.crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: ivBytes, info },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptPayloadForPeer(payloadObj, convId, peerEncPubJwk, myActorId) {
    const ephemPair = await globalScope.crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const [ephem_pub_jwk, peerPubKey] = await Promise.all([
      globalScope.crypto.subtle.exportKey('jwk', ephemPair.publicKey),
      globalScope.crypto.subtle.importKey('jwk', peerEncPubJwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
    ]);

    const sharedBits = await globalScope.crypto.subtle.deriveBits(
      { name: 'ECDH', public: peerPubKey },
      ephemPair.privateKey,
      256
    );
    const ivBytes = globalScope.crypto.getRandomValues(new Uint8Array(12));
    const aesKey = await deriveAesKeyFromShared(sharedBits, ivBytes, convId);
    const aad = new TextEncoder().encode(String(convId || ''));
    const plainBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
    const ctBuf = await globalScope.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: ivBytes, additionalData: aad },
      aesKey,
      plainBytes
    );

    const ivB64 = bytesToB64(ivBytes);
    const ctB64 = bytesToB64(new Uint8Array(ctBuf));
    let signature = '';

    try {
      const myKeys = await ensureE2EEKeys(myActorId);
      if (myKeys && myKeys.sign_priv_jwk) {
        const signKey = await globalScope.crypto.subtle.importKey(
          'jwk',
          myKeys.sign_priv_jwk,
          { name: 'ECDSA', namedCurve: 'P-256' },
          false,
          ['sign']
        );
        const sigData = new TextEncoder().encode(`v2|${convId}|${ivB64}|${ctB64}`);
        const sigBuf = await globalScope.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signKey, sigData);
        signature = bytesToB64(new Uint8Array(sigBuf));
      }
    } catch (_) {}

    return {
      ciphertext: ctB64,
      iv: 'v2_gcm:' + ivB64,
      ephem_pub_jwk,
      signature
    };
  }

  async function decryptEnvelope(envMsg, myActorId) {
    if (!envMsg || !envMsg.ciphertext) return { text: '' };
    const ivStr = String(envMsg.iv || '');
    if (ivStr.startsWith('v2_gcm:') && envMsg.ephem_pub_jwk && hasWebCrypto() && myActorId) {
      try {
        const myKeys = await ensureE2EEKeys(myActorId);
        if (!myKeys || !myKeys.enc_priv_jwk) return { text: '', _decrypt_failed: true };
        const [myPrivKey, ephemPubKey] = await Promise.all([
          globalScope.crypto.subtle.importKey('jwk', myKeys.enc_priv_jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']),
          globalScope.crypto.subtle.importKey('jwk', envMsg.ephem_pub_jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
        ]);
        const sharedBits = await globalScope.crypto.subtle.deriveBits(
          { name: 'ECDH', public: ephemPubKey },
          myPrivKey,
          256
        );
        const ivBytes = b64ToBytes(ivStr.slice(7));
        const aesKey = await deriveAesKeyFromShared(sharedBits, ivBytes, envMsg.conv_id);
        const aad = new TextEncoder().encode(String(envMsg.conv_id || ''));
        const ctBytes = b64ToBytes(envMsg.ciphertext);
        const plainBuf = await globalScope.crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: ivBytes, additionalData: aad },
          aesKey,
          ctBytes
        );
        const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
        return { ...parsed, _e2ee: 'v2' };
      } catch (_) {
        return { text: '', _decrypt_failed: true };
      }
    }
    // 兼容旧版 v1_b64 消息
    const legacy = decodePayload(envMsg.ciphertext);
    return { ...legacy, _e2ee: 'v1_legacy' };
  }

  async function request(path, opts = {}) {
    const base = getBase();
    if (!base) { const e = new Error('Social API base not configured'); e.code = 'CONFIG_MISSING'; throw e; }

    const method = opts.method || 'GET';
    const headers = { Accept: 'application/json', ...(opts.headers || {}) };
    if (opts.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const token = getToken();
    if (token && !opts.noAuth) {
      headers.Authorization = 'Bearer ' + token;
    }

    let finalPath = path;
    if (method === 'GET' && opts.bustCache !== false) {
      finalPath += (path.includes('?') ? '&' : '?') + '_t=' + Date.now();
    }

    let res;
    try {
      res = await fetch(base + finalPath, {
        method,
        cache: 'no-store',
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    } catch (_) {
      const e = new Error('Network error'); e.code = 'NETWORK_ERROR'; throw e;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.code = data.code || 'HTTP_ERROR';
      throw err;
    }
    return data;
  }

  globalScope.SocialAPI = {
    getBase,
    getToken,
    encodePayload,
    decodePayload,
    ensureE2EEKeys,
    decryptEnvelope,

    health() {
      return request('/health', { noAuth: true });
    },

    getProfileByHandle(handle) {
      const clean = String(handle || '').trim().replace(/^@/, '').toLowerCase();
      return request(`/profile?handle=${encodeURIComponent(clean)}`, { noAuth: true });
    },

    getProfileByActor(actorId) {
      return request(`/profile?actor_id=${encodeURIComponent(actorId)}`, { noAuth: true });
    },

    updateProfile(payload) {
      return request('/profile', { method: 'PUT', body: payload });
    },

    getNotes() {
      return request('/notes');
    },

    updateNote(targetActorId, payload) {
      return request(`/notes/${encodeURIComponent(targetActorId)}`, {
        method: 'PUT',
        body: payload
      });
    },

    sendFriendRequest(handle, note) {
      return request('/friends/request', {
        method: 'POST',
        body: { handle, note }
      });
    },

    getFriendRequests() {
      return request('/friends/requests');
    },

    respondFriendRequest(reqId, action) {
      return request('/friends/respond', {
        method: 'POST',
        body: { req_id: reqId, action }
      });
    },

    getContacts() {
      return request('/contacts');
    },

    setContactBlock(targetActorId, blocked = true) {
      return request(`/contacts/${encodeURIComponent(targetActorId)}/block`, {
        method: 'POST',
        body: { blocked }
      });
    },

    deleteContact(targetActorId) {
      return request(`/contacts/${encodeURIComponent(targetActorId)}`, {
        method: 'DELETE'
      });
    },

    getConversations() {
      return request('/convs');
    },

    createGroup(title, participants, announcement) {
      return request('/convs/group', {
        method: 'POST',
        body: { title, participants, announcement }
      });
    },

    updateConversation(convId, payload) {
      return request(`/convs/${encodeURIComponent(convId)}`, {
        method: 'PATCH',
        body: payload
      });
    },

    async sendMessage(convId, payloadObj, kind = 'text', opts = {}) {
      let envelopeBody = null;
      if (opts && opts.peerEncPubJwk && opts.myActorId && hasWebCrypto()) {
        try {
          envelopeBody = await encryptPayloadForPeer(payloadObj, convId, opts.peerEncPubJwk, opts.myActorId);
        } catch (_) {
          envelopeBody = null;
        }
      }
      if (!envelopeBody) {
        envelopeBody = {
          ciphertext: encodePayload(payloadObj),
          iv: 'v1_b64',
          ephem_pub_jwk: null,
          signature: ''
        };
      }
      return request('/inbox/send', {
        method: 'POST',
        body: {
          conv_id: convId,
          kind,
          ...envelopeBody
        }
      });
    },

    pullInbox() {
      return request('/inbox/pull');
    },

    ackInbox(ids) {
      return request('/inbox/ack', { method: 'POST', body: { msg_ids: ids, keys: ids } });
    },

    getPosts(topic = '', cursor = '', limit = 20) {
      const params = new URLSearchParams();
      if (topic) params.set('topic', topic);
      if (cursor) params.set('cursor', cursor);
      params.set('limit', String(limit));
      return request(`/posts?${params.toString()}`, { noAuth: true });
    },

    createPost(text, topic = 'product') {
      return request('/posts', { method: 'POST', body: { text, topic } });
    },

    togglePostLike(postId) {
      return request(`/posts/${encodeURIComponent(postId)}/like`, { method: 'POST', body: {} });
    }
  };
})(window);
