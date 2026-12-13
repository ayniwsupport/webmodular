'use strict';

/* ============================================================================
 * 2.1 IndexedDB 本地持久化引擎（严格门禁：无痕/禁用直接阻断，不做降级）
 * 接管 3 张高增长表：drafts（文章与归档）、memories（记忆资料库）、tasks（后台任务）
 * ============================================================================ */
(function (globalScope) {
  const DB_NAME = 'ayn_local_db';
  const DB_VERSION = 1;
  const STORES = ['drafts', 'memories', 'tasks'];

  let _db = null;
  let _pendingWrites = 0;

  function _reqToPromise(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB request failed')); };
    });
  }

  function _txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('IndexedDB transaction error')); };
      tx.onabort = function () { reject(tx.error || new Error('IndexedDB transaction aborted')); };
    });
  }

  const AynIDB = {
    DB_NAME: DB_NAME,
    STORES: STORES.slice(),
    ready: false,
    lastError: null,

    isAvailable: function () {
      return typeof globalScope !== 'undefined' && !!globalScope.indexedDB;
    },

    open: function (timeoutMs) {
      const self = this;
      if (_db && this.ready) return Promise.resolve(_db);
      if (!this.isAvailable()) {
        const err = new Error('INDEXEDDB_UNAVAILABLE');
        this.lastError = err;
        return Promise.reject(err);
      }

      const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : 2500;

      return new Promise(function (resolve, reject) {
        let settled = false;
        const timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          const err = new Error('INDEXEDDB_TIMEOUT');
          self.lastError = err;
          reject(err);
        }, limit);

        let req;
        try {
          req = globalScope.indexedDB.open(DB_NAME, DB_VERSION);
        } catch (openErr) {
          clearTimeout(timer);
          settled = true;
          self.lastError = openErr;
          reject(openErr);
          return;
        }

        req.onupgradeneeded = function (ev) {
          const db = ev.target.result;
          STORES.forEach(function (name) {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: 'id' });
            }
          });
        };

        req.onblocked = function () {
          if (settled) return;
          clearTimeout(timer);
          settled = true;
          const err = new Error('INDEXEDDB_BLOCKED');
          self.lastError = err;
          reject(err);
        };

        req.onerror = function () {
          if (settled) return;
          clearTimeout(timer);
          settled = true;
          const err = req.error || new Error('INDEXEDDB_OPEN_ERROR');
          self.lastError = err;
          reject(err);
        };

        req.onsuccess = function () {
          if (settled) return;
          const db = req.result;
          try {
            const tx = db.transaction(['tasks'], 'readwrite');
            const store = tx.objectStore('tasks');
            store.put({ id: '__probe__', at: Date.now() });
            store.delete('__probe__');
            tx.oncomplete = function () {
              if (settled) return;
              clearTimeout(timer);
              settled = true;
              _db = db;
              self.ready = true;
              self.lastError = null;
              try {
                if (globalScope.navigator && globalScope.navigator.storage && typeof globalScope.navigator.storage.persist === 'function') {
                  globalScope.navigator.storage.persist().catch(function () {});
                }
              } catch (_) {}
              resolve(db);
            };
            tx.onerror = tx.onabort = function () {
              if (settled) return;
              clearTimeout(timer);
              settled = true;
              try { db.close(); } catch (_) {}
              const err = tx.error || new Error('INDEXEDDB_WRITE_PROBE_FAILED');
              self.lastError = err;
              reject(err);
            };
          } catch (probeErr) {
            clearTimeout(timer);
            settled = true;
            try { db.close(); } catch (_) {}
            self.lastError = probeErr;
            reject(probeErr);
          }
        };
      });
    },

    getAll: async function (storeName) {
      const db = await this.open();
      const tx = db.transaction([storeName], 'readonly');
      const items = await _reqToPromise(tx.objectStore(storeName).getAll());
      return Array.isArray(items) ? items : [];
    },

    get: async function (storeName, id) {
      const db = await this.open();
      const tx = db.transaction([storeName], 'readonly');
      return _reqToPromise(tx.objectStore(storeName).get(id));
    },

    put: async function (storeName, record) {
      _pendingWrites++;
      try {
        const db = await this.open();
        const tx = db.transaction([storeName], 'readwrite');
        tx.objectStore(storeName).put(record);
        await _txDone(tx);
      } finally {
        _pendingWrites = Math.max(0, _pendingWrites - 1);
      }
    },

    replaceAll: async function (storeName, records) {
      _pendingWrites++;
      try {
        const db = await this.open();
        const tx = db.transaction([storeName], 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        const arr = Array.isArray(records) ? records : [];
        for (let i = 0; i < arr.length; i++) {
          const item = arr[i];
          if (item && item.id) {
            store.put(item);
          }
        }
        await _txDone(tx);
      } finally {
        _pendingWrites = Math.max(0, _pendingWrites - 1);
      }
    },

    clear: async function (storeName) {
      _pendingWrites++;
      try {
        const db = await this.open();
        const tx = db.transaction([storeName], 'readwrite');
        tx.objectStore(storeName).clear();
        await _txDone(tx);
      } finally {
        _pendingWrites = Math.max(0, _pendingWrites - 1);
      }
    },

    exportAll: async function () {
      const memories = await this.getAll('memories');
      const drafts = await this.getAll('drafts');
      const taskRec = await this.get('tasks', 'task_state');
      return {
        memories: memories,
        drafts: drafts,
        tasks: (taskRec && taskRec.data) ? taskRec.data : null
      };
    },

    importAll: async function (payload) {
      if (!payload || typeof payload !== 'object') return;
      if (Array.isArray(payload.memories)) {
        await this.replaceAll('memories', payload.memories);
      }
      if (Array.isArray(payload.drafts)) {
        await this.replaceAll('drafts', payload.drafts);
      }
      if (payload.tasks && typeof payload.tasks === 'object') {
        await this.put('tasks', { id: 'task_state', data: payload.tasks, updatedAt: Date.now() });
      }
    },

    hasPendingWrites: function () {
      return _pendingWrites > 0;
    }
  };

  if (typeof globalScope !== 'undefined' && globalScope.addEventListener) {
    globalScope.addEventListener('beforeunload', function (e) {
      if (_pendingWrites > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  globalScope.AynIDB = AynIDB;
})(typeof window !== 'undefined' ? window : globalThis);
