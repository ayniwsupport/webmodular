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

    sendMessage(convId, payloadObj, kind = 'text') {
      const ciphertext = encodePayload(payloadObj);
      return request('/inbox/send', {
        method: 'POST',
        body: {
          conv_id: convId,
          kind,
          ciphertext,
          iv: 'v1_b64',
          signature: ''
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
