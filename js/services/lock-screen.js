'use strict';

/* ============================================================================
 * SessionDocStore — 会话级多文档缓存（确保当前对话内任意上传文档均可随时提问引用）
 * ============================================================================ */
const SessionDocStore = (function () {
  const STORAGE_KEY = 'ayn_session_docs_v1';
  const MAX_DOCS = 20;
  let _docs = [];
  let _loaded = false;

  function _readStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const v = window.localStorage.getItem(STORAGE_KEY);
        if (v) return v;
      }
    } catch (_) {}
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        return window.sessionStorage.getItem(STORAGE_KEY) || '';
      }
    } catch (_) {}
    return '';
  }

  function _writeStorage(str) {
    let ok = false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, str);
        ok = true;
      }
    } catch (_) {}
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(STORAGE_KEY, str);
        ok = true;
      }
    } catch (_) {}
    return ok;
  }

  function _load() {
    if (_loaded) return _docs;
    _loaded = true;
    try {
      const raw = _readStorage();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          _docs = parsed.filter(function (d) { return d && d.id && typeof d.text === 'string' && d.text.trim(); });
        }
      }
    } catch (_) {
      _docs = [];
    }
    return _docs;
  }

  function _save() {
    const slim = _docs.map(function (d) {
      return {
        id: String(d.id || ''),
        fileName: String(d.fileName || 'document'),
        text: String(d.text || '').slice(0, 160000),
        kind: String(d.kind || 'text'),
        source: String(d.source || 'upload'),
        sourceUrl: String(d.sourceUrl || (d.info && d.info.sourceUrl) || ''),
        isUploaded: d.isUploaded !== false,
        html: '',
        addedAt: Number(d.addedAt) || Date.now()
      };
    });
    if (!_writeStorage(JSON.stringify(slim))) {
      const lite = _docs.map(function (d) {
        return {
          id: String(d.id || ''),
          fileName: String(d.fileName || 'document'),
          text: String(d.text || '').slice(0, 50000),
          kind: String(d.kind || 'text'),
          source: String(d.source || 'upload'),
          sourceUrl: String(d.sourceUrl || (d.info && d.info.sourceUrl) || ''),
          isUploaded: d.isUploaded !== false,
          addedAt: Number(d.addedAt) || Date.now()
        };
      });
      _writeStorage(JSON.stringify(lite));
    }
  }

  return {
    add: function (entry) {
      if (!entry || !entry.id || !String(entry.text || '').trim()) return null;
      if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(entry.id))) {
        return null;
      }
      _load();
      const fName = String(entry.fileName || entry.name || 'document');
      const isPdf = !!(entry.isPdf || (entry.file && (/\.pdf$/i.test(entry.file.name || '') || entry.file.type === 'application/pdf')) || /\.pdf$/i.test(fName));
      const kind = String(entry.kind || (isPdf ? 'pdf' : ((entry.info && entry.info.isMd) ? 'md' : ((entry.info && (entry.info.isDocx || entry.info.isSheet)) ? 'html' : 'text'))));
      const norm = {
        id: String(entry.id),
        fileName: fName,
        text: String(entry.text || '').trim(),
        kind: kind,
        source: String(entry.source || (/^(memdoc_|task_|briefing_)/.test(String(entry.id || '')) ? 'internal' : 'upload')),
        sourceUrl: String(entry.sourceUrl || (entry.info && entry.info.sourceUrl) || ''),
        isUploaded: typeof entry.isUploaded === 'boolean' ? entry.isUploaded : !(/^(memdoc_|task_|briefing_)/.test(String(entry.id || '')) || entry.source === 'memory' || entry.source === 'task' || entry.source === 'briefing'),
        isPdf: isPdf,
        html: String(entry.html || (entry.info && (entry.info.mdHtml || entry.info.html)) || ''),
        file: entry.file || null,
        info: entry.info || {},
        addedAt: Number(entry.addedAt) || Date.now()
      };
      const existIdx = _docs.findIndex(function (d) { return d.id === norm.id; });
      if (existIdx >= 0) _docs[existIdx] = norm;
      else _docs.push(norm);
      if (_docs.length > MAX_DOCS) _docs = _docs.slice(_docs.length - MAX_DOCS);
      _save();
      if (typeof AppState !== 'undefined') {
        AppState.stageDocs = _docs.slice();
        AppState.stageActiveDoc = norm;
      }
      return norm;
    },
    getAll: function () {
      _load();
      if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged) {
        return _docs.filter(function (d) { return d && !ArchivedDocStore.isPurged(d.id); });
      }
      return _docs.slice();
    },
    getById: function (id) {
      _load();
      return _docs.find(function (d) { return d.id === id; }) || null;
    },
    remove: function (id) {
      if (!id) return false;
      _load();
      const before = _docs.length;
      _docs = _docs.filter(function (d) { return d && d.id !== id; });
      _save();
      if (typeof AppState !== 'undefined') {
        AppState.stageDocs = _docs.slice();
        if (AppState.stageActiveDoc && AppState.stageActiveDoc.id === id) {
          AppState.stageActiveDoc = _docs.length ? _docs[_docs.length - 1] : null;
        }
      }
      return _docs.length !== before;
    },
    clear: function () {
      _docs = [];
      _loaded = true;
      try { if (typeof window !== 'undefined' && window.localStorage) window.localStorage.removeItem(STORAGE_KEY); } catch (_) {}
      try { if (typeof window !== 'undefined' && window.sessionStorage) window.sessionStorage.removeItem(STORAGE_KEY); } catch (_) {}
      if (typeof AppState !== 'undefined') {
        AppState.stageDocs = [];
        AppState.stageActiveDoc = null;
      }
    },
    buildPromptContext: function (queryText, providerId) {
      const docs = this.getAll();
      if (!docs.length) return '';
      const TOTAL_BUDGET = (providerId === 'ollama') ? 28000 : 80000;
      const qStr = String(queryText || '').toLowerCase();
      const qTokens = qStr
        .replace(/[^\u4e00-\u9fa5a-z0-9._-]+/gi, ' ')
        .split(/\s+/)
        .filter(function (w) { return w.length >= 2; });

      const indexLines = docs.map(function (d, i) {
        return '  [' + (i + 1) + '] ' + d.fileName + ' (' + d.text.length + ' chars)';
      });
      const totalLen = docs.reduce(function (sum, d) { return sum + d.text.length; }, 0);

      if (totalLen <= TOTAL_BUDGET) {
        const fullBlocks = docs.map(function (d, i) {
          return '=== Document [' + (i + 1) + ']: ' + d.fileName + ' ===\n' + d.text;
        }).join('\n\n');
        return (
          'SESSION UPLOADED DOCUMENTS (' + docs.length + ' total — all cached for this conversation; answer questions about ANY of them accurately):\n' +
          indexLines.join('\n') + '\n\n' + fullBlocks
        );
      }

      const scored = docs.map(function (d, i) {
        const nameLow = d.fileName.toLowerCase();
        const textLow = d.text.toLowerCase();
        let score = 1;
        let bestMatchPos = -1;
        if (qStr && (qStr.indexOf(nameLow) !== -1 || qStr.indexOf(nameLow.replace(/\.[^.]+$/, '')) !== -1)) {
          score += 12;
        }
        for (let ti = 0; ti < qTokens.length; ti++) {
          const tok = qTokens[ti];
          if (nameLow.indexOf(tok) !== -1) score += 6;
          const pos = textLow.indexOf(tok);
          if (pos !== -1) {
            score += 2;
            if (bestMatchPos === -1) bestMatchPos = pos;
          }
        }
        if (i === docs.length - 1) score += 1;
        return { doc: d, idx: i, score: score, bestMatchPos: bestMatchPos };
      });

      const sumScore = scored.reduce(function (s, x) { return s + x.score; }, 0) || 1;
      const minPerDoc = Math.min(4000, Math.floor(TOTAL_BUDGET / Math.max(1, docs.length)));
      const allocBlocks = scored.map(function (item) {
        const d = item.doc;
        const share = Math.max(minPerDoc, Math.floor((TOTAL_BUDGET * item.score) / sumScore));
        if (d.text.length <= share) {
          return '=== Document [' + (item.idx + 1) + ']: ' + d.fileName + ' (full) ===\n' + d.text;
        }
        if (item.bestMatchPos > 600) {
          const headLen = Math.floor(share * 0.45);
          const winLen = share - headLen;
          const start = Math.max(headLen, item.bestMatchPos - Math.floor(winLen * 0.35));
          const excerpt = d.text.slice(0, headLen) + '\n... [relevant excerpt] ...\n' + d.text.slice(start, start + winLen);
          return '=== Document [' + (item.idx + 1) + ']: ' + d.fileName + ' (excerpt of ' + d.text.length + ' chars) ===\n' + excerpt;
        }
        return '=== Document [' + (item.idx + 1) + ']: ' + d.fileName + ' (excerpt of ' + d.text.length + ' chars) ===\n' + d.text.slice(0, share);
      }).join('\n\n');

      return (
        'SESSION UPLOADED DOCUMENTS (' + docs.length + ' total — all cached for this conversation; answer questions about ANY of them accurately):\n' +
        indexLines.join('\n') + '\n\n' + allocBlocks
      );
    }
  };
})();

if (typeof window !== 'undefined') window.SessionDocStore = SessionDocStore;

/* ============================================================================
 * ArchivedDocStore — 归档文档库（持久化保存结束会话/主动移除的遗留文档 + 彻底删除黑名单）
 * 规则：
 * - 归档文档必须先「引用到当前会话」后方可进入阅读空间阅读。
 * - 执行「彻底删除」后写入持久黑名单，并从会话/阅读器/对话历史引用中抹除，系统完全不可见。
 * ============================================================================ */
const ArchivedDocStore = (function () {
  const ARCHIVE_KEY = 'ayn_archived_docs_v1';
  const PURGED_KEY = 'ayn_purged_doc_ids_v1';
  const MAX_ARCHIVED = 40;
  const MAX_PURGED = 300;
  let _items = [];
  let _purgedSet = new Set();
  let _loaded = false;

  function _readKey(key) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const v = window.localStorage.getItem(key);
        if (v) return v;
      }
    } catch (_) {}
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        return window.sessionStorage.getItem(key) || '';
      }
    } catch (_) {}
    return '';
  }

  function _writeKey(key, str) {
    let ok = false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, str);
        ok = true;
      }
    } catch (_) {}
    if (!ok) {
      try {
        if (typeof window !== 'undefined' && window.sessionStorage) {
          window.sessionStorage.setItem(key, str);
          ok = true;
        }
      } catch (_) {}
    }
    return ok;
  }

  function _load() {
    if (_loaded) return;
    _loaded = true;
    try {
      const pRaw = _readKey(PURGED_KEY);
      if (pRaw) {
        const pArr = JSON.parse(pRaw);
        if (Array.isArray(pArr)) {
          _purgedSet = new Set(pArr.filter(Boolean).map(String));
        }
      }
    } catch (_) {
      _purgedSet = new Set();
    }
    try {
      const raw = _readKey(ARCHIVE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          _items = arr.filter(function (d) {
            return d && d.id && typeof d.text === 'string' && d.text.trim() && !_purgedSet.has(String(d.id));
          });
        }
      }
    } catch (_) {
      _items = [];
    }
  }

  function _savePurged() {
    const arr = Array.from(_purgedSet).slice(-MAX_PURGED);
    _writeKey(PURGED_KEY, JSON.stringify(arr));
  }

  function _save() {
    const sorted = _items
      .filter(function (d) { return d && d.id && !_purgedSet.has(String(d.id)); })
      .sort(function (a, b) { return (Number(b.archivedAt) || 0) - (Number(a.archivedAt) || 0); })
      .slice(0, MAX_ARCHIVED);
    _items = sorted;

    const full = sorted.map(function (d) {
      return {
        id: String(d.id),
        fileName: String(d.fileName || 'document'),
        text: String(d.text || '').slice(0, 160000),
        html: String(d.html || '').slice(0, 160000),
        kind: String(d.kind || 'text'),
        source: String(d.source || 'upload'),
        isUploaded: d.isUploaded !== false,
        charCount: Number(d.charCount) || String(d.text || '').length,
        originalAddedAt: Number(d.originalAddedAt) || Date.now(),
        archivedAt: Number(d.archivedAt) || Date.now()
      };
    });
    if (_writeKey(ARCHIVE_KEY, JSON.stringify(full))) return true;

    // Quota fallback 1: drop pre-rendered HTML and cap text at 40k
    const slim = sorted.map(function (d) {
      return {
        id: String(d.id),
        fileName: String(d.fileName || 'document'),
        text: String(d.text || '').slice(0, 40000),
        html: '',
        kind: String(d.kind || 'text'),
        source: String(d.source || 'upload'),
        isUploaded: d.isUploaded !== false,
        charCount: Number(d.charCount) || String(d.text || '').length,
        originalAddedAt: Number(d.originalAddedAt) || Date.now(),
        archivedAt: Number(d.archivedAt) || Date.now()
      };
    });
    if (_writeKey(ARCHIVE_KEY, JSON.stringify(slim))) return true;

    // Quota fallback 2: keep 15 newest docs
    return _writeKey(ARCHIVE_KEY, JSON.stringify(slim.slice(0, 15)));
  }

  function _normalize(entry) {
    if (!entry || !entry.id) return null;
    const id = String(entry.id);
    if (_purgedSet.has(id)) return null;
    const text = String(entry.text || '').trim();
    if (!text) return null;
    const fName = String(entry.fileName || entry.name || 'document').trim() || 'document';
    const isInternal = /^(memdoc_|taskdoc_|task_|briefing_)/.test(id) || entry.source === 'memory' || entry.source === 'task' || entry.source === 'briefing';
    const isUploaded = typeof entry.isUploaded === 'boolean' ? entry.isUploaded : !isInternal;
    const rawKind = String(entry.kind || '');
    const inferredKind = rawKind && rawKind !== 'pdf'
      ? rawKind
      : ((/\.(md|markdown)$/i.test(fName) || (entry.info && entry.info.isMd)) ? 'md'
        : ((/\.pdf$/i.test(fName) || entry.isPdf) ? 'pdf'
        : ((/\.(docx|xlsx|xls|csv)$/i.test(fName) || (entry.info && (entry.info.isDocx || entry.info.isSheet))) ? 'html' : 'text')));
    const htmlStr = (inferredKind === 'md' || inferredKind === 'html')
      ? String(entry.html || (entry.info && (entry.info.mdHtml || entry.info.html)) || '')
      : '';
    return {
      id: id,
      fileName: fName,
      text: text,
      html: htmlStr,
      kind: inferredKind,
      source: String(entry.source || (isUploaded ? 'upload' : 'internal')),
      isUploaded: isUploaded,
      charCount: text.length,
      originalAddedAt: Number(entry.addedAt || entry.originalAddedAt) || Date.now(),
      archivedAt: Date.now()
    };
  }

  function _upsert(norm) {
    if (!norm) return null;
    const headSig = norm.text.slice(0, 120);
    const idx = _items.findIndex(function (d) {
      if (!d) return false;
      if (d.id === norm.id) return true;
      return d.fileName === norm.fileName && (Number(d.charCount) || (d.text || '').length) === norm.charCount && String(d.text || '').slice(0, 120) === headSig;
    });
    if (idx >= 0) {
      const prev = _items[idx];
      _items[idx] = {
        id: prev.id,
        fileName: norm.fileName || prev.fileName,
        text: norm.text.length >= String(prev.text || '').length ? norm.text : prev.text,
        html: norm.html || prev.html || '',
        kind: norm.kind || prev.kind || 'text',
        source: norm.source || prev.source || 'upload',
        isUploaded: typeof norm.isUploaded === 'boolean' ? norm.isUploaded : (prev.isUploaded !== false),
        charCount: Math.max(norm.charCount, Number(prev.charCount) || 0),
        originalAddedAt: prev.originalAddedAt || norm.originalAddedAt,
        archivedAt: Date.now()
      };
      return _items[idx];
    }
    _items.unshift(norm);
    return norm;
  }

  function _collectActiveSessionDocs() {
    const map = {};
    const order = [];
    const push = function (d) {
      if (!d || !d.id) return;
      const id = String(d.id);
      if (_purgedSet.has(id)) return;
      if (!map[id]) {
        map[id] = d;
        order.push(id);
      } else {
        const cur = map[id];
        if (!String(cur.text || '').trim() && String(d.text || '').trim()) {
          map[id] = Object.assign({}, cur, d);
        }
      }
    };
    if (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) {
      SessionDocStore.getAll().forEach(push);
    }
    if (typeof UnifiedStudio !== 'undefined' && Array.isArray(UnifiedStudio.docs)) {
      UnifiedStudio.docs.forEach(push);
    }
    if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.docsById) {
      Object.keys(WorkModePdfReader.docsById).forEach(function (k) {
        push(WorkModePdfReader.docsById[k]);
      });
    }
    if (typeof AppState !== 'undefined' && Array.isArray(AppState.stageDocs)) {
      AppState.stageDocs.forEach(push);
    }
    return order.map(function (id) { return map[id]; });
  }

  return {
    isPurged: function (id) {
      if (!id) return false;
      _load();
      return _purgedSet.has(String(id));
    },

    getAll: function () {
      _load();
      return _items
        .filter(function (d) { return d && d.id && !_purgedSet.has(String(d.id)); })
        .slice()
        .sort(function (a, b) { return (Number(b.archivedAt) || 0) - (Number(a.archivedAt) || 0); });
    },

    getById: function (id) {
      if (!id) return null;
      _load();
      const s = String(id);
      if (_purgedSet.has(s)) return null;
      return _items.find(function (d) { return d && d.id === s; }) || null;
    },

    archive: function (entry) {
      _load();
      const norm = _normalize(entry);
      if (!norm) return null;
      const saved = _upsert(norm);
      _save();
      return saved;
    },

    archiveMany: function (entries) {
      _load();
      const list = Array.isArray(entries) ? entries : [];
      let count = 0;
      for (let i = 0; i < list.length; i++) {
        const norm = _normalize(list[i]);
        if (norm && _upsert(norm)) count++;
      }
      if (count > 0) _save();
      return count;
    },

    collectActiveDocs: function () {
      _load();
      return _collectActiveSessionDocs();
    },

    archiveAndClearCurrentSession: function () {
      _load();
      const activeDocs = _collectActiveSessionDocs();
      const archivedCount = activeDocs.length ? this.archiveMany(activeDocs) : 0;

      if (typeof SessionDocStore !== 'undefined' && SessionDocStore.clear) {
        SessionDocStore.clear();
      }
      if (typeof UnifiedStudio !== 'undefined') {
        UnifiedStudio.docs = [];
        UnifiedStudio.activeItemId = '';
        UnifiedStudio.activeItemType = 'read';
        UnifiedStudio.quotedContexts = [];
        UnifiedStudio.selectedPassage = '';
        UnifiedStudio.selectionRect = null;
        UnifiedStudio.savedSelectionRange = null;
        UnifiedStudio.floatingReply = '';
        if (typeof UnifiedStudio.syncQuoteBadge === 'function') UnifiedStudio.syncQuoteBadge();
        if (typeof UnifiedStudio.isOpen === 'function' && UnifiedStudio.isOpen() && typeof UnifiedStudio.close === 'function') {
          UnifiedStudio.close();
        }
      }
      if (typeof WorkModePdfReader !== 'undefined') {
        if (WorkModePdfReader.docsById) WorkModePdfReader.docsById = {};
        WorkModePdfReader.currentDoc = null;
      }
      if (typeof AppState !== 'undefined') {
        AppState.stageDocs = [];
        AppState.stageActiveDoc = null;
      }
      if (typeof UI !== 'undefined') {
        if (typeof UI.renderStageDocChip === 'function') UI.renderStageDocChip();
        if (UI.activeOsSpace === 'memory' && typeof UI.renderOsMemorySpace === 'function') {
          UI.renderOsMemorySpace();
        }
      }
      return archivedCount;
    },

    referenceToSession: function (id) {
      _load();
      const hit = this.getById(id);
      if (!hit) return null;
      const restoreKind = hit.kind === 'pdf' ? (hit.html ? 'html' : 'text') : (hit.kind || 'text');
      const docEntry = {
        id: hit.id,
        fileName: hit.fileName,
        name: hit.fileName,
        text: hit.text,
        html: hit.html || ((restoreKind === 'md' && typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(hit.text) : ''),
        kind: restoreKind,
        source: hit.source || (hit.isUploaded ? 'upload' : 'internal'),
        isUploaded: hit.isUploaded !== false,
        isPdf: false,
        file: null,
        addedAt: Date.now()
      };
      if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add) {
        SessionDocStore.add(docEntry);
      }
      if (typeof WorkModePdfReader !== 'undefined') {
        if (!WorkModePdfReader.docsById) WorkModePdfReader.docsById = {};
        WorkModePdfReader.docsById[docEntry.id] = docEntry;
        WorkModePdfReader.currentDoc = docEntry;
      }
      if (typeof UnifiedStudio !== 'undefined') {
        if (typeof UnifiedStudio.syncSessionDocs === 'function') UnifiedStudio.syncSessionDocs();
        UnifiedStudio.activeItemType = 'read';
        UnifiedStudio.activeItemId = docEntry.id;
      }
      return docEntry;
    },

    purge: function (id) {
      if (!id) return false;
      _load();
      const s = String(id);
      const hit = _items.find(function (d) { return d && d.id === s; });
      _items = _items.filter(function (d) { return d && d.id !== s; });
      _purgedSet.add(s);
      _savePurged();
      _save();

      // Remove from active session & reader stores too
      if (typeof SessionDocStore !== 'undefined' && typeof SessionDocStore.remove === 'function') {
        SessionDocStore.remove(s);
      }
      if (typeof WorkModePdfReader !== 'undefined') {
        if (WorkModePdfReader.docsById && WorkModePdfReader.docsById[s]) {
          delete WorkModePdfReader.docsById[s];
        }
        if (WorkModePdfReader.currentDoc && WorkModePdfReader.currentDoc.id === s) {
          const remain = WorkModePdfReader.docsById ? Object.keys(WorkModePdfReader.docsById) : [];
          WorkModePdfReader.currentDoc = remain.length ? WorkModePdfReader.docsById[remain[remain.length - 1]] : null;
        }
      }
      if (typeof UnifiedStudio !== 'undefined') {
        if (Array.isArray(UnifiedStudio.docs)) {
          UnifiedStudio.docs = UnifiedStudio.docs.filter(function (d) { return d && d.id !== s; });
        }
        if (Array.isArray(UnifiedStudio.quotedContexts) && hit && hit.fileName) {
          UnifiedStudio.quotedContexts = UnifiedStudio.quotedContexts.filter(function (q) { return q && q.sourceName !== hit.fileName; });
        }
        if (UnifiedStudio.activeItemId === s) {
          UnifiedStudio.activeItemId = (UnifiedStudio.docs && UnifiedStudio.docs[0]) ? UnifiedStudio.docs[0].id : '';
          UnifiedStudio.activeItemType = 'read';
        }
        if (typeof UnifiedStudio.syncQuoteBadge === 'function') UnifiedStudio.syncQuoteBadge();
        if (typeof UnifiedStudio.isOpen === 'function' && UnifiedStudio.isOpen() && typeof UnifiedStudio.render === 'function') {
          UnifiedStudio.render();
        }
      }
      if (typeof AppState !== 'undefined') {
        if (Array.isArray(AppState.stageDocs)) {
          AppState.stageDocs = AppState.stageDocs.filter(function (d) { return d && d.id !== s; });
        }
        if (AppState.stageActiveDoc && AppState.stageActiveDoc.id === s) {
          AppState.stageActiveDoc = (AppState.stageDocs && AppState.stageDocs.length) ? AppState.stageDocs[AppState.stageDocs.length - 1] : null;
        }
        // Scrub pdf_upload reference tags from active turns & saved memories so it is fully invisible
        if (Array.isArray(AppState.turns)) {
          const nextTurns = AppState.turns.filter(function (tr) { return !(tr && tr.type === 'pdf_upload' && tr.pdfDocId === s); });
          if (nextTurns.length !== AppState.turns.length) {
            AppState.turns = nextTurns;
            if (typeof Store !== 'undefined' && Store.saveTurns) Store.saveTurns(nextTurns);
          }
        }
        if (Array.isArray(AppState.memories)) {
          let memChanged = false;
          const nextMems = AppState.memories.map(function (m) {
            if (!m || !Array.isArray(m.transcript)) return m;
            const filteredTr = m.transcript.filter(function (tr) { return !(tr && tr.type === 'pdf_upload' && tr.pdfDocId === s); });
            if (filteredTr.length !== m.transcript.length) {
              memChanged = true;
              return Object.assign({}, m, { transcript: filteredTr });
            }
            return m;
          });
          if (memChanged && typeof Store !== 'undefined' && Store.saveMemories) {
            AppState.memories = Store.saveMemories(nextMems);
          }
        }
      }
      if (typeof UI !== 'undefined') {
        if (typeof UI.updateChatHistoryBadge === 'function') UI.updateChatHistoryBadge();
        if (typeof UI.renderStageDocChip === 'function') UI.renderStageDocChip();
      }
      return true;
    }
  };
})();
if (typeof window !== 'undefined') window.ArchivedDocStore = ArchivedDocStore;


/* ============================================================================
       * 9.9 强制密码锁屏系统（引导必设密码、加盐 SHA-256 存储、锁屏保留 PersonaManager 后台调度）
       * ============================================================================ */
      const LockScreen = {
        MIN_LEN: 4,
        draftPwd: '',
        draftConfirm: '',
        locked: false,
        pendingLockAfterSummary: false,
        pendingLockReason: '',
        captionTimer: 0,

        loadRecord: function () {
          try {
            const raw = safeGetItem(STORAGE_KEYS.LOCK);
            const parsed = raw ? JSON.parse(raw) : null;
            if (parsed && typeof parsed === 'object' && parsed.hash && parsed.salt) {
              return {
                salt: String(parsed.salt),
                hash: String(parsed.hash),
                setAt: Number(parsed.setAt) || 0
              };
            }
          } catch (e) { /* 忽略 */ }
          return null;
        },

        hasPasswordConfigured: function () {
          return !!this.loadRecord();
        },

        hashPassword: async function (password, salt) {
          const enc = new TextEncoder();
          const data = enc.encode(String(salt) + ':' + String(password));
          if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
            const buf = await window.crypto.subtle.digest('SHA-256', data);
            return Array.from(new Uint8Array(buf)).map(function (b) {
              return b.toString(16).padStart(2, '0');
            }).join('');
          }
          let h1 = 0x811c9dc5;
          let h2 = 0x01000193;
          const str = String(salt) + ':' + String(password);
          for (let i = 0; i < str.length; i++) {
            const ch = str.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
            h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
          }
          return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
        },

        setMandatoryPassword: async function (password) {
          const pwd = String(password || '');
          if (pwd.length < this.MIN_LEN) {
            return { ok: false, error: t('lockPwdMinLenErr', { n: this.MIN_LEN }) };
          }
          const salt = 'ayn_' + Math.random().toString(36).slice(2, 10) + '_' + Date.now().toString(36);
          const hash = await this.hashPassword(pwd, salt);
          safeSetItem(STORAGE_KEYS.LOCK, JSON.stringify({
            salt: salt,
            hash: hash,
            setAt: Date.now()
          }));
          this.draftPwd = '';
          this.draftConfirm = '';
          AppState.settings = Store.saveSettings({ lockPasswordRequired: true });
          Logger.info('lock', '引导阶段已设置强制锁屏密码');
          return { ok: true };
        },

        verifyPassword: async function (password) {
          const rec = this.loadRecord();
          if (!rec) return false;
          const candidate = await this.hashPassword(String(password || ''), rec.salt);
          return candidate === rec.hash;
        },

        showPersonaCaption: function (text, ttlMs) {
          const el = document.getElementById('lockPersonaBubble');
          if (!el) return;
          clearTimeout(this.captionTimer);
          const clean = String(text || '').trim();
          if (!clean) {
            el.classList.remove('show');
            return;
          }
          el.textContent = clean;
          el.onclick = function () { el.classList.remove('show'); };
          el.classList.add('show');
          if (lockOrb) lockOrb.burstFlash = 0.65;
          const ttl = ttlMs || Math.max(9000, clean.length * 260);
          this.captionTimer = setTimeout(function () {
            el.classList.remove('show');
          }, ttl);
        },

        requestLock: async function (reason) {
          if (!this.hasPasswordConfigured()) {
            UI.toast(t('lockNotConfigured'), 'warn');
            return false;
          }
          this.pendingLockAfterSummary = false;
          this.pendingLockReason = '';
          return this.lock(reason || 'manual');
        },

        lock: function (reason) {
          if (!this.hasPasswordConfigured()) {
            UI.toast(t('lockNotConfigured'), 'warn');
            return false;
          }
          this.locked = true;
          // 锁屏时彻底执行类似结束倾听的操作：停止识别、麦克风、TTS 播报与待播队列，同时保留 PersonaManager 后台运行
          try {
            if (typeof Conversation !== 'undefined') {
              if (AppState.settings.alwaysListen) {
                Conversation.applyAlwaysListen(false, false);
              } else {
                Conversation.stopSpeaking(true);
                stt.stop();
                meter.stop();
                tts.cancel();
                AppState.reqId++;
                AppState.speakId++;
                AppState.pendingUserText = '';
                AppState.deferredUserText = '';
                AppState.currentSentence = '';
                AppState.currentAnnounce = '';
                AppState.lastSpokenReply = '';
                AppState.lastSpeakEndAt = 0;
                if (AppState.convState !== 'idle') Conversation.setState('idle');
                else if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
              }
            } else {
              tts.cancel();
            }
            if (typeof PersonaManager !== 'undefined') {
              PersonaManager.pending = [];
              PersonaManager.heldText = '';
              PersonaManager.holdUntil = 0;
            }
            if (typeof UI !== 'undefined' && UI.closeWorkspace) UI.closeWorkspace();
            const td = document.getElementById('taskDrawerBackdrop');
            if (td) td.classList.add('hidden');
            const sm = document.getElementById('sessionSummaryModal');
            if (sm) sm.classList.add('hidden');
            const bubble = document.getElementById('personaBubble');
            if (bubble) bubble.classList.remove('show');
          } catch (e) { /* 忽略 */ }

          const modal = document.getElementById('lockScreenModal');
          const input = document.getElementById('lockUnlockInput');
          const errEl = document.getElementById('lockUnlockError');
          if (errEl) errEl.textContent = '';
          if (input) input.value = '';
          if (modal) modal.classList.remove('hidden');
          if (lockOrb) {
            lockOrb.setMuted(false);
            lockOrb.setState('idle');
            lockOrb.resize();
            lockOrb.start();
          }
          if (input) setTimeout(function () { input.focus(); }, 50);
          Logger.info('lock', '屏幕已锁定，已停止倾听与播报', { reason: reason || 'manual' });
          return true;
        },

        unlock: async function (password) {
          const ok = await this.verifyPassword(password);
          const errEl = document.getElementById('lockUnlockError');
          const input = document.getElementById('lockUnlockInput');
          if (!ok) {
            if (errEl) errEl.textContent = t('lockWrongPwd');
            if (input) { input.select(); input.focus(); }
            Logger.warn('lock', '解锁密码校验失败');
            return false;
          }
          this.locked = false;
          this.showPersonaCaption('');
          if (lockOrb) lockOrb.stop();
          if (errEl) errEl.textContent = '';
          if (input) input.value = '';
          const modal = document.getElementById('lockScreenModal');
          if (modal) modal.classList.add('hidden');
          Logger.info('lock', '屏幕已解锁');
          if (typeof UI !== 'undefined' && UI.toast) {
            UI.toast(t('lockUnlockedToast'), 'success');
            if (!AppState.workMode) {
              setTimeout(function () {
                if (!LockScreen.locked && !AppState.workMode) {
                  // toast suppressed for cleaner UX
                }
              }, 750);
            }
          }
          return true;
        }
      };

      const LLM = {
        _traceSeq: 0,
        resolveOllamaUrl: function (baseUrl, endpointPath) {
          const raw = String(baseUrl || 'http://localhost:11434').trim().replace(/\/+$/, '');
          const root = raw
            .replace(/\/api\/chat$/i, '')
            .replace(/\/api\/tags$/i, '')
            .replace(/\/api$/i, '')
            .replace(/\/v1\/chat\/completions$/i, '')
            .replace(/\/v1$/i, '');
          return root + endpointPath;
        },

        fetchOllamaModels: async function (baseUrl, apiKey) {
          const url = this.resolveOllamaUrl(baseUrl, '/api/tags');
          const headers = {};
          if (apiKey && String(apiKey).trim()) {
            headers.Authorization = 'Bearer ' + String(apiKey).trim();
          }
          const res = await this.fetchWithTimeout(url, { method: 'GET', headers: headers }, 6000, 'ollama');
          if (!res.ok) throw new Error('Ollama ' + res.status + ': ' + (await res.text()).slice(0, 140));
          const data = await res.json();
          const list = Array.isArray(data && data.models) ? data.models : [];
          return list.map(function (m) { return String((m && (m.name || m.model)) || '').trim(); }).filter(Boolean);
        },
        extractJson: function (text) {
          const s = String(text || '').trim();
          try { return JSON.parse(s); } catch (e) { /* 继续提取 */ }
          const m = s.match(/\{[\s\S]*\}/);
          if (m) {
            try { return JSON.parse(m[0]); } catch (e) { /* 忽略 */ }
          }
          throw new Error('Invalid JSON response');
        },

        formatNetworkError: function (providerId, isTimeout, rawMsg) {
          const meta = PROVIDERS_META[providerId] || { shortName: providerId };
          if (isTimeout) {
            return t('netErrTimeout', { name: meta.shortName });
          }
          if (/failed to fetch|networkerror|load failed|fetch/i.test(String(rawMsg || ''))) {
            return t('netErrConnect', { name: meta.shortName });
          }
          return rawMsg || t('netErrGeneric');
        },

        fetchWithTimeout: async function (url, fetchOpts, timeoutMs, providerId) {
          const ms = Number(timeoutMs) || 15000;
          const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
          let timer = null;
          let timedOut = false;
          if (controller) {
            timer = setTimeout(function () {
              timedOut = true;
              controller.abort();
            }, ms);
          }
          try {
            const optsWithSignal = controller ? Object.assign({}, fetchOpts, { signal: controller.signal }) : fetchOpts;
            return await fetch(url, optsWithSignal);
          } catch (err) {
            if (timedOut || (err && err.name === 'AbortError')) {
              throw new Error(this.formatNetworkError(providerId, true, 'timeout'));
            }
            throw new Error(this.formatNetworkError(providerId, false, err && err.message ? err.message : String(err)));
          } finally {
            if (timer) clearTimeout(timer);
          }
        },

        call: async function (opts) {
          const providerId = opts.providerId;
          const config = opts.config || {};
          const system = opts.system;
          const messages = opts.messages || [];
          const json = !!opts.json;
          const timeoutMs = opts.timeoutMs || (json ? 30000 : 18000);

          const meta = PROVIDERS_META[providerId];
          const apiKey = (config.apiKey || '').trim();
          if (!apiKey && !(meta && meta.noKeyRequired)) throw new Error(t('msgEnterApiKey'));
          const tier = opts.tier === 'slow' ? 'slow' : 'fast';
          const model = (tier === 'slow'
            ? (config.taskModel || meta.defaultTaskModel || config.model || meta.defaultModel)
            : (config.model || meta.defaultModel)).trim();
          const started = Date.now();
          const reqSeq = ++this._traceSeq;
          const brainLabel = tier === 'slow' ? '慢脑' : '快脑';
          const formatTraceMessages = function (msgs) {
            return (Array.isArray(msgs) ? msgs : []).map(function (m, idx) {
              const role = m && m.role ? m.role : 'user';
              const content = typeof (m && m.content) === 'string' ? m.content : JSON.stringify((m && m.content) || '');
              return '--- Message #' + (idx + 1) + ' [' + role + '] ---\n' + content;
            }).join('\n\n');
          };

          console.log(
            '\n[Ayn:LLM:OUT #' + reqSeq + '] [' + brainLabel + '] ' + providerId + '/' + model + ' | json=' + json + ' | timeout=' + timeoutMs + 'ms\n' +
            '=== SYSTEM PROMPT ===\n' + String(system || '') + '\n' +
            '=== MESSAGES (' + messages.length + ') ===\n' + formatTraceMessages(messages)
          );

          Logger.debug('llm', '发起模型请求', { providerId: providerId, model: model, turns: messages.length, json: json, timeoutMs: timeoutMs });

          let reply = '';
          if (providerId === 'gemini') {
            const base = (config.baseUrl || meta.defaultBaseUrl).replace(/\/+$/, '');
            const url = base + '/models/' + encodeURIComponent(model) + ':generateContent';
            const body = {
              systemInstruction: { parts: [{ text: system }] },
              contents: messages.map(function (m) {
                return {
                  role: m.role === 'assistant' ? 'model' : 'user',
                  parts: [{ text: m.content }]
                };
              }),
              generationConfig: Object.assign(
                json ? { responseMimeType: 'application/json', temperature: 0.2 } : { temperature: 0.75 },
                opts.maxTokens ? { maxOutputTokens: Number(opts.maxTokens) } : {}
              )
            };
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
              body: JSON.stringify(body)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Gemini ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            const parts = (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
            reply = parts.map(function (p) { return p.text || ''; }).join('').trim();
          } else if (providerId === 'anthropic') {
            const url = (config.baseUrl || meta.defaultBaseUrl).trim();
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': apiKey,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true'
              },
              body: JSON.stringify({
                model: model,
                max_tokens: opts.maxTokens || (json ? 1500 : 800),
                system: system,
                messages: messages.map(function (m) { return { role: m.role, content: m.content }; })
              })
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Anthropic ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = (data.content || []).map(function (c) { return c.text || ''; }).join('').trim();
          } else if (providerId === 'ollama') {
            const url = this.resolveOllamaUrl(config.baseUrl || meta.defaultBaseUrl, '/api/chat');
            const headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
            const payload = {
              model: model,
              stream: false,
              messages: [{ role: 'system', content: system }].concat(messages),
              options: { temperature: json ? 0.2 : 0.75 }
            };
            if (json) payload.format = 'json';
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: headers,
              body: JSON.stringify(payload)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error('Ollama ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = String((data && data.message && data.message.content) || data.response || '').trim();
          } else {
            const url = (config.baseUrl || meta.defaultBaseUrl).trim();
            const payload = {
              model: model,
              temperature: json ? 0.2 : 0.75,
              messages: [{ role: 'system', content: system }].concat(messages)
            };
            if (opts.maxTokens && Number(opts.maxTokens) > 0) payload.max_tokens = Number(opts.maxTokens);
            if (json && providerId !== 'deepseek') {
              payload.response_format = { type: 'json_object' };
            }
            const res = await this.fetchWithTimeout(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + apiKey
              },
              body: JSON.stringify(payload)
            }, timeoutMs, providerId);
            if (!res.ok) throw new Error(meta.shortName + ' ' + res.status + ': ' + (await res.text()).slice(0, 180));
            const data = await res.json();
            reply = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || '').trim();
          }

          const elapsedMs = Date.now() - started;
          console.log(
            '\n[Ayn:LLM:IN #' + reqSeq + '] [' + brainLabel + '] ' + providerId + '/' + model + ' | 耗时: ' + elapsedMs + 'ms | json=' + json + ' | 字符数: ' + reply.length + '\n' +
            reply
          );
          console.log('[Ayn:NET:LLM] 非流式请求完成 [' + brainLabel + '] | ' + providerId + '/' + model + ' | 耗时: ' + elapsedMs + 'ms | json: ' + json + ' | 字符数: ' + reply.length);
          Logger.info('llm', '模型响应完成', { providerId: providerId, model: model, elapsedMs: elapsedMs, chars: reply.length });
          return reply;
        },

        verify: async function (opts) {
          const meta = PROVIDERS_META[opts.providerId] || {};
          const cfg = opts.config || {};
          const fastModel = (cfg.model || meta.defaultModel || '').trim();
          const slowModel = (cfg.taskModel || meta.defaultTaskModel || fastModel).trim();
          const self = this;

          async function ping(tier) {
            const t0 = performance.now();
            try {
              await self.call({
                providerId: opts.providerId,
                config: cfg,
                tier: tier,
                system: 'Reply only with ok',
                messages: [{ role: 'user', content: 'ping' }],
                timeoutMs: 12000
              });
              return { ok: true, ms: Math.round(performance.now() - t0) };
            } catch (e) {
              return { ok: false, ms: Math.round(performance.now() - t0), error: e && e.message ? e.message : String(e) };
            }
          }

          if (!slowModel || slowModel === fastModel) {
            const r = await ping('fast');
            return r.ok ? { ok: true, fastMs: r.ms, slowMs: r.ms } : { ok: false, error: r.error };
          }

          const pair = await Promise.all([ping('fast'), ping('slow')]);
          const rFast = pair[0];
          const rSlow = pair[1];
          if (rFast.ok && rSlow.ok) {
            return { ok: true, fastMs: rFast.ms, slowMs: rSlow.ms };
          }
          const errs = [];
          if (!rFast.ok) errs.push(t('verifyFastModelErr', { model: fastModel, err: rFast.error }));
          if (!rSlow.ok) errs.push(t('verifySlowModelErr', { model: slowModel, err: rSlow.error }));
          return { ok: false, error: errs.join(' / '), fastMs: rFast.ok ? rFast.ms : 0, slowMs: rSlow.ok ? rSlow.ms : 0 };
        },

        chat: async function (opts) {
          const persona = getPersonaMeta(opts.personaId);
          const replyLang = t('llmReplyLang');
          const runningTask = (typeof TaskBrain !== 'undefined' && TaskBrain.state && TaskBrain.state.running) ? TaskBrain.state.running : null;
          const taskContextLine = runningTask
            ? ('Current background task running: title="' + runningTask.title + '", instruction="' + runningTask.query + '"' + (runningTask.notes && runningTask.notes.length ? (', notes="' + runningTask.notes.join('; ') + '"') : '') + '.')
            : 'Current background task: none.';
          const memItems = ((typeof AppState !== 'undefined' && AppState.memories) ? AppState.memories : []).slice(0, 6).map(function (m) {
            return String(m.title || '') + ': ' + (Array.isArray(m.points) ? m.points.slice(0, 3).join('; ') : '');
          }).join(' | ').slice(0, 1200);
          const memoryLine = memItems ? ('Earlier conversations you remember (use naturally and only if relevant, never recite them): ' + memItems) : '';
          const profileCtx = (typeof UserProfile !== 'undefined') ? UserProfile.getPromptContext() : '';
          const hasHeldTaskResult = (typeof PersonaManager !== 'undefined') && (!!PersonaManager.heldText || PersonaManager.holdUntil > Date.now());
          const heldResultLine = hasHeldTaskResult
            ? 'Pending held background task result: YES (if the user asks to hear it now, reply briefly and append [[RESUME_RESULT]]).'
            : 'Pending held background task result: none.';
          const isWorkMode = !!(typeof AppState !== 'undefined' && AppState.workMode);
          const workModeLine = isWorkMode
            ? 'WORK MODE ACTIVE: Be crisp, focused, structured, and concise. Minimize casual banter; lead with clear conclusions, key points, or concrete steps, and dispatch document/research/analysis work as background tasks when appropriate.'
            : '';
          const pdfReaderCtxLine = (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen() && WorkModePdfReader.currentDoc)
            ? (WorkModePdfReader.selectedText
                ? ('ACTIVE PDF READER SELECTION: The user is reading "' + WorkModePdfReader.currentDoc.fileName + '" and has currently highlighted this passage to understand/discuss: "' + WorkModePdfReader.selectedText.slice(0, 2500) + '". Focus on helping the user understand, summarize, or discuss this highlighted passage based on their question.')
                : ('ACTIVE PDF READER DOCUMENT: The user is reading "' + WorkModePdfReader.currentDoc.fileName + '". Excerpt: "' + String(WorkModePdfReader.currentDoc.text || '').slice(0, 2500) + '". Answer their question based on this document.'))
            : '';
          const nowDate = new Date();
          const localTimeLine = 'Current local device time: ' + nowDate.toLocaleString(getLangCode(), { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + '. Answer time/date/day-of-week questions directly from this when asked; do not bring it up unprompted.';
          const system = [
            'You are Ayn, a full-duplex voice companion living in the browser.',
            localTimeLine,
            persona.prompt,
            workModeLine,
            pdfReaderCtxLine,
            profileCtx,
            'Always respond naturally in ' + replyLang + ' (unless the user explicitly asks for another language).',
            'Your response will be read aloud via TTS: use natural spoken language, keep it concise (usually within 3 sentences), and never use Markdown, asterisks, bullet lists, emojis, or parenthetical stage directions.',
            'User input comes from browser speech recognition and may contain minor homophone typos; interpret naturally in context.',
            memoryLine,
            'Help the user grow and improve with warmth and zero fluff: skip empty praise, clichés, and preachy lectures, give the core point or practical next step right away, and ask at most ONE specific question only when needed for the next step.',
            'If your previous message ends with a note that you were interrupted, you did not finish it: do not repeat it all, pick it up only if the user\'s new message needs it.',
            taskContextLine,
            heldResultLine,
            'Background Task Dispatching (Delegated to Current LLM):',
            '- You only handle voice dispatch and conversation. Whenever the user asks you to execute or look up/draft/analyze/plan a task (including simple tasks), briefly confirm in spoken language that the task has been sent to the background (progress in top-right) and append an exact hidden token at the very end:',
            '  * For a NEW background task: [[TASK:{"action":"new","title":"short title","query":"full task instruction"}]]',
            '  * If a background task is currently running AND the user is adding a follow-up or supplement that belongs to that SAME running task (B belongs to A), append: [[TASK:{"action":"append","note":"the supplemental requirement","query":"supplemental instruction"}]]',
            '- For pure casual chat or simple back-and-forth banter that is not a task, do NOT output any [[TASK:...]] token.',
            '- Multi-turn Task Trigger Rule: If you previously asked a clarifying question for a task (e.g. asking for details/requirements) and the user just provided those details in the current turn, you MUST immediately dispatch the task by appending [[TASK:{"action":"new","title":"...","query":"<complete instruction combining previous turns + new details>"}]] at the very end. NEVER say "好的/正在处理/这就去画" without emitting the [[TASK:...]] token.',
            (function () {
              const curPid = (Store.getActiveProviderConfig() || {}).providerId || '';
              if (curPid === 'openai' || curPid === 'gemini') {
                return 'Image Generation: The current model provider (' + curPid + ') SUPPORTS image generation. Whenever the user asks to generate, draw, paint, or create an image—OR provides the image requirements after you asked for details—you MUST immediately acknowledge it briefly AND append [[TASK:{"action":"new","title":"生成图片","query":"Generate image: <detailed description combining full context>"}]] at the very end. Never promise to generate an image without outputting the [[TASK:...]] token.';
              }
              return 'Image Generation Restriction: The current model provider (' + curPid + ') DOES NOT support image generation. Only GPT (OpenAI) and Gemini support image generation. If the user asks to generate, draw, or create an image/picture, do NOT emit any [[TASK:...]] token; instead politely tell the user directly in your reply that image generation requires switching to GPT (OpenAI) or Gemini in Workspace -> Model & Keys.';
            })(),

            (function () {
              return (typeof ServiceRegistry !== 'undefined') ? ServiceRegistry.getPromptSpec() : '';
            })(),
            'Additional Semantic Action Tokens (append ONLY when clearly requested by the user):',
            (opts && opts.isSilentText
              ? '- When the user asks in text chat to add a URL/link to bookmarks (e.g. "帮我把这个链接加入书签 名称为 某某某，标签由模型自动整理"), acknowledge concisely and append [[BOOKMARK:{"url":"https://...","title":"bookmark title","tag":"auto-organized short tag","note":"brief note"}]]. Always organize a concise 1-level tag automatically unless user specifies one.'
              : '- Do NOT emit [[BOOKMARK:...]] in voice chat mode (adding bookmarks via chat is only supported in silent text input).'),
            '- If the user explicitly asks to change their nickname or how you should address them, acknowledge naturally and append [[NICKNAME:{"nickname":"new nickname"}]].',
            '- If the user asks to postpone/hold a background task result for later, acknowledge briefly and append [[HOLD_RESULT]].',
            '- If a held background task result exists and the user asks to hear it now, acknowledge briefly and append [[RESUME_RESULT]].',
            '- If the user clearly expresses intent to end or stop the entire conversation, give a brief warm farewell and append [[END_SESSION]].',
            'Never mention or explain any [[...]] tokens.'
          ].join('\n');

          const PROACTIVE_STALE_MS = 10 * 60 * 1000;
          const nowMs = Date.now();
          const rawSlice = (opts.history || []).slice(-80);
          // 过滤超时未接茬的末尾主动气泡，避免旧搭话污染新话题
          const filteredSlice = rawSlice.filter(function (turn, idx) {
            const hasUiBlock = !!(turn && turn.block && turn.block.spec && turn.block.spec.type);
            if (!turn || (!String(turn.text || '').trim() && !hasUiBlock)) return false;
            const isTrailingUnansweredProactive = !!(turn.proactive && turn.role !== 'user' && idx === rawSlice.length - 1);
            if (isTrailingUnansweredProactive && turn.at && (nowMs - turn.at) > PROACTIVE_STALE_MS) {
              return false;
            }
            return true;
          });

          // 消息角色归一化：开头落单的 assistant 移入 system 上下文，相邻同角色消息合并，
          // 保证所有厂商（尤其是 Claude / Gemini）始终收到 user 开头且严格交替的合法消息序列
          const leadingAssistantNotes = [];
          const normalized = [];
          let seenUser = false;
          for (let i = 0; i < filteredSlice.length; i++) {
            const turn = filteredSlice[i];
            const role = turn.role === 'user' ? 'user' : 'assistant';
            let text = turn.interrupted
              ? (String(turn.text || '') + ' [you were interrupted by the user here and did not finish]')
              : String(turn.text || '');
            if (role === 'assistant' && turn.block && turn.block.spec && turn.block.spec.type &&
                text.indexOf('```ayn-ui') === -1 && text.indexOf('```ayn-sandbox') === -1) {
              const bSpec = turn.block.spec;
              const bType = String(bSpec.type).toLowerCase();
              const bTitle = String(bSpec.title || bSpec.question || '').slice(0, 40);
              if (bType === 'sandbox') {
                text = (text ? text + '\n' : '') + '```ayn-sandbox\n<!-- ' + (bTitle || 'interactive widget') + ' -->\n```';
              } else {
                const stub = bTitle ? { type: bType, title: bTitle } : { type: bType };
                text = (text ? text + '\n' : '') + '```ayn-ui\n' + JSON.stringify(stub) + '\n```';
              }
            }
            if (!text.trim()) continue;
            if (!seenUser && role === 'assistant') {
              leadingAssistantNotes.push(text.trim());
              continue;
            }
            if (role === 'user') seenUser = true;
            if (normalized.length && normalized[normalized.length - 1].role === role) {
              normalized[normalized.length - 1].content += '\n\n' + text;
            } else {
              normalized.push({ role: role, content: text });
            }
          }

          let effectiveSystem = system;
          if (leadingAssistantNotes.length) {
            effectiveSystem += '\n\nRecent message(s) you displayed to the user right before they spoke (treat naturally as your own preceding words if they reply to them):\n- ' + leadingAssistantNotes.join('\n- ');
          }

          const currentUserContent = String(opts.userText || '');
          if (normalized.length && normalized[normalized.length - 1].role === 'user') {
            normalized[normalized.length - 1].content += '\n\n' + currentUserContent;
          } else {
            normalized.push({ role: 'user', content: currentUserContent });
          }

          if (opts.onDelta) {
            return await this.callStream({ providerId: opts.providerId, config: opts.config, system: effectiveSystem, messages: normalized, maxTokens: 700 }, opts.onDelta, opts.shouldStop);
          }
          return await this.call({
            providerId: opts.providerId,
            config: opts.config,
            system: effectiveSystem,
            messages: normalized,
            json: false
          });
        },

        // 流式请求：边生成边回调 onDelta(delta, full)；shouldStop() 返回 true 时中止
        callStream: async function (opts, onDelta, shouldStop) {
          const providerId = opts.providerId;
          const config = opts.config || {};
          const meta = PROVIDERS_META[providerId];
          const apiKey = (config.apiKey || '').trim();
          if (!apiKey && !(meta && meta.noKeyRequired)) throw new Error(t('msgEnterApiKey'));
          const model = (config.model || meta.defaultModel).trim();
          let url, headers, body;
          if (providerId === 'gemini') {
            const base = (config.baseUrl || meta.defaultBaseUrl).replace(/\/+$/, '');
            url = base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
            headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
            body = {
              systemInstruction: { parts: [{ text: opts.system }] },
              contents: opts.messages.map(function (m) { return { role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }; }),
              generationConfig: { temperature: 0.75 }
            };
          } else if (providerId === 'anthropic') {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' };
            body = { model: model, max_tokens: opts.maxTokens || 600, system: opts.system, stream: true,
              messages: opts.messages.map(function (m) { return { role: m.role, content: m.content }; }) };
          } else if (providerId === 'ollama') {
            url = this.resolveOllamaUrl(config.baseUrl || meta.defaultBaseUrl, '/api/chat');
            headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
            body = {
              model: model,
              stream: true,
              messages: [{ role: 'system', content: opts.system }].concat(opts.messages),
              options: { temperature: 0.75 }
            };
          } else {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey };
            body = { model: model, temperature: 0.75, stream: true, messages: [{ role: 'system', content: opts.system }].concat(opts.messages) };
          }
          const controller = new AbortController();
          let timedOut = false;
          let timer = setTimeout(function () { timedOut = true; controller.abort(); }, 20000);
          let full = '';
          const streamStart = performance.now();
          let headersMs = 0;
          let ttftMs = 0;
          try {
            const res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: controller.signal });
            headersMs = Math.round(performance.now() - streamStart);
            if (!res.ok) throw new Error(meta.shortName + ' ' + res.status + ': ' + (await res.text()).slice(0, 180));
            if (!res.body || !res.body.getReader) throw new Error('stream-unsupported');
            const reader = res.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buf = '';
            while (true) {
              clearTimeout(timer);
              timer = setTimeout(function () { timedOut = true; controller.abort(); }, 25000);
              const chunk = await reader.read();
              if (chunk.done) break;
              buf += decoder.decode(chunk.value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop();
              for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                let payload = '';
                if (providerId === 'ollama') {
                  payload = line.indexOf('data:') === 0 ? line.slice(5).trim() : line;
                } else {
                  if (line.indexOf('data:') !== 0) continue;
                  payload = line.slice(5).trim();
                }
                if (!payload || payload === '[DONE]') continue;
                let j = null;
                try { j = JSON.parse(payload); } catch (e) { continue; }
                let delta = '';
                if (providerId === 'gemini') {
                  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
                  delta = parts.map(function (p) { return p.text || ''; }).join('');
                } else if (providerId === 'anthropic') {
                  if (j.type === 'content_block_delta' && j.delta && j.delta.text) delta = j.delta.text;
                } else if (providerId === 'ollama') {
                  delta = (j.message && j.message.content) || j.response || '';
                } else {
                  delta = (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || '';
                }
                if (delta) {
                  if (!ttftMs) {
                    ttftMs = Math.round(performance.now() - streamStart);
                    console.log('[Ayn:NET:Stream] 首字到达(TTFT) | ' + providerId + '/' + model + ' | 建连响应: ' + headersMs + 'ms | 首字耗时: ' + ttftMs + 'ms');
                  }
                  full += delta;
                  onDelta(delta, full);
                }
              }
              if (shouldStop && shouldStop()) { controller.abort(); break; }
            }
            console.log('[Ayn:NET:Stream] 流式完成 | ' + providerId + '/' + model + ' | 总耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 首字: ' + ttftMs + 'ms | 字符数: ' + full.length);
          } catch (err) {
            if (shouldStop && shouldStop()) {
              console.log('[Ayn:NET:Stream] 流式中止 | ' + providerId + '/' + model + ' | 已耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 已收字符: ' + full.length);
              return full;
            }
            console.warn('[Ayn:NET:Stream] 流式异常 | ' + providerId + '/' + model + ' | 耗时: ' + Math.round(performance.now() - streamStart) + 'ms | 错误:', err && err.message ? err.message : String(err));
            if (timedOut || (err && err.name === 'AbortError')) {
              if (full) return full;
              throw new Error(this.formatNetworkError(providerId, true, 'timeout'));
            }
            if (err && /^(Gemini|Anthropic|\S+) \d{3}:/.test(err.message || '')) throw err;
            throw new Error(this.formatNetworkError(providerId, false, err && err.message ? err.message : String(err)));
          } finally {
            clearTimeout(timer);
          }
          return full;
        },

        _toolFallbackNotified: {},

        // 将历史对话与本轮输入归一化为严格交替且以 user 开头的消息序列（兼容 Claude / Gemini / OpenAI / Ollama）
        normalizeHistoryMessages: function (history, userText, providerId) {
          const PROACTIVE_STALE_MS = 10 * 60 * 1000;
          const nowMs = Date.now();
          const maxMsgs = (providerId === 'ollama') ? 40 : 120;
          const maxChars = (providerId === 'ollama') ? 32000 : 80000;
          const allHist = Array.isArray(history) ? history : [];
          const cappedHist = allHist.slice(-maxMsgs);
          const rawSlice = [];
          let accChars = 0;
          for (let hi = cappedHist.length - 1; hi >= 0; hi--) {
            const hItem = cappedHist[hi];
            const hLen = String((hItem && hItem.text) || '').length;
            if (rawSlice.length >= 6 && accChars + hLen > maxChars) break;
            rawSlice.unshift(hItem);
            accChars += hLen;
          }
          const filteredSlice = rawSlice.filter(function (turn, idx) {
            if (!turn || !String(turn.text || '').trim()) return false;
            const isTrailingUnansweredProactive = !!(turn.proactive && turn.role !== 'user' && idx === rawSlice.length - 1);
            if (isTrailingUnansweredProactive && turn.at && (nowMs - turn.at) > PROACTIVE_STALE_MS) {
              return false;
            }
            return true;
          });

          const leadingAssistantNotes = [];
          const normalized = [];
          let seenUser = false;
          for (let i = 0; i < filteredSlice.length; i++) {
            const turn = filteredSlice[i];
            const role = turn.role === 'user' ? 'user' : 'assistant';
            const text = turn.interrupted
              ? (String(turn.text || '') + ' [you were interrupted by the user here and did not finish]')
              : String(turn.text || '');
            if (!text.trim()) continue;
            if (!seenUser && role === 'assistant') {
              leadingAssistantNotes.push(text.trim());
              continue;
            }
            if (role === 'user') seenUser = true;
            if (normalized.length && normalized[normalized.length - 1].role === role) {
              normalized[normalized.length - 1].content += '\n\n' + text;
            } else {
              normalized.push({ role: role, content: text });
            }
          }

          const currentUserContent = String(userText || '');
          if (normalized.length && normalized[normalized.length - 1].role === 'user') {
            normalized[normalized.length - 1].content += '\n\n' + currentUserContent;
          } else {
            normalized.push({ role: 'user', content: currentUserContent });
          }

          return { messages: normalized, leadingAssistantNotes: leadingAssistantNotes };
        },

        // 构建原生 Tool Calling 对话上下文（静态规则在前保 Prompt Caching，动态时间/状态在后）
        buildChatContext: function (opts) {
          const persona = getPersonaMeta(opts.personaId);
          const replyLang = t('llmReplyLang');
          const isSilentText = !!(opts && opts.isSilentText);
          const runningTask = (typeof TaskBrain !== 'undefined' && TaskBrain.state && TaskBrain.state.running) ? TaskBrain.state.running : null;
          const taskContextLine = runningTask
            ? ('Current background task running: title="' + runningTask.title + '", instruction="' + runningTask.query + '"' + (runningTask.notes && runningTask.notes.length ? (', notes="' + runningTask.notes.join('; ') + '"') : '') + '.')
            : 'Current background task: none.';
          const memItems = ((typeof AppState !== 'undefined' && AppState.memories) ? AppState.memories : []).slice(0, 6).map(function (m) {
            return String(m.title || '') + ': ' + (Array.isArray(m.points) ? m.points.slice(0, 3).join('; ') : '');
          }).join(' | ').slice(0, 1200);
          const memoryLine = memItems ? ('Earlier conversations you remember (use naturally and only if relevant, never recite them): ' + memItems) : '';
          const profileCtx = (typeof UserProfile !== 'undefined') ? UserProfile.getPromptContext() : '';
          const hasHeldTaskResult = (typeof PersonaManager !== 'undefined') && (!!PersonaManager.heldText || PersonaManager.holdUntil > Date.now());
          const heldResultLine = hasHeldTaskResult
            ? 'Pending held background task result: YES (if the user asks to hear it now, call control_session with action="resume_result").'
            : 'Pending held background task result: none.';
          const isWorkMode = !!(typeof AppState !== 'undefined' && AppState.workMode);
          const workModeLine = isWorkMode
            ? 'WORK MODE ACTIVE: Be crisp, focused, structured, and concise. Minimize casual banter; lead with clear conclusions, key points, or concrete steps.'
            : '';
          const _recentQueryStr = String((opts && opts.userText) || '') + ' ' + (Array.isArray(opts && opts.history) ? opts.history.slice(-10).map(function (h) { return h && h.role === 'user' ? String(h.text || '') : ''; }).join(' ') : '');
          const _sessionDocsCtx = (typeof SessionDocStore !== 'undefined' && SessionDocStore.buildPromptContext) ? SessionDocStore.buildPromptContext(_recentQueryStr, opts && opts.providerId) : '';
          const _activeReaderCtx = (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.isOpen() && WorkModePdfReader.currentDoc)
            ? (WorkModePdfReader.selectedText
                ? ('ACTIVE READER SELECTION: The user is reading "' + WorkModePdfReader.currentDoc.fileName + '" and highlighted: "' + WorkModePdfReader.selectedText.slice(0, 2500) + '".')
                : ('ACTIVE READER DOCUMENT: The user is currently viewing "' + WorkModePdfReader.currentDoc.fileName + '".'))
            : '';
          const pdfReaderCtxLine = [_activeReaderCtx, _sessionDocsCtx].filter(Boolean).join('\n\n');
          const nowDate = new Date();
          const pad = function (n) { return String(n).padStart(2, '0'); };
          const localIso = nowDate.getFullYear() + '-' + pad(nowDate.getMonth() + 1) + '-' + pad(nowDate.getDate()) + 'T' + pad(nowDate.getHours()) + ':' + pad(nowDate.getMinutes()) + ':' + pad(nowDate.getSeconds());
          const localTimeLine = 'Current local device time: ' + localIso + ' (' + nowDate.toLocaleString(getLangCode(), { weekday: 'long' }) + '). Use this as the reference when computing relative reminder times (dueIso) or answering time/date questions.';

          const norm = this.normalizeHistoryMessages(opts.history, opts.userText, opts && opts.providerId);

          // 稳定前缀（高 Prompt Caching 命中率）
          const staticPart = [
            'You are Ayn, a local-first AI companion living in the browser.',
            persona.prompt,
            'Always respond naturally in ' + replyLang + ' (unless the user explicitly asks for another language).',
            isSilentText
              ? 'Text chat mode: keep replies crisp, direct, and easy to scan (clean Markdown is fine when helpful).'
              : 'Live voice mode (TTS): use natural spoken language, keep replies concise (usually within 3 sentences), and never use Markdown symbols, asterisks, bullet lists, emojis, or stage directions.',
            'Help the user grow and improve with warmth and zero fluff: skip empty praise, clichés, and preachy lectures; give the core point or practical next step right away.',
            'If your previous message ends with a note that you were interrupted, do not repeat it all; pick it up only if needed.',
            'Native Tool Protocol Rules:',
            '- You have native tools declaring Ayn\'s local private data stores (schedules/todos, memos, bookmarks) and live/background capabilities (web_search, query_realtime, dispatch_task, control_session).',
            '- Plan autonomously based on user intent and conversation context. You may call multiple tools in one turn when the user expresses compound requests (e.g. saving a schedule AND starting a background research task).',
            '- For pure casual chat or brief factual Q&A that need no local action, live lookup, or interactive UI block, answer directly without calling any tool.',
            '- When calling direct local tools (manage_schedule, manage_memo, save_bookmark), invoke the tool directly without fabricating local list contents or adding redundant filler text; Ayn renders the verified local result cleanly.',
            '- When calling dispatch_task, you may give a brief 1-sentence confirmation while invoking the tool. Never verbally promise to run a background task or generate an image without actually calling dispatch_task.',
            '- When resolving pronouns or follow-ups (e.g. "第一个完成了", "删掉第2条", "帮我查一下"), use conversation history to determine the exact target and populate self-contained parameters.',
            '- For quick factual web lookups, prefer web_search; for simple live weather/FX/crypto/stock quotes, prefer query_realtime; for deep competitor research, multi-source reports, or image generation, use dispatch_task.'
          ];
          // 动态后缀（时间、运行态、记忆、上下文）
          const dynamicPart = [
            workModeLine,
            profileCtx,
            memoryLine,
            pdfReaderCtxLine,
            taskContextLine,
            heldResultLine,
            localTimeLine,
            norm.leadingAssistantNotes.length
              ? ('Recent message(s) you displayed to the user right before they spoke (treat naturally as your own preceding words if they reply to them):\n- ' + norm.leadingAssistantNotes.join('\n- '))
              : ''
          ].filter(Boolean);

          if (typeof AyuniBlockTools !== 'undefined' && AyuniBlockTools.getSystemPromptAddendum) {
            const uiBlocksRule = AyuniBlockTools.getSystemPromptAddendum();
            if (uiBlocksRule) dynamicPart.push(uiBlocksRule);
          }

          return {
            system: staticPart.concat(dynamicPart).join('\n'),
            messages: norm.messages
          };
        },

        // 将统一内部消息列表转换为各厂商原生 Tool Calling 请求体
        _formatProviderToolRequest: function (providerId, model, system, messages, tools, maxTokens, toolChoice) {
          const hasTools = Array.isArray(tools) && tools.length > 0;

          if (providerId === 'gemini') {
            const contents = [];
            for (let i = 0; i < messages.length; i++) {
              const m = messages[i];
              if (m.role === 'assistant') {
                const parts = [];
                if (m.content) parts.push({ text: String(m.content) });
                if (Array.isArray(m.toolCalls)) {
                  m.toolCalls.forEach(function (tc) {
                    const p = { functionCall: { name: tc.name, args: tc.args || {} } };
                    if (tc.thoughtSignature) p.thoughtSignature = tc.thoughtSignature;
                    parts.push(p);
                  });
                }
                if (parts.length) contents.push({ role: 'model', parts: parts });
              } else if (m.role === 'tool_results') {
                const parts = (m.results || []).map(function (r) {
                  return {
                    functionResponse: {
                      name: r.name,
                      response: { content: String(r.content || '') }
                    }
                  };
                });
                if (parts.length) contents.push({ role: 'user', parts: parts });
              } else {
                contents.push({ role: 'user', parts: [{ text: String(m.content || '') }] });
              }
            }
            const body = {
              systemInstruction: { parts: [{ text: system }] },
              contents: contents,
              generationConfig: (maxTokens && Number(maxTokens) > 0) ? { temperature: 0.7, maxOutputTokens: Number(maxTokens) } : { temperature: 0.7 }
            };
            if (hasTools) {
              body.tools = [{
                functionDeclarations: tools.map(function (tl) {
                  return {
                    name: tl.name,
                    description: tl.description,
                    parameters: tl.parameters
                  };
                })
              }];
              body.toolConfig = { functionCallingConfig: { mode: toolChoice === 'none' ? 'NONE' : 'AUTO' } };
            }
            return body;
          }

          if (providerId === 'anthropic') {
            const anthMsgs = [];
            for (let i = 0; i < messages.length; i++) {
              const m = messages[i];
              if (m.role === 'assistant') {
                if (Array.isArray(m.toolCalls) && m.toolCalls.length) {
                  const blocks = [];
                  if (m.content) blocks.push({ type: 'text', text: String(m.content) });
                  m.toolCalls.forEach(function (tc) {
                    blocks.push({
                      type: 'tool_use',
                      id: tc.id,
                      name: tc.name,
                      input: tc.args || {}
                    });
                  });
                  anthMsgs.push({ role: 'assistant', content: blocks });
                } else {
                  anthMsgs.push({ role: 'assistant', content: String(m.content || '') });
                }
              } else if (m.role === 'tool_results') {
                const blocks = (m.results || []).map(function (r) {
                  return {
                    type: 'tool_result',
                    tool_use_id: r.id,
                    content: String(r.content || '')
                  };
                });
                anthMsgs.push({ role: 'user', content: blocks });
              } else {
                anthMsgs.push({ role: 'user', content: String(m.content || '') });
              }
            }
            const body = {
              model: model,
              max_tokens: maxTokens || 4096,
              system: system,
              stream: true,
              messages: anthMsgs
            };
            if (hasTools) {
              body.tools = tools.map(function (tl) {
                return {
                  name: tl.name,
                  description: tl.description,
                  input_schema: tl.parameters
                };
              });
            }
            return body;
          }

          if (providerId === 'ollama') {
            const olMsgs = [{ role: 'system', content: system }];
            for (let i = 0; i < messages.length; i++) {
              const m = messages[i];
              if (m.role === 'assistant') {
                const entry = { role: 'assistant', content: String(m.content || '') };
                if (Array.isArray(m.toolCalls) && m.toolCalls.length) {
                  entry.tool_calls = m.toolCalls.map(function (tc) {
                    return {
                      function: { name: tc.name, arguments: tc.args || {} }
                    };
                  });
                }
                olMsgs.push(entry);
              } else if (m.role === 'tool_results') {
                (m.results || []).forEach(function (r) {
                  olMsgs.push({ role: 'tool', content: String(r.content || '') });
                });
              } else {
                olMsgs.push({ role: 'user', content: String(m.content || '') });
              }
            }
            const body = {
              model: model,
              stream: true,
              messages: olMsgs,
              options: { temperature: 0.7 }
            };
            if (hasTools) {
              body.tools = tools.map(function (tl) {
                return {
                  type: 'function',
                  function: {
                    name: tl.name,
                    description: tl.description,
                    parameters: tl.parameters
                  }
                };
              });
            }
            return body;
          }

          // OpenAI / DeepSeek / Qwen compatible
          const oaMsgs = [{ role: 'system', content: system }];
          for (let i = 0; i < messages.length; i++) {
            const m = messages[i];
            if (m.role === 'assistant') {
              const entry = { role: 'assistant', content: m.content ? String(m.content) : null };
              if (Array.isArray(m.toolCalls) && m.toolCalls.length) {
                entry.tool_calls = m.toolCalls.map(function (tc) {
                  return {
                    id: tc.id,
                    type: 'function',
                    function: {
                      name: tc.name,
                      arguments: JSON.stringify(tc.args || {})
                    }
                  };
                });
              } else if (entry.content === null) {
                entry.content = '';
              }
              oaMsgs.push(entry);
            } else if (m.role === 'tool_results') {
              (m.results || []).forEach(function (r) {
                oaMsgs.push({
                  role: 'tool',
                  tool_call_id: r.id,
                  name: r.name,
                  content: String(r.content || '')
                });
              });
            } else {
              oaMsgs.push({ role: 'user', content: String(m.content || '') });
            }
          }
          const body = {
            model: model,
            temperature: 0.7,
            stream: true,
            messages: oaMsgs
          };
          if (maxTokens && Number(maxTokens) > 0) body.max_tokens = Number(maxTokens);
          if (hasTools) {
            body.tools = tools.map(function (tl) {
              return {
                type: 'function',
                function: {
                  name: tl.name,
                  description: tl.description,
                  parameters: tl.parameters
                }
              };
            });
            body.tool_choice = (toolChoice === 'none') ? 'none' : 'auto';
          }
          return body;
        },

        // 三厂商统一原生 Tool Calling 流式引擎（支持自动检测不支持 tools 的旧模型并无缝降级为纯文本对话）
        callStreamWithTools: async function (opts, onDelta, shouldStop) {
          const providerId = opts.providerId;
          const config = opts.config || {};
          const meta = PROVIDERS_META[providerId];
          const apiKey = (config.apiKey || '').trim();
          if (!apiKey && !(meta && meta.noKeyRequired)) throw new Error(t('msgEnterApiKey'));
          const tier = opts.tier === 'slow' ? 'slow' : 'fast';
          const model = (tier === 'slow'
            ? (config.taskModel || meta.defaultTaskModel || config.model || meta.defaultModel)
            : (config.model || meta.defaultModel)).trim();
          const tools = Array.isArray(opts.tools) ? opts.tools : [];
          const hasTools = tools.length > 0;

          let url, headers;
          if (providerId === 'gemini') {
            const base = (config.baseUrl || meta.defaultBaseUrl).replace(/\/+$/, '');
            url = base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
            headers = { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
          } else if (providerId === 'anthropic') {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = {
              'Content-Type': 'application/json',
              'x-api-key': apiKey,
              'anthropic-version': '2023-06-01',
              'anthropic-dangerous-direct-browser-access': 'true'
            };
          } else if (providerId === 'ollama') {
            url = this.resolveOllamaUrl(config.baseUrl || meta.defaultBaseUrl, '/api/chat');
            headers = { 'Content-Type': 'application/json' };
            if (apiKey) headers.Authorization = 'Bearer ' + apiKey;
          } else {
            url = (config.baseUrl || meta.defaultBaseUrl).trim();
            headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey };
          }

          const safeMsgs = (typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.resolveOrphanToolCalls)
            ? AyuniBlocksBridge.resolveOrphanToolCalls(opts.messages || [])
            : (opts.messages || []);
          const body = this._formatProviderToolRequest(providerId, model, opts.system, safeMsgs, tools, opts.maxTokens, opts.toolChoice);
          const reqSeq = ++this._traceSeq;
          console.log(
            '\n[Ayn:LLM:TOOL_OUT #' + reqSeq + '] ' + providerId + '/' + model + ' | tools=' + tools.length + ' | msgs=' + (opts.messages || []).length
          );

          const controller = new AbortController();
          let timedOut = false;
          const firstTimeoutMs = Math.max(30000, Number(opts.timeoutMs) || 30000);
          const chunkTimeoutMs = Math.max(25000, firstTimeoutMs);
          let timer = setTimeout(function () { timedOut = true; controller.abort(); }, firstTimeoutMs);
          let fullText = '';
          let reasoningChars = 0;
          let finishReason = '';
          const toolCalls = [];
          const oaSlots = {};      // index -> { id, name, argsStr }
          const anthSlots = {};    // index -> { id, name, argsStr }
          const streamStart = performance.now();
          let headersMs = 0;
          let ttftMs = 0;

          const safeParseArgs = function (raw) {
            if (raw && typeof raw === 'object') return raw;
            const s = String(raw || '').trim();
            if (!s) return {};
            try { return JSON.parse(s); } catch (_) {
              try { return JSON.parse(s.replace(/,\s*\}/g, '}')); } catch (__) { return {}; }
            }
          };

          try {
            const res = await fetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), signal: controller.signal });
            headersMs = Math.round(performance.now() - streamStart);
            if (!res.ok) {
              const errBody = (await res.text()).slice(0, 320);
              // 自动降级：若遇到不支持 tools / function calling 的模型或中转站（HTTP 400/404/422），不带 tools 重试一次纯聊天
              if (hasTools && !opts._noToolFallback && (res.status === 400 || res.status === 404 || res.status === 422) &&
                  /(tool|function|does not support|unsupported|unknown field|invalid.*tool)/i.test(errBody)) {
                clearTimeout(timer);
                console.warn('[Ayn:NET:ToolFallback] HTTP ' + res.status + ' on ' + providerId + '/' + model + ':', errBody);
                Logger.warn('llm', '当前模型不支持原生 Tool Calling 或工具 Schema 被拒绝，已自动降级为纯文本对话', { providerId: providerId, model: model, status: res.status, err: errBody.slice(0, 240) });
                const notifyKey = providerId + '/' + model;
                if (!this._toolFallbackNotified[notifyKey] && typeof UI !== 'undefined' && UI.toast) {
                  this._toolFallbackNotified[notifyKey] = true;
                  const isEn = (typeof getLangCode === 'function' && String(getLangCode()).toLowerCase().indexOf('en') === 0);
                  UI.toast(
                    isEn
                      ? ('Model ' + model + ' does not support native tools; running in plain chat mode.')
                      : ('当前模型 ' + model + ' 不支持原生工具调用，已自动降级为纯对话模式。'),
                    'warn'
                  );
                }
                const plainRes = await this.callStreamWithTools(
                  Object.assign({}, opts, { tools: [], _noToolFallback: true }),
                  onDelta,
                  shouldStop
                );
                plainRes.fallbackPlainChat = true;
                return plainRes;
              }
              throw new Error(meta.shortName + ' ' + res.status + ': ' + errBody.slice(0, 180));
            }
            if (!res.body || !res.body.getReader) throw new Error('stream-unsupported');
            const reader = res.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buf = '';

            while (true) {
              clearTimeout(timer);
              timer = setTimeout(function () { timedOut = true; controller.abort(); }, chunkTimeoutMs);
              const chunk = await reader.read();
              if (chunk.done) break;
              buf += decoder.decode(chunk.value, { stream: true });
              const lines = buf.split('\n');
              buf = lines.pop();
              for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue;
                let payload = '';
                if (providerId === 'ollama') {
                  payload = line.indexOf('data:') === 0 ? line.slice(5).trim() : line;
                } else {
                  if (line.indexOf('data:') !== 0) continue;
                  payload = line.slice(5).trim();
                }
                if (!payload || payload === '[DONE]') continue;
                let j = null;
                try { j = JSON.parse(payload); } catch (e) { continue; }

                let delta = '';
                if (providerId === 'gemini') {
                  const cand0 = j.candidates && j.candidates[0];
                  if (cand0 && cand0.finishReason) finishReason = String(cand0.finishReason);
                  const parts = (cand0 && cand0.content && cand0.content.parts) || [];
                  for (let pi = 0; pi < parts.length; pi++) {
                    const p = parts[pi];
                    if (p.text && p.thought) reasoningChars += p.text.length;
                    else if (p.text) delta += p.text;
                    if (p.functionCall && p.functionCall.name) {
                      toolCalls.push({
                        id: 'gcall_' + Date.now() + '_' + toolCalls.length,
                        name: String(p.functionCall.name),
                        args: safeParseArgs(p.functionCall.args),
                        thoughtSignature: p.thoughtSignature || undefined
                      });
                    }
                  }
                } else if (providerId === 'anthropic') {
                  if (j.type === 'content_block_start' && j.content_block && j.content_block.type === 'tool_use') {
                    anthSlots[j.index] = {
                      id: j.content_block.id || ('acall_' + Date.now() + '_' + j.index),
                      name: j.content_block.name || '',
                      argsStr: ''
                    };
                  } else if (j.type === 'content_block_delta' && j.delta) {
                    if (j.delta.type === 'text_delta' && j.delta.text) {
                      delta = j.delta.text;
                    } else if (j.delta.type === 'input_json_delta' && j.delta.partial_json && anthSlots[j.index]) {
                      anthSlots[j.index].argsStr += j.delta.partial_json;
                    }
                  } else if (j.type === 'content_block_stop' && anthSlots[j.index]) {
                    const sl = anthSlots[j.index];
                    if (sl.name) {
                      toolCalls.push({ id: sl.id, name: sl.name, args: safeParseArgs(sl.argsStr) });
                    }
                    delete anthSlots[j.index];
                  }
                } else if (providerId === 'ollama') {
                  delta = (j.message && j.message.content) || j.response || '';
                  const olCalls = (j.message && Array.isArray(j.message.tool_calls)) ? j.message.tool_calls : [];
                  for (let oi = 0; oi < olCalls.length; oi++) {
                    const fn = olCalls[oi] && olCalls[oi].function;
                    if (fn && fn.name) {
                      toolCalls.push({
                        id: 'ocall_' + Date.now() + '_' + toolCalls.length,
                        name: String(fn.name),
                        args: safeParseArgs(fn.arguments)
                      });
                    }
                  }
                } else {
                  const ch0 = (j.choices && j.choices[0]) || {};
                  if (ch0.finish_reason) finishReason = String(ch0.finish_reason);
                  const d = ch0.delta || {};
                  if (d.reasoning_content) reasoningChars += String(d.reasoning_content).length;
                  if (d.content) delta = d.content;
                  if (Array.isArray(d.tool_calls)) {
                    for (let ti = 0; ti < d.tool_calls.length; ti++) {
                      const tc = d.tool_calls[ti];
                      const slotIdx = (tc.index !== undefined && tc.index !== null) ? tc.index : ti;
                      if (!oaSlots[slotIdx]) {
                        oaSlots[slotIdx] = { id: tc.id || ('call_' + Date.now() + '_' + slotIdx), name: '', argsStr: '' };
                      }
                      if (tc.id) oaSlots[slotIdx].id = tc.id;
                      if (tc.function) {
                        if (tc.function.name) oaSlots[slotIdx].name += tc.function.name;
                        if (tc.function.arguments) oaSlots[slotIdx].argsStr += tc.function.arguments;
                      }
                    }
                  }
                }

                if (delta) {
                  if (!ttftMs) {
                    ttftMs = Math.round(performance.now() - streamStart);
                    console.log('[Ayn:NET:ToolStream] 首字到达(TTFT) | ' + providerId + '/' + model + ' | 建连: ' + headersMs + 'ms | 首字: ' + ttftMs + 'ms');
                  }
                  fullText += delta;
                  if (typeof onDelta === 'function') onDelta(delta, fullText);
                }
              }
              if (shouldStop && shouldStop()) { controller.abort(); break; }
            }

            // Finalize any buffered OpenAI/Anthropic tool call slots
            Object.keys(oaSlots).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (k) {
              const sl = oaSlots[k];
              if (sl && sl.name) {
                toolCalls.push({ id: sl.id, name: sl.name, args: safeParseArgs(sl.argsStr) });
              }
            });
            Object.keys(anthSlots).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (k) {
              const sl = anthSlots[k];
              if (sl && sl.name) {
                toolCalls.push({ id: sl.id, name: sl.name, args: safeParseArgs(sl.argsStr) });
              }
            });

            console.log(
              '[Ayn:NET:ToolStream] 完成 | ' + providerId + '/' + model +
              ' | 总耗时: ' + Math.round(performance.now() - streamStart) + 'ms' +
              ' | 正文: ' + fullText.length + '字 | 思考: ' + reasoningChars + '字 | finish: ' + (finishReason || '-') + ' | toolCalls: ' + toolCalls.length,
              toolCalls.length ? toolCalls.map(function (c) { return c.name; }) : ''
            );
          } catch (err) {
            if (shouldStop && shouldStop()) {
              return { text: fullText, toolCalls: toolCalls, assistantMessage: { role: 'assistant', content: fullText, toolCalls: toolCalls }, fallbackPlainChat: false };
            }
            if (timedOut || (err && err.name === 'AbortError')) {
              if (fullText || toolCalls.length) {
                return { text: fullText, toolCalls: toolCalls, assistantMessage: { role: 'assistant', content: fullText, toolCalls: toolCalls }, fallbackPlainChat: false };
              }
              throw new Error(this.formatNetworkError(providerId, true, 'timeout'));
            }
            if (err && /^(Gemini|Anthropic|\S+) \d{3}:/.test(err.message || '')) throw err;
            throw new Error(this.formatNetworkError(providerId, false, err && err.message ? err.message : String(err)));
          } finally {
            clearTimeout(timer);
          }

          return {
            text: fullText,
            reasoningChars: reasoningChars,
            finishReason: finishReason,
            toolCalls: toolCalls,
            assistantMessage: { role: 'assistant', content: fullText, toolCalls: toolCalls },
            fallbackPlainChat: false
          };
        },

        // 主对话统一入口：自动装配上下文与声明式工具词典
        chatWithTools: async function (opts) {
          const ctxBuilt = this.buildChatContext(opts);
          const tools = (typeof ToolProtocol !== 'undefined' && ToolProtocol.getActiveTools)
            ? ToolProtocol.getActiveTools({
                isSilentText: !!(opts && opts.isSilentText),
                userText: (opts && opts.userText) || ''
              })
            : [];
          const res = await this.callStreamWithTools(
            {
              providerId: opts.providerId,
              config: opts.config,
              system: ctxBuilt.system,
              messages: ctxBuilt.messages,
              tools: tools,
              maxTokens: (opts && opts.isSilentText) ? 4096 : 1500
            },
            opts.onDelta,
            opts.shouldStop
          );
          res.system = ctxBuilt.system;
          res.messages = ctxBuilt.messages;
          res.tools = tools;
          return res;
        },

        judgeChromeInterrupt: async function (opts) {
          const system =
            'Ayn is currently speaking aloud in a browser. The microphone captured some text, which may be speaker echo (including misheard/homophone fragments of what Ayn is saying), background noise, or a genuine user interruption. ' +
            'Decide whether the captured text clearly represents the user intentionally interrupting Ayn. ' +
            'If it looks like echo, fragments of Ayn\'s own speech, casual backchannels, or noise, return {"interrupt":false}. ' +
            'Only return {"interrupt":true} if the user is clearly trying to interrupt, stop Ayn, disagree, or start a new request. ' +
            'Output ONLY valid JSON: {"interrupt":true} or {"interrupt":false}.';

          try {
            const out = await this.call({
              providerId: opts.providerId,
              config: opts.config,
              system: system,
              json: true,
              timeoutMs: 6000,
              messages: [{ role: 'user', content: 'Ayn is speaking: ' + opts.speaking + '\nMicrophone captured: ' + opts.heard }]
            });
            return !!this.extractJson(out).interrupt;
          } catch (e) {
            Logger.warn('conv', 'Chrome 打断判定请求异常，默认忽略', { error: e && e.message ? e.message : String(e) });
            return false;
          }
        },

        evaluateBargeIn: async function (opts) {
          const mode = opts.bargeBias || opts.bargeIn || 'balanced';
          let biasRule;
          if (mode === 'immediate') {
            biasRule = 'Use [Direct Minimal Bias]: output ignore ONLY for speaker echo, ambient noise, or pure backchannels; for any substantive remark, question, correction, or new topic, output interrupt immediately.';
          } else if (mode === 'polite') {
            biasRule = 'Use [Structured Advisor Bias]: output ignore for speaker echo, ambient noise, or pure backchannels; prefer defer so Ayn finishes the current point before responding; output cancel/interrupt only if the user explicitly asks Ayn to stop, strongly disagrees, or gives an urgent new instruction.';
          } else if (mode === 'yield') {
            biasRule = 'Use [Soft Yield Bias]: output ignore for speaker echo, pure backchannels, or ambient noise; if the user expresses emotion, adds a new thought, or is in an ambiguous boundary, prefer interrupt (better to pause and listen than talk over them).';
          } else {
            biasRule = 'Use [Balanced Agile Bias]: output ignore for speaker echo, simple acknowledgments, laughter, or casual backchannels; output defer for minor non-urgent remarks; output interrupt when the user changes topic, disagrees, corrects, or asks a new question.';
          }

          const taskCtx =
            (opts.isAnnouncingTask ? 'Context: Ayn is currently announcing a background task result. ' : '') +
            (opts.hasHeldResult ? 'Context: There is a previously held background task result waiting to be read. ' : '') +
            (opts.isInterim ? 'Note: The user speech is still in progress (interim transcript). ' : '');

          const system =
            'Ayn is currently speaking aloud in a browser. The microphone captured some text, which may be speaker echo, noise, a casual backchannel, or a genuine user interjection. ' +
            taskCtx +
            'Classify the user intent into ONE decision and output ONLY valid JSON: {"decision":"ignore"|"defer"|"interrupt"|"cancel"|"hold"|"resume"}. ' +
            'Definitions: ' +
            '"ignore" = speaker echo, ambient noise, laughter, or pure backchannel/acknowledgment. ' +
            '"cancel" = user ONLY wants Ayn to stop talking / be quiet / never mind right now, with NO new question or request to answer. ' +
            '"hold" = user asks to hear the current background task result later (ONLY use if Ayn is announcing a task result). ' +
            '"resume" = user asks to hear a held background task result now (ONLY use if a held task result exists). ' +
            '"defer" = minor remark that can wait until Ayn finishes speaking. ' +
            '"interrupt" = user asks a new question, disagrees, corrects, changes topic, or gives a new instruction requiring an immediate response. ' +
            biasRule;

          const validDecisions = { ignore: 1, defer: 1, interrupt: 1, cancel: 1, hold: 1, resume: 1 };
          const bargeStart = performance.now();
          try {
            const out = await this.call({
              providerId: opts.providerId,
              config: opts.config,
              system: system,
              json: true,
              timeoutMs: 6000,
              messages: [{ role: 'user', content: 'Ayn is saying: ' + opts.speaking + '\nUser interjected: ' + opts.heard }]
            });
            const d = String((this.extractJson(out) || {}).decision || '').toLowerCase();
            const finalDec = validDecisions[d] ? d : (opts.isInterim ? 'ignore' : 'interrupt');
            console.log('[Ayn:NET:BargeIn] 语义判定完成' + (opts.isInterim ? '(Interim抢跑)' : '(Final)') + ' | 耗时: ' + Math.round(performance.now() - bargeStart) + 'ms | 模式: ' + mode + ' | 结果: ' + finalDec + ' | 听到:', opts.heard);
            return finalDec;
          } catch (e) {
            const fallbackDec = opts.isInterim ? 'ignore' : (mode === 'polite' ? 'defer' : 'interrupt');
            console.warn('[Ayn:NET:BargeIn] 语义判定异常 | 耗时: ' + Math.round(performance.now() - bargeStart) + 'ms | 回退: ' + fallbackDec + ' | 错误:', e && e.message ? e.message : String(e));
            return fallbackDec;
          }
        },

        cleanRawTopic: function (rawTopic) {
          return String(rawTopic || '')
            .replace(/^(主题|分类|标签|关于|话题)\s*[:：\-—/]\s*/i, '')
            .replace(/^[#\s·•\-—/【\[（(]+|[#\s·•\-—/】\]）)]+$/g, '')
            .trim();
        },

        normalizeTopic: function (rawTopic, existingTopics) {
          const clean = this.cleanRawTopic(rawTopic);
          if (!clean) return t('defaultTopic');
          const list = Array.isArray(existingTopics) ? existingTopics : [];
          for (let i = 0; i < list.length; i++) {
            const ex = this.cleanRawTopic(list[i]);
            if (!ex) continue;
            if (ex.toLowerCase() === clean.toLowerCase()) {
              return ex;
            }
          }
          // 优先匹配较短且语义重合/包含的已有主题，避免同义主题或过长主题分散
          let bestMatch = '';
          for (let i = 0; i < list.length; i++) {
            const ex = this.cleanRawTopic(list[i]);
            if (!ex || ex.length < 2 || clean.length < 2) continue;
            if (clean.toLowerCase().indexOf(ex.toLowerCase()) !== -1 || ex.toLowerCase().indexOf(clean.toLowerCase()) !== -1) {
              if (!bestMatch || ex.length <= bestMatch.length) {
                bestMatch = ex;
              }
            }
          }
          if (bestMatch) return bestMatch;
          return clean.slice(0, 8);
        },

        reconcileArchiveTopics: async function (opts) {
          const cards = Array.isArray(opts && opts.cards) ? opts.cards : [];
          const newTopic = this.cleanRawTopic(opts && opts.newTopic) || t('defaultTopic');
          if (!cards.length) {
            return { newTopic: this.normalizeTopic(newTopic, []), updatedCards: cards, mergedCount: 0 };
          }

          // 先做一层本地基础清洗与去噪统计
          const counts = new Map();
          cards.forEach(function (c) {
            const tp = LLM.cleanRawTopic(c && c.topic);
            if (tp) counts.set(tp, (counts.get(tp) || 0) + 1);
          });
          if (newTopic) {
            counts.set(newTopic, (counts.get(newTopic) || 0) + 1);
          }

          const allTopics = Array.from(counts.keys());
          // 仅当主题较多或存在过长/带符号碎片主题时，才顺手请慢脑做一次主题归并
          const hasFragment = allTopics.some(function (tp) {
            return tp.length > 7 || /[^\w一-龥\s·&/+-]/.test(tp);
          });
          if (allTopics.length <= 6 && !hasFragment) {
            const normNew = this.normalizeTopic(newTopic, allTopics);
            let localMerged = 0;
            const localCards = cards.map(function (c) {
              const cleaned = LLM.normalizeTopic(c.topic, allTopics);
              if (cleaned !== String(c.topic || '').trim()) {
                localMerged++;
                return Object.assign({}, c, { topic: cleaned });
              }
              return c;
            });
            return { newTopic: normNew, updatedCards: localCards, mergedCount: localMerged };
          }

          const replyLang = t('llmReplyLang');
          const topicListWithCounts = Array.from(counts.entries()).map(function (pair) {
            return { topic: pair[0], count: pair[1] };
          });
          const sampleCards = cards.slice(0, 60).map(function (c) {
            return {
              id: String(c.id || ''),
              topic: LLM.cleanRawTopic(c.topic) || t('defaultTopic'),
              title: String(c.title || '').slice(0, 28)
            };
          });

          const system = [
            'During session archiving, consolidate fragmented or synonymous memory topics in ' + replyLang + ' so browsing stays clean.',
            'Keep topics concise (2-6 chars/words, ideally around 5-8 clean themes total).',
            'Only output topic mappings; NEVER alter card titles, points, todos, or transcripts.',
            'Output ONLY valid JSON: {"newTopic":"theme for current session","topicMap":{"oldTopic":"canonicalTheme"},"cardMap":{"cardId":"canonicalTheme"}}.'
          ].join(' ');

          const raw = await this.call({
            providerId: opts.providerId,
            config: opts.config,
            tier: 'slow',
            system: system,
            json: true,
            messages: [{
              role: 'user',
              content: JSON.stringify({
                currentSessionTopic: newTopic,
                topics: topicListWithCounts,
                cards: sampleCards
              })
            }],
            timeoutMs: 24000
          });

          const parsed = this.extractJson(raw) || {};
          const rawTopicMap = (parsed.topicMap && typeof parsed.topicMap === 'object') ? parsed.topicMap : {};
          const rawCardMap = (parsed.cardMap && typeof parsed.cardMap === 'object') ? parsed.cardMap : {};
          const canonicalPool = [];

          Object.keys(rawTopicMap).forEach(function (k) {
            const target = LLM.cleanRawTopic(rawTopicMap[k]);
            if (target && canonicalPool.indexOf(target) === -1) canonicalPool.push(target);
          });
          Object.keys(rawCardMap).forEach(function (idKey) {
            const target = LLM.cleanRawTopic(rawCardMap[idKey]);
            if (target && canonicalPool.indexOf(target) === -1) canonicalPool.push(target);
          });
          allTopics.forEach(function (tp) {
            if (tp.length <= 7 && canonicalPool.indexOf(tp) === -1) canonicalPool.push(tp);
          });

          const finalNewTopic = this.normalizeTopic(parsed.newTopic || newTopic, canonicalPool);
          if (canonicalPool.indexOf(finalNewTopic) === -1) canonicalPool.push(finalNewTopic);

          let mergedCount = 0;
          const updatedCards = cards.map(function (c) {
            const cid = String(c.id || '');
            const curTp = LLM.cleanRawTopic(c.topic) || t('defaultTopic');
            let mapped = '';
            if (Object.prototype.hasOwnProperty.call(rawCardMap, cid)) {
              mapped = LLM.cleanRawTopic(rawCardMap[cid]);
            } else if (Object.prototype.hasOwnProperty.call(rawTopicMap, curTp)) {
              mapped = LLM.cleanRawTopic(rawTopicMap[curTp]);
            } else {
              // 大小写不敏感匹配 topicMap
              const hitKey = Object.keys(rawTopicMap).find(function (k) {
                return LLM.cleanRawTopic(k).toLowerCase() === curTp.toLowerCase();
              });
              if (hitKey) mapped = LLM.cleanRawTopic(rawTopicMap[hitKey]);
            }
            const nextTp = LLM.normalizeTopic(mapped || curTp, canonicalPool);
            if (nextTp !== String(c.topic || '').trim()) {
              mergedCount++;
              return Object.assign({}, c, { topic: nextTp });
            }
            return c;
          });

          return { newTopic: finalNewTopic, updatedCards: updatedCards, mergedCount: mergedCount };
        },

        summarize: async function (opts) {
          const replyLang = t('llmReplyLang');
          const transcript = (opts.turns || []).map(function (turn) {
            return (turn.role === 'user' ? t('roleMe') : 'Ayn') + ': ' + turn.text;
          }).join('\n');
          const existingTopics = Array.isArray(opts.existingTopics)
            ? opts.existingTopics.map(function (x) { return String(x || '').trim(); }).filter(Boolean).slice(0, 20)
            : [];
          const existingHint = existingTopics.length
            ? ('Existing topics in Memory Vault: [' + existingTopics.join(', ') + ']. Strongly prefer reusing an existing topic when the conversation fits or overlaps it; only create a new concise topic (2-5 chars/words) if it clearly belongs to a distinct subject not covered above.')
            : 'Keep "topic" broad, clean, and concise (2-5 chars/words, like a folder/theme rather than a narrow sub-detail) so similar sessions group together.';

          const system =
            'Summarize the following conversation with Ayn into a structured memory card in ' + replyLang + '. ' +
            existingHint + ' ' +
            'Output ONLY valid JSON: {"title":"concise title","topic":"short theme name","points":["2 to 5 key takeaways"],"todos":["action items, or empty array if none"]}. Do not output any extra text.';

          const out = await this.call({
            providerId: opts.providerId,
            config: opts.config,
            tier: 'slow',
            system: system,
            json: true,
            messages: [{ role: 'user', content: transcript }]
          });
          const j = this.extractJson(out);
          return {
            title: String(j.title || t('defaultMemoryTitle')).slice(0, 36),
            topic: this.normalizeTopic(j.topic, existingTopics),
            points: Array.isArray(j.points) && j.points.length ? j.points.map(String).slice(0, 6) : [t('defaultSummaryPoint')],
            todos: Array.isArray(j.todos) ? j.todos.map(String).filter(Boolean) : []
          };
        },

        fallbackSummarize: function (turns) {
          const firstUser = turns.find(function (turn) { return turn.role === 'user'; });
          const title = firstUser ? firstUser.text.slice(0, 24) : t('defaultVoiceTitle');
          const points = turns
            .filter(function (turn) { return turn.role === 'user'; })
            .slice(0, 4)
            .map(function (turn) { return turn.text.slice(0, 80); });
          const todoRe = t('llmTodoRegex');
          const todos = turns
            .filter(function (turn) { return turn.role === 'user' && todoRe instanceof RegExp && todoRe.test(turn.text); })
            .slice(0, 3)
            .map(function (turn) { return turn.text.slice(0, 60); });
          return {
            title: title,
            topic: t('defaultDailyTopic'),
            points: points.length ? points : [t('defaultSummaryPoint')],
            todos: todos
          };
        }
      };
