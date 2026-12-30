/* ============================================================================
 * Ayuni Social Dedicated IndexedDB Engine (`ayuni_social_db`)
 *
 * 严格隔离原则：
 * 1. 独立数据库名 `ayuni_social_db`，与主业务库 `ayn_local_db` 完全物理隔离；
 * 2. 不写入 localStorage['ayn_*']，不触碰身份凭证 localStorage['site_auth_token']；
 * 3. 主业务的全量导入/导出/清空数据不会影响社交数据，退出登录也不会误删本地聊天记录。
 *
 * 存储与性能：
 * 1. 不设自动条数上限，完整保留会话历史；
 * 2. 建立复合索引 `by_conv_ts` ([actor_id, conv_id, ts])，倒序游标分页（每次 50 条）保证海量消息秒开；
 * 3. 提供按需手动清理（清理 30 天前 / 清空单会话 / 清空当前账号社交缓存）与体积统计。
 * ============================================================================ */
(function (globalScope) {
  'use strict';

  const DB_NAME = 'ayuni_social_db';
  const DB_VERSION = 2;
  const STORE_MESSAGES = 'messages';
  const STORE_CONV_META = 'conv_meta';
  const STORE_CACHE = 'cache_kv';
  const STORE_CONTACTS = 'contacts';

  let dbPromise = null;
  let memoryFallback = false;
  const memMessages = new Map();
  const memMeta = new Map();
  const memCache = new Map();
  const memContacts = new Map();

  function openDB() {
    if (memoryFallback) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') {
      memoryFallback = true;
      return Promise.resolve(null);
    }

    dbPromise = new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          memoryFallback = true;
          resolve(null);
        }
      }, 2500);

      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (e) {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
            const msgStore = db.createObjectStore(STORE_MESSAGES, { keyPath: 'pk' });
            msgStore.createIndex('by_conv_ts', ['actor_id', 'conv_id', 'ts'], { unique: false });
            msgStore.createIndex('by_actor_ts', ['actor_id', 'ts'], { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CONV_META)) {
            const metaStore = db.createObjectStore(STORE_CONV_META, { keyPath: 'pk' });
            metaStore.createIndex('by_actor', 'actor_id', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CACHE)) {
            db.createObjectStore(STORE_CACHE, { keyPath: 'pk' });
          }
          if (!db.objectStoreNames.contains(STORE_CONTACTS)) {
            const cStore = db.createObjectStore(STORE_CONTACTS, { keyPath: 'pk' });
            cStore.createIndex('by_actor', 'actor_id', { unique: false });
          }
        };
        req.onsuccess = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(req.result);
        };
        req.onerror = function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          memoryFallback = true;
          resolve(null);
        };
      } catch (_) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          memoryFallback = true;
          resolve(null);
        }
      }
    });
    return dbPromise;
  }

  function msgPk(actorId, convId, msgId) {
    return `${actorId}::${convId}::${msgId}`;
  }

  function metaPk(actorId, convId) {
    return `${actorId}::${convId}`;
  }

  function estimateBytes(obj) {
    try {
      return new Blob([JSON.stringify(obj)]).size;
    } catch (_) {
      return JSON.stringify(obj).length * 2;
    }
  }

  function formatPreviewText(msg) {
    if (!msg) return '';
    if (msg.recalled) return '[已撤回]';
    if (msg.file) {
      if (msg.file.kind === 'image') return msg.text ? `[🖼] ${msg.text}` : `[🖼] ${msg.file.name || 'Image'}`;
      return `[📄] ${msg.file.name || 'Document'}`;
    }
    return msg.quote ? `[引用] ${msg.text}` : msg.text;
  }

  async function appendMessages(actorId, convId, msgList) {
    if (!actorId || !convId || !Array.isArray(msgList) || !msgList.length) return;
    const cleanList = msgList.map((m) => {
      const ts = Number(m.ts) || Date.now();
      const mid = String(m.msg_id || `local_${ts}_${Math.random().toString(36).slice(2, 8)}`);
      const rec = {
        pk: msgPk(actorId, convId, mid),
        actor_id: String(actorId),
        conv_id: String(convId),
        msg_id: mid,
        from_actor: String(m.from_actor || ''),
        sender_name: String(m.sender_name || ''),
        text: String(m.text || ''),
        quote: m.quote || null,
        reply_to: m.reply_to || null,
        file: m.file || null,
        recalled: !!m.recalled,
        recalled_by: m.recalled_by ? String(m.recalled_by) : '',
        ts
      };
      rec.approx_bytes = estimateBytes(rec);
      return rec;
    });

    const db = await openDB();
    if (!db) {
      const k = metaPk(actorId, convId);
      const arr = memMessages.get(k) || [];
      cleanList.forEach((rec) => {
        if (!arr.some((x) => x.msg_id === rec.msg_id)) arr.push(rec);
      });
      arr.sort((a, b) => a.ts - b.ts);
      memMessages.set(k, arr);
      const last = arr[arr.length - 1];
      if (last) {
        memMeta.set(k, {
          pk: k,
          actor_id: actorId,
          conv_id: convId,
          last_text: formatPreviewText(last),
          last_ts: last.ts
        });
      }
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_CONV_META], 'readwrite');
      const ms = tx.objectStore(STORE_MESSAGES);
      const cs = tx.objectStore(STORE_CONV_META);

      let latest = null;
      for (const rec of cleanList) {
        ms.put(rec);
        if (!latest || rec.ts >= latest.ts) latest = rec;
      }

      if (latest) {
        const mp = metaPk(actorId, convId);
        const getReq = cs.get(mp);
        getReq.onsuccess = function () {
          const prev = getReq.result;
          if (!prev || latest.ts >= (prev.last_ts || 0)) {
            cs.put({
              pk: mp,
              actor_id: String(actorId),
              conv_id: String(convId),
              last_text: formatPreviewText(latest),
              last_ts: latest.ts
            });
          }
        };
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function appendMessage(actorId, convId, msg) {
    return appendMessages(actorId, convId, [msg]);
  }

  async function getMessagesPage(actorId, convId, limit = 50, beforeTs = null) {
    const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const upperTs = beforeTs !== null && beforeTs !== undefined ? Number(beforeTs) - 1 : Number.MAX_SAFE_INTEGER;

    const db = await openDB();
    if (!db) {
      const arr = (memMessages.get(metaPk(actorId, convId)) || []).filter((m) => m.ts <= upperTs);
      const slice = arr.slice(-safeLimit);
      return {
        items: slice,
        hasMore: arr.length > slice.length,
        oldestTs: slice.length ? slice[0].ts : null
      };
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MESSAGES, 'readonly');
      const idx = tx.objectStore(STORE_MESSAGES).index('by_conv_ts');
      const range = IDBKeyRange.bound(
        [String(actorId), String(convId), 0],
        [String(actorId), String(convId), upperTs]
      );
      const items = [];
      let hasMore = false;

      const cursorReq = idx.openCursor(range, 'prev');
      cursorReq.onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) {
          items.reverse();
          resolve({
            items,
            hasMore,
            oldestTs: items.length ? items[0].ts : null
          });
          return;
        }
        if (items.length < safeLimit) {
          items.push(cursor.value);
          cursor.continue();
        } else {
          hasMore = true;
          items.reverse();
          resolve({
            items,
            hasMore,
            oldestTs: items.length ? items[0].ts : null
          });
        }
      };
      cursorReq.onerror = () => reject(cursorReq.error);
    });
  }

  async function getAllConvMetas(actorId) {
    const db = await openDB();
    if (!db) {
      const out = {};
      memMeta.forEach((v) => {
        if (v.actor_id === actorId) out[v.conv_id] = v;
      });
      return out;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONV_META, 'readonly');
      const idx = tx.objectStore(STORE_CONV_META).index('by_actor');
      const req = idx.getAll(IDBKeyRange.only(String(actorId)));
      req.onsuccess = function () {
        const out = {};
        (req.result || []).forEach((item) => {
          out[item.conv_id] = item;
        });
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function pruneOlderThanDays(actorId, days) {
    const cutoff = Date.now() - Math.max(1, Number(days) || 30) * 86400000;
    const db = await openDB();
    if (!db) {
      let deleted = 0;
      memMessages.forEach((arr, k) => {
        if (!k.startsWith(actorId + '::')) return;
        const kept = arr.filter((m) => m.ts >= cutoff);
        deleted += arr.length - kept.length;
        memMessages.set(k, kept);
      });
      return deleted;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MESSAGES, 'readwrite');
      const idx = tx.objectStore(STORE_MESSAGES).index('by_actor_ts');
      const range = IDBKeyRange.bound([String(actorId), 0], [String(actorId), cutoff]);
      let deleted = 0;
      const curReq = idx.openCursor(range);
      curReq.onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) return;
        cursor.delete();
        deleted += 1;
        cursor.continue();
      };
      tx.oncomplete = () => resolve(deleted);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearConversation(actorId, convId) {
    const db = await openDB();
    if (!db) {
      const k = metaPk(actorId, convId);
      memMessages.delete(k);
      memMeta.delete(k);
      return;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_CONV_META], 'readwrite');
      const idx = tx.objectStore(STORE_MESSAGES).index('by_conv_ts');
      const range = IDBKeyRange.bound(
        [String(actorId), String(convId), 0],
        [String(actorId), String(convId), Number.MAX_SAFE_INTEGER]
      );
      const curReq = idx.openCursor(range);
      curReq.onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      tx.objectStore(STORE_CONV_META).delete(metaPk(actorId, convId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }


  function contactPk(actorId, peerActorId) {
    return `${actorId}::${peerActorId}`;
  }

  async function saveContacts(actorId, contactsList) {
    if (!actorId || !Array.isArray(contactsList)) return;
    const clean = contactsList.map((c) => ({
      pk: contactPk(actorId, c.actor_id),
      actor_id: String(actorId),
      peer_actor_id: String(c.actor_id || ''),
      conv_id: String(c.conv_id || ''),
      status: String(c.status || 'active'),
      added_at: Number(c.added_at) || 0,
      updated_at: Number(c.updated_at) || Date.now(),
      profile: c.profile || null,
      note: c.note || null
    }));

    const db = await openDB();
    if (!db) {
      Array.from(memContacts.keys()).forEach((k) => {
        if (k.startsWith(actorId + '::')) memContacts.delete(k);
      });
      clean.forEach((rec) => memContacts.set(rec.pk, rec));
      return;
    }

    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONTACTS, 'readwrite');
      const store = tx.objectStore(STORE_CONTACTS);
      const idx = store.index('by_actor');
      const curReq = idx.openCursor(IDBKeyRange.only(String(actorId)));
      curReq.onsuccess = function (e) {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        } else {
          clean.forEach((rec) => store.put(rec));
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getContacts(actorId) {
    if (!actorId) return [];
    const db = await openDB();
    if (!db) {
      const out = [];
      memContacts.forEach((v) => {
        if (v.actor_id === actorId) {
          out.push({
            actor_id: v.peer_actor_id,
            conv_id: v.conv_id,
            status: v.status,
            added_at: v.added_at,
            updated_at: v.updated_at,
            profile: v.profile,
            note: v.note
          });
        }
      });
      return out.sort((a, b) => (b.added_at || 0) - (a.added_at || 0));
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONTACTS, 'readonly');
      const idx = tx.objectStore(STORE_CONTACTS).index('by_actor');
      const req = idx.getAll(IDBKeyRange.only(String(actorId)));
      req.onsuccess = function () {
        const out = (req.result || []).map((v) => ({
          actor_id: v.peer_actor_id,
          conv_id: v.conv_id,
          status: v.status,
          added_at: v.added_at,
          updated_at: v.updated_at,
          profile: v.profile,
          note: v.note
        }));
        out.sort((a, b) => (b.added_at || 0) - (a.added_at || 0));
        resolve(out);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteContact(actorId, peerActorId) {
    if (!actorId || !peerActorId) return;
    const pk = contactPk(actorId, peerActorId);
    const db = await openDB();
    if (!db) {
      memContacts.delete(pk);
      return;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CONTACTS, 'readwrite');
      tx.objectStore(STORE_CONTACTS).delete(pk);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearActorData(actorId) {
    const db = await openDB();
    if (!db) {
      Array.from(memMessages.keys()).forEach((k) => {
        if (k.startsWith(actorId + '::')) memMessages.delete(k);
      });
      Array.from(memMeta.keys()).forEach((k) => {
        if (k.startsWith(actorId + '::')) memMeta.delete(k);
      });
      Array.from(memContacts.keys()).forEach((k) => { if (k.startsWith(actorId + '::')) memContacts.delete(k); });
      memCache.delete(actorId);
      return;
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_CONV_META, STORE_CACHE, STORE_CONTACTS], 'readwrite');
      const msgIdx = tx.objectStore(STORE_MESSAGES).index('by_actor_ts');
      const msgRange = IDBKeyRange.bound([String(actorId), 0], [String(actorId), Number.MAX_SAFE_INTEGER]);
      msgIdx.openCursor(msgRange).onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };

      const metaIdx = tx.objectStore(STORE_CONV_META).index('by_actor');
      metaIdx.openCursor(IDBKeyRange.only(String(actorId))).onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };

      tx.objectStore(STORE_CACHE).delete(String(actorId));
      tx.objectStore(STORE_CONTACTS).index('by_actor').openCursor(IDBKeyRange.only(String(actorId))).onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) return;
        cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getStats(actorId) {
    const db = await openDB();
    if (!db) {
      let count = 0;
      let bytes = 0;
      memMessages.forEach((arr, k) => {
        if (!k.startsWith(actorId + '::')) return;
        count += arr.length;
        arr.forEach((m) => { bytes += m.approx_bytes || 256; });
      });
      return { dbName: DB_NAME, engine: 'memory_fallback', messageCount: count, approxBytes: bytes };
    }

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MESSAGES, 'readonly');
      const idx = tx.objectStore(STORE_MESSAGES).index('by_actor_ts');
      const range = IDBKeyRange.bound([String(actorId), 0], [String(actorId), Number.MAX_SAFE_INTEGER]);
      let count = 0;
      let bytes = 0;
      idx.openCursor(range).onsuccess = function (e) {
        const cursor = e.target.result;
        if (!cursor) {
          resolve({ dbName: DB_NAME, engine: 'indexeddb', messageCount: count, approxBytes: bytes });
          return;
        }
        count += 1;
        bytes += Number(cursor.value.approx_bytes) || 256;
        cursor.continue();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getKeyPair(actorId) {
    if (!actorId) return null;
    const pk = 'e2ee_keys::' + String(actorId);
    const db = await openDB();
    if (!db) return memCache.get(pk) || null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_CACHE, 'readonly');
        const req = tx.objectStore(STORE_CACHE).get(pk);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      } catch (_) { resolve(null); }
    });
  }

  async function saveKeyPair(actorId, bundle) {
    if (!actorId || !bundle) return;
    const pk = 'e2ee_keys::' + String(actorId);
    const db = await openDB();
    if (!db) { memCache.set(pk, bundle); return; }
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_CACHE, 'readwrite');
        tx.objectStore(STORE_CACHE).put({ pk, value: bundle, updated_at: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (e) { reject(e); }
    });
  }


  async function deleteMessage(actorId, convId, msgId) {
    if (!actorId || !convId || !msgId) return false;
    const pk = msgPk(actorId, convId, msgId);
    const mp = metaPk(actorId, convId);
    const db = await openDB();
    if (!db) {
      const arr = (memMessages.get(mp) || []).filter((x) => x.msg_id !== String(msgId));
      memMessages.set(mp, arr);
      const last = arr[arr.length - 1];
      if (last) {
        memMeta.set(mp, { pk: mp, actor_id: actorId, conv_id: convId, last_text: formatPreviewText(last), last_ts: last.ts });
      } else {
        memMeta.delete(mp);
      }
      return true;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_CONV_META], 'readwrite');
      const ms = tx.objectStore(STORE_MESSAGES);
      const cs = tx.objectStore(STORE_CONV_META);
      ms.delete(pk);
      const idx = ms.index('by_actor_conv_ts');
      const range = IDBKeyRange.bound([String(actorId), String(convId), 0], [String(actorId), String(convId), Number.MAX_SAFE_INTEGER]);
      const curReq = idx.openCursor(range, 'prev');
      curReq.onsuccess = function (e) {
        const cur = e.target.result;
        if (cur && cur.value && cur.value.pk === pk) {
          cur.continue();
          return;
        }
        if (cur && cur.value) {
          cs.put({ pk: mp, actor_id: String(actorId), conv_id: String(convId), last_text: formatPreviewText(cur.value), last_ts: cur.value.ts });
        } else {
          cs.delete(mp);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  }

  async function markMessageRecalled(actorId, convId, msgId, recalledBy) {
    if (!actorId || !convId || !msgId) return false;
    const pk = msgPk(actorId, convId, msgId);
    const mp = metaPk(actorId, convId);
    const db = await openDB();
    if (!db) {
      const arr = memMessages.get(mp) || [];
      const target = arr.find((x) => x.msg_id === String(msgId));
      if (!target) return false;
      target.recalled = true;
      target.recalled_by = String(recalledBy || target.from_actor || '');
      target.text = '';
      target.file = null;
      target.reply_to = null;
      target.quote = null;
      const last = arr[arr.length - 1];
      if (last && last.msg_id === target.msg_id) {
        memMeta.set(mp, { pk: mp, actor_id: actorId, conv_id: convId, last_text: formatPreviewText(last), last_ts: last.ts });
      }
      return true;
    }
    let updated = false;
    await new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_MESSAGES, STORE_CONV_META], 'readwrite');
      const ms = tx.objectStore(STORE_MESSAGES);
      const cs = tx.objectStore(STORE_CONV_META);
      const getReq = ms.get(pk);
      getReq.onsuccess = function () {
        const rec = getReq.result;
        if (!rec) return;
        updated = true;
        rec.recalled = true;
        rec.recalled_by = String(recalledBy || rec.from_actor || '');
        rec.text = '';
        rec.file = null;
        rec.reply_to = null;
        rec.quote = null;
        rec.approx_bytes = estimateBytes(rec);
        ms.put(rec);
        const metaReq = cs.get(mp);
        metaReq.onsuccess = function () {
          const prev = metaReq.result;
          if (prev && Number(prev.last_ts) <= Number(rec.ts)) {
            cs.put({ pk: mp, actor_id: String(actorId), conv_id: String(convId), last_text: formatPreviewText(rec), last_ts: rec.ts });
          }
        };
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return updated;
  }

  globalScope.SocialIDB = {
    DB_NAME,
    isFallback: () => memoryFallback,
    open: openDB,
    appendMessage,
    appendMessages,
    deleteMessage,
    markMessageRecalled,
    getMessagesPage,
    getAllConvMetas,
    saveContacts,
    getContacts,
    deleteContact,
    pruneOlderThanDays,
    clearConversation,
    clearActorData,
    getStats,
    getKeyPair,
    saveKeyPair
  };
})(window);
