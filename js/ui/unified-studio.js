'use strict';

/* ============================================================================
 * UnifiedStudio (v6) — Zero-Bottom-Bar Reading & Plain-Text Writing Studio
 * - Always fullscreen (Exit button + centered Task Dynamic Island)
 * - No bottom input bar, no Preview toggle, no `/` Markdown slash commands
 * - Unified Cmd/Ctrl+/ Spotlight dialog purely for conversation -> bubble reply
 *   (never auto-inserts into the document; includes one-click Copy on bubble)
 * - Writing selection micro-pill: [Ask] + [Format] (both output to bubble)
 * - Reading selection micro-pill: [Explain] + [Quote] (adds to Cmd+/ basket)
 * - Selection micro-pill is anchored inside `#usMainScroll` (`position: absolute`)
 *   so it stays pinned to the selected text and never drifts with the viewport
 * ============================================================================ */
(function initUnifiedStudio(globalScope) {
  function tr(key, fallback, vars) {
    try {
      if (typeof t === 'function') {
        const res = t(key, vars);
        if (res && res !== key) return res;
      }
    } catch (_) {}
    let out = String(fallback || key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  function loadDrafts() {
    if (typeof WriterDraftStore !== 'undefined' && typeof WriterDraftStore.getAll === 'function') {
      return WriterDraftStore.getAll();
    }
    return [];
  }

  function saveDrafts(list) {
    if (typeof WriterDraftStore !== 'undefined' && typeof WriterDraftStore.saveAll === 'function') {
      WriterDraftStore.saveAll(list || []);
    }
  }

  function serializeInline(node) {
    if (!node) return '';
    if (node.nodeType === 3) return String(node.nodeValue || '');
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    const inner = Array.from(node.childNodes).map(serializeInline).join('');
    if (tag === 'strong' || tag === 'b') return inner ? ('**' + inner + '**') : '';
    if (tag === 'em' || tag === 'i') return inner ? ('*' + inner + '*') : '';
    if (tag === 'code') return inner ? ('`' + inner + '`') : '';
    if (tag === 'a') {
      const href = node.getAttribute('href') || '';
      return href ? ('[' + inner + '](' + href + ')') : inner;
    }
    if (tag === 'br') return '\n';
    return inner;
  }

  function htmlToMarkdown(rootEl) {
    if (!rootEl) return '';
    const blocks = [];
    Array.from(rootEl.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        const t = String(node.nodeValue || '').trim();
        if (t) blocks.push(t);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      if (/^h[1-6]$/.test(tag)) {
        const lvl = Number(tag[1]);
        const txt = serializeInline(node).trim();
        if (txt) blocks.push('#'.repeat(lvl) + ' ' + txt);
      } else if (tag === 'ul') {
        const items = Array.from(node.querySelectorAll(':scope > li')).map(function (li) {
          return '- ' + serializeInline(li).trim();
        }).filter(Boolean);
        if (items.length) blocks.push(items.join('\n'));
      } else if (tag === 'ol') {
        const items = Array.from(node.querySelectorAll(':scope > li')).map(function (li, i) {
          return (i + 1) + '. ' + serializeInline(li).trim();
        }).filter(Boolean);
        if (items.length) blocks.push(items.join('\n'));
      } else if (tag === 'blockquote') {
        const txt = serializeInline(node).trim();
        if (txt) blocks.push(txt.split('\n').map(function (l) { return '> ' + l; }).join('\n'));
      } else if (tag === 'pre') {
        const code = node.textContent || '';
        blocks.push('```\n' + code.replace(/\n$/, '') + '\n```');
      } else if (tag === 'hr') {
        blocks.push('---');
      } else if (tag === 'table') {
        const rows = Array.from(node.querySelectorAll('tr')).map(function (tr) {
          return Array.from(tr.children).map(function (cell) {
            return serializeInline(cell).replace(/\|/g, '\\|').trim();
          });
        }).filter(function (r) { return r.length > 0; });
        if (rows.length) {
          const head = '| ' + rows[0].join(' | ') + ' |';
          const sep = '| ' + rows[0].map(function () { return '---'; }).join(' | ') + ' |';
          const body = rows.slice(1).map(function (r) { return '| ' + r.join(' | ') + ' |'; });
          blocks.push([head, sep].concat(body).join('\n'));
        }
      } else if (tag === 'figure' || tag === 'img') {
        const img = tag === 'img' ? node : node.querySelector('img');
        if (img && img.getAttribute('src')) {
          const alt = String(img.getAttribute('alt') || 'image').replace(/[\[\]]/g, '');
          blocks.push('![' + alt + '](' + img.getAttribute('src') + ')');
        }
      } else {
        const nestedImgs = node.querySelectorAll ? Array.from(node.querySelectorAll('img')) : [];
        const txt = serializeInline(node).trim();
        if (txt) blocks.push(txt);
        nestedImgs.forEach(function (img) {
          if (img && img.getAttribute('src')) {
            const alt = String(img.getAttribute('alt') || 'image').replace(/[\[\]]/g, '');
            blocks.push('![' + alt + '](' + img.getAttribute('src') + ')');
          }
        });
      }
    });
    return blocks.join('\n\n').trim();
  }

  function looksLikeStructuredMarkdown(text) {
    const s = String(text || '').trim();
    if (!s) return false;
    return /(^|\n)\s*(?:#{1,6}\s|[-*+]\s|\d+\.\s|>\s|\|.+\||```)/.test(s) || /\*\*[^*\n]+\*\*/.test(s);
  }

  const UnifiedStudio = {
    mounted: false,
    docs: [],
    drafts: loadDrafts(),
    activeItemId: '',
    activeItemType: 'read', // 'read' | 'write'
    sidebarCollapsed: false,
    archiveCollapsed: true,
    quotedContexts: [],
    selectedPassage: '',
    selectionRect: null,
    floatingReply: '',
    floatingTitle: '',
    cmdBarOpen: false,
    scalePercent: 100,
    renderToken: 0,
    briefingStatus: 'idle',
    briefingDocId: '',

    getActiveReadDoc: function () {
      const id = this.activeItemId;
      return this.docs.find(function (d) { return d.id === id; }) || null;
    },

    getActiveWriteDoc: function () {
      const id = this.activeItemId;
      return this.drafts.find(function (d) { return d.id === id; }) || null;
    },

    saveScrollState: function () {
      const scroller = document.getElementById('usMainScroll');
      if (!scroller) return;
      if (this.activeItemType === 'read') {
        const d = this.getActiveReadDoc();
        if (d) d.scrollTop = scroller.scrollTop;
      } else {
        const w = this.getActiveWriteDoc();
        if (w) w.scrollTop = scroller.scrollTop;
      }
    },

    restoreScrollState: function () {
      const scroller = document.getElementById('usMainScroll');
      if (!scroller) return;
      let top = 0;
      if (this.activeItemType === 'read') {
        const d = this.getActiveReadDoc();
        if (d && typeof d.scrollTop === 'number') top = d.scrollTop;
      } else {
        const w = this.getActiveWriteDoc();
        if (w && typeof w.scrollTop === 'number') top = w.scrollTop;
      }
      requestAnimationFrame(function () { scroller.scrollTop = top; });
    },

    importTaskAsDoc: function (task, openNow) {
      if (!task) return null;
      this.mount();
      const docId = 'taskdoc_' + String(task.id || Date.now());
      const title = String(task.title || 'Task Output').trim();
      const bodyMd = String(task.result || task.spokenSummary || '').trim() || 'No content.';
      const srcs = Array.isArray(task.sources) ? task.sources : [];
      const srcMd = srcs.length
        ? ('\n\n---\n### Sources\n' + srcs.map(function (s, i) {
            const u = typeof s === 'string' ? s : (s && s.url ? s.url : '');
            const lbl = (typeof s === 'object' && s.title) ? s.title : u;
            return (i + 1) + '. [' + lbl + '](' + u + ')';
          }).join('\n'))
        : '';
      const fullMd = '# ' + title + '\n\n' + bodyMd + srcMd;
      const html = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(fullMd) : fullMd;

      const existingIdx = this.docs.findIndex(function (d) { return d.id === docId; });
      const docObj = {
        id: docId,
        type: 'read',
        name: title,
        file: null,
        isPdf: false,
        text: fullMd,
        html: html,
        kind: 'md',
        scrollTop: 0
      };
      if (existingIdx >= 0) this.docs[existingIdx] = docObj;
      else this.docs.unshift(docObj);

      if (openNow) {
        this.saveScrollState();
        this.activeItemType = 'read';
        this.activeItemId = docId;
        const overlay = document.getElementById('rwStudioOverlay');
        if (overlay) overlay.classList.remove('hidden');
        this.syncTaskIsland();
        this.render();
      } else if (this.isOpen()) {
        this.renderSidebarDom();
      }
      return docObj;
    },

    mount: function () {
      if (this.mounted) return;
      this.mounted = true;
      const self = this;

      const wrap = document.createElement('div');
      wrap.id = 'rwStudioOverlay';
      wrap.className = 'rw-studio-overlay is-fullscreen hidden';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-label', 'Unified Reading & Writing Studio');

      wrap.innerHTML =
        '<div class="rw-studio-dialog us-fullscreen-dialog">' +
          '<header class="rw-studio-header us-header">' +
            '<div class="us-header-left">' +
              '<button type="button" id="usToggleSidebarBtn" class="icon-action-btn" title="' + tr('usToggleSidebar', 'Toggle Sidebar') + '" aria-label="' + tr('usToggleSidebar', 'Toggle Sidebar') + '">' +
                '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>' +
              '</button>' +
              '<span id="usActiveDocLabel" class="us-active-doc-label">' + tr('usStudioTitle', 'Reading & Writing') + '</span>' +
              '<span id="rwStudioWordCount" class="us-word-count"></span>' +
            '</div>' +
            '<div class="us-header-center">' +
              '<button type="button" id="usTaskIslandBtn" class="ayn-task-island us-task-island" title="' + tr('usActivityMonitor', 'Activity Monitor') + '">' +
                '<span id="usIslandDot" class="island-dot"></span>' +
                '<span id="usIslandText" class="island-text">' + tr('usActivity', 'Activity') + '</span>' +
                '<span id="usIslandBadge" class="island-badge hidden">0</span>' +
              '</button>' +
            '</div>' +
            '<div id="rwStudioHeaderRight" class="us-header-right">' +
              '<div id="usContextualActions" class="us-contextual-actions"></div>' +
              '<button type="button" id="usCmdTriggerBtn" class="btn-ghost us-cmd-trigger-btn" title="' + tr('usAskAynShortcut', 'Ask Ayn (Cmd+/ or Ctrl+/)') + '">' +
                '<span>⌘/</span>' +
                '<span id="usCmdQuoteBadge" class="us-cmd-quote-badge hidden">0</span>' +
              '</button>' +
              '<button type="button" id="rwStudioCloseBtn" class="btn-ghost us-exit-btn">' + tr('usExit', 'Exit') + '</button>' +
            '</div>' +
          '</header>' +
          '<div id="rwStudioBody" class="rw-studio-body us-body">' +
            '<div id="usLayoutRoot" class="rw-read-layout us-layout">' +
              '<aside id="usSidebarEl" class="rw-read-sidebar us-sidebar"></aside>' +
              '<section class="rw-read-main">' +
                '<div id="usMainPaneHost" class="us-main-pane-host"></div>' +
              '</section>' +
            '</div>' +
          '</div>' +
          '<input id="rwStudioDocInput" type="file" accept=".pdf,.txt,.md,.markdown,.docx,.xlsx,.xls,.csv" multiple class="hidden" />' +
          '<input id="usWriteImageInput" type="file" accept="image/*" multiple class="hidden" />' +
        '</div>';

      document.body.appendChild(wrap);

      document.getElementById('usToggleSidebarBtn').addEventListener('click', function () {
        self.sidebarCollapsed = !self.sidebarCollapsed;
        const layout = document.getElementById('usLayoutRoot');
        if (layout) layout.classList.toggle('is-sidebar-collapsed', self.sidebarCollapsed);
      });

      document.getElementById('usTaskIslandBtn').addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (typeof TaskBrain !== 'undefined' && TaskBrain.togglePopover) TaskBrain.togglePopover(this);
        else if (typeof TaskBrain !== 'undefined' && TaskBrain.openDrawer) TaskBrain.openDrawer();
      });

      document.getElementById('usCmdTriggerBtn').addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (self.cmdBarOpen) self.closeCommandBar();
        else self.openCommandBar();
      });

      document.getElementById('rwStudioCloseBtn').addEventListener('click', function () {
        self.close();
      });

      document.getElementById('rwStudioDocInput').addEventListener('change', function (e) {
        self.handleDocFiles(e.target.files);
        e.target.value = '';
      });

      document.getElementById('usWriteImageInput').addEventListener('change', function (e) {
        self.handleWriteImageFiles(e.target.files);
        e.target.value = '';
      });

      window.addEventListener('keydown', function (e) {
        if (!self.isOpen()) return;
        if ((e.metaKey || e.ctrlKey) && e.key === '/') {
          e.preventDefault();
          if (self.cmdBarOpen) self.closeCommandBar();
          else self.openCommandBar();
          return;
        }
        if (e.key === 'Escape') {
          if (self.cmdBarOpen) { self.closeCommandBar(); return; }
          const taskPop = document.getElementById('taskDrawerBackdrop');
          if (taskPop && !taskPop.classList.contains('hidden')) { taskPop.classList.add('hidden'); return; }
        }
      });
    },

    isOpen: function () {
      const el = document.getElementById('rwStudioOverlay');
      return !!(el && !el.classList.contains('hidden'));
    },

    open: function (modeHint) {
      this.mount();
      this.drafts = loadDrafts();
      if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.currentDoc) {
        const cd = WorkModePdfReader.currentDoc;
        if (!this.docs.some(function (d) { return d.id === cd.id; })) {
          const isPdf = !!(cd.file && (/\.pdf$/i.test(cd.file.name || '') || cd.file.type === 'application/pdf'));
          this.docs.unshift({
            id: cd.id,
            type: 'read',
            name: cd.fileName || 'Imported Document',
            file: isPdf ? cd.file : null,
            isPdf: isPdf,
            text: cd.text || '',
            html: (cd.info && (cd.info.mdHtml || cd.info.html)) || '',
            kind: isPdf ? 'pdf' : ((cd.info && cd.info.isMd) ? 'md' : ((cd.info && (cd.info.isDocx || cd.info.isSheet)) ? 'html' : 'text')),
            scrollTop: 0
          });
        }
      }

      if (!this.activeItemId) {
        if (modeHint === 'write' && this.drafts.length) {
          this.activeItemType = 'write';
          this.activeItemId = this.drafts[0].id;
        } else if (this.docs.length) {
          this.activeItemType = 'read';
          this.activeItemId = this.docs[0].id;
        } else if (this.drafts.length) {
          this.activeItemType = 'write';
          this.activeItemId = this.drafts[0].id;
        } else {
          this.activeItemType = 'read';
          this.activeItemId = '';
        }
      }

      const el = document.getElementById('rwStudioOverlay');
      if (el) el.classList.remove('hidden');
      this.syncTaskIsland();
      this.render();
    },

    close: function () {
      this.saveScrollState();
      this.closeCommandBar();
      this.clearPersistentSelectionHighlight();
      const el = document.getElementById('rwStudioOverlay');
      if (el) el.classList.add('hidden');
      this.selectedPassage = '';
      this.selectionRect = null;
      this.floatingReply = '';
    },

    toggle: function () {
      if (this.isOpen()) this.close();
      else this.open('read');
    },

    refreshLanguage: function () {
      if (!this.mounted) return;
      const togBtn = document.getElementById('usToggleSidebarBtn');
      if (togBtn) {
        const lbl = tr('usToggleSidebar', 'Toggle Sidebar');
        togBtn.title = lbl;
        togBtn.setAttribute('aria-label', lbl);
      }
      const islBtn = document.getElementById('usTaskIslandBtn');
      if (islBtn) islBtn.title = tr('usActivityMonitor', 'Activity Monitor');
      const cmdBtn = document.getElementById('usCmdTriggerBtn');
      if (cmdBtn) cmdBtn.title = tr('usAskAynShortcut', 'Ask Ayn (Cmd+/ or Ctrl+/)');
      const exitBtn = document.getElementById('rwStudioCloseBtn');
      if (exitBtn) exitBtn.textContent = tr('usExit', 'Exit');
      this.syncTaskIsland();
      if (this.isOpen()) {
        this.render();
      }
    },

    syncQuoteBadge: function () {
      const badge = document.getElementById('usCmdQuoteBadge');
      if (!badge) return;
      const n = this.quotedContexts.length;
      if (n > 0) {
        badge.textContent = String(n);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    },

    syncTaskIsland: function () {
      const btn = document.getElementById('usTaskIslandBtn');
      const textEl = document.getElementById('usIslandText');
      const badgeEl = document.getElementById('usIslandBadge');
      if (!btn || !textEl || !badgeEl || typeof TaskBrain === 'undefined') return;
      const st = TaskBrain.state || {};
      const runningCount = Array.isArray(st.runningList) ? st.runningList.length : (st.running ? 1 : 0);
      const queuedCount = Array.isArray(st.queue) ? st.queue.length : 0;
      const unread = st.unreadCount || 0;

      btn.classList.toggle('is-running', runningCount > 0);
      btn.classList.toggle('has-unread', runningCount === 0 && unread > 0);

      if (runningCount > 0) {
        const first = (st.runningList && st.runningList[0]) || st.running;
        const label = first && first.title ? first.title.slice(0, 16) : tr('usRunning', 'Running');
        textEl.textContent = runningCount > 1
          ? tr('usTasksActive', '{n} Tasks Active', { n: runningCount })
          : (label + (queuedCount > 0 ? (' (+' + queuedCount + ')') : '…'));
      } else if (unread > 0) {
        textEl.textContent = tr('usTasksCompleted', '{n} Completed', { n: unread });
      } else {
        textEl.textContent = tr('usActivity', 'Activity');
      }

      if (runningCount > 0 || unread > 0) {
        badgeEl.textContent = String(runningCount > 0 ? (runningCount + queuedCount) : unread);
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    },

    createNewWriteDoc: function () {
      this.saveScrollState();
      const now = Date.now();
      const draft = {
        id: 'draft_' + now + '_' + Math.random().toString(36).slice(2, 5),
        type: 'write',
        title: tr('usUntitledDoc', 'Untitled Document'),
        content: '',
        images: [],
        status: 'draft',
        archivedAt: 0,
        updatedAt: now,
        scrollTop: 0
      };
      this.drafts.unshift(draft);
      saveDrafts(this.drafts);
      this.activeItemType = 'write';
      this.activeItemId = draft.id;
      this.render();
      const ed = document.getElementById('usLiveEditor');
      if (ed) ed.focus();
    },

    handleDocFiles: async function (fileList) {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      this.saveScrollState();
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fName = String(file.name || 'document');
        const fMime = String(file.type || '');
        const isMd = fMime === 'text/markdown' || fMime === 'text/x-markdown' || /\.(md|markdown)$/i.test(fName);
        const isTxt = isMd || fMime === 'text/plain' || /\.txt$/i.test(fName);
        const isPdf = fMime === 'application/pdf' || /\.pdf$/i.test(fName);
        const isDocx = fMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || /\.docx$/i.test(fName);
        const isCsv = fMime === 'text/csv' || /\.csv$/i.test(fName);
        const isSheet = isCsv || fMime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || fMime === 'application/vnd.ms-excel' || /\.(xlsx|xls)$/i.test(fName);

        try {
          let text = '';
          let html = '';
          let kind = 'text';
          if (isPdf) {
            kind = 'pdf';
            if (typeof LocalPdfParser !== 'undefined' && LocalPdfParser.extractText) {
              text = await LocalPdfParser.extractText(file).catch(function () { return ''; });
            }
          } else if (isTxt) {
            text = (typeof file.text === 'function' ? await file.text() : await new Response(file).text()).replace(/\r\n/g, '\n').trim();
            if (isMd && text) {
              kind = 'md';
              html = (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(text) : '';
            }
          } else if (isDocx && window.mammoth && typeof window.mammoth.convertToHtml === 'function') {
            const ab = await file.arrayBuffer();
            const htmlRes = await window.mammoth.convertToHtml({ arrayBuffer: ab });
            const rawRes = await window.mammoth.extractRawText({ arrayBuffer: ab });
            text = String((rawRes && rawRes.value) || '').trim();
            html = (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function')
              ? window.DOMPurify.sanitize(String((htmlRes && htmlRes.value) || ''))
              : String((htmlRes && htmlRes.value) || '');
            kind = 'html';
          } else if (isSheet && window.XLSX && typeof window.XLSX.read === 'function') {
            const wb = isCsv
              ? window.XLSX.read(await file.text(), { type: 'string' })
              : window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
            const esc = UI.escapeHtml.bind(UI);
            const htmlParts = [];
            const txtParts = [];
            (wb.SheetNames || []).forEach(function (sn) {
              const rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' }) || [];
              if (!rows.length) return;
              const rowsHtml = rows.slice(0, 300).map(function (r, rIdx) {
                const tag = rIdx === 0 ? 'th' : 'td';
                return '<tr>' + r.map(function (c) { return '<' + tag + '>' + esc(c) + '</' + tag + '>'; }).join('') + '</tr>';
              }).join('');
              htmlParts.push('<div class="sheet-section"><div class="sheet-section-header"><span>' + esc(sn) + '</span><span>' + rows.length + ' rows</span></div><div class="sheet-table-wrap"><table class="sheet-table"><tbody>' + rowsHtml + '</tbody></table></div></div>');
              txtParts.push('[' + sn + ']\n' + rows.slice(0, 120).map(function (r) { return r.join(' | '); }).join('\n'));
            });
            html = htmlParts.join('');
            text = txtParts.join('\n\n');
            kind = 'html';
          } else {
            text = await file.text();
          }

          const docObj = {
            id: 'rwdoc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            type: 'read',
            name: fName,
            file: isPdf ? file : null,
            isPdf: isPdf,
            text: text,
            html: html,
            kind: kind,
            scrollTop: 0
          };
          this.docs.unshift(docObj);
          this.activeItemType = 'read';
          this.activeItemId = docObj.id;
        } catch (err) {
          UI.toast('Failed to import ' + fName + ': ' + (err && err.message ? err.message : String(err)), 'error');
        }
      }
      this.render();
    },

    renderPdfPagesInto: async function (container, docObj) {
      if (!container || !docObj || !docObj.file || !window.pdfjsLib) return;
      const myToken = ++this.renderToken;
      container.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-secondary);font-size:14px;">Rendering PDF pages…</div>';
      try {
        if (window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
        const ab = await docObj.file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(ab) }).promise;
        if (myToken !== this.renderToken) return;
        container.innerHTML = '';

        const totalPages = Math.min(pdf.numPages || 0, 100);
        const factor = Math.max(0.6, Math.min(2.0, (this.scalePercent || 100) / 100));
        const availW = Math.max(480, Math.min(860, (container.clientWidth || 760) - 24));
        const dpr = Math.min(2.5, Math.max(1.25, window.devicePixelRatio || 1));

        for (let pNum = 1; pNum <= totalPages; pNum++) {
          if (myToken !== this.renderToken) return;
          const page = await pdf.getPage(pNum);
          const unscaled = page.getViewport({ scale: 1 });
          const baseScale = availW / Math.max(1, unscaled.width);
          const cssViewport = page.getViewport({ scale: baseScale * factor });
          const renderViewport = page.getViewport({ scale: baseScale * factor * dpr });

          const pageWrap = document.createElement('div');
          pageWrap.className = 'rw-pdf-page-sheet';
          pageWrap.dataset.baseW = String(Math.round(unscaled.width * baseScale));
          pageWrap.dataset.baseH = String(Math.round(unscaled.height * baseScale));
          pageWrap.style.width = Math.round(cssViewport.width) + 'px';
          pageWrap.style.height = Math.round(cssViewport.height) + 'px';

          const canvas = document.createElement('canvas');
          canvas.width = Math.round(renderViewport.width);
          canvas.height = Math.round(renderViewport.height);
          canvas.style.width = '100%';
          canvas.style.height = '100%';
          pageWrap.appendChild(canvas);

          await page.render({ canvasContext: canvas.getContext('2d'), viewport: renderViewport }).promise;

          try {
            const textContent = await page.getTextContent();
            const textLayer = document.createElement('div');
            textLayer.className = 'rw-pdf-text-overlay';
            textLayer.style.width = Math.round(unscaled.width * baseScale) + 'px';
            textLayer.style.height = Math.round(unscaled.height * baseScale) + 'px';
            textLayer.style.transformOrigin = '0 0';
            textLayer.style.transform = 'scale(' + factor.toFixed(4) + ')';
            const baseVp = page.getViewport({ scale: baseScale });
            (textContent.items || []).forEach(function (it) {
              if (!it || !it.str) return;
              const tx = window.pdfjsLib.Util.transform(baseVp.transform, it.transform);
              const fontH = Math.max(8, Math.hypot(tx[2], tx[3]) || (it.height * baseScale) || 12);
              const sp = document.createElement('span');
              sp.textContent = it.str;
              sp.style.left = tx[4].toFixed(1) + 'px';
              sp.style.top = (tx[5] - fontH * 0.85).toFixed(1) + 'px';
              sp.style.fontSize = fontH.toFixed(1) + 'px';
              textLayer.appendChild(sp);
            });
            pageWrap.appendChild(textLayer);
          } catch (_) {}

          container.appendChild(pageWrap);
        }
        this.restoreScrollState();
      } catch (e) {
        if (myToken !== this.renderToken) return;
        container.innerHTML = '<div style="padding:28px;text-align:center;color:var(--rose);">PDF render failed: ' + UI.escapeHtml(e && e.message ? e.message : String(e)) + '</div>';
      }
    },

    applyReadZoom: function () {
      const pct = Math.max(60, Math.min(200, this.scalePercent || 100));
      const factor = pct / 100;
      const pctLabel = document.getElementById('rwZoomPctLabel');
      if (pctLabel) pctLabel.textContent = pct + '%';
      const contentEl = document.getElementById('rwReadContentArea');
      if (contentEl) contentEl.style.fontSize = (17 * factor).toFixed(2) + 'px';
      const liveEd = document.getElementById('usLiveEditor');
      if (liveEd) liveEd.style.fontSize = (16 * factor).toFixed(2) + 'px';
      const titleInp = document.getElementById('usDraftTitleInput');
      if (titleInp) titleInp.style.fontSize = (26 * factor).toFixed(2) + 'px';
      document.querySelectorAll('#rwPdfPagesContainer .rw-pdf-page-sheet').forEach(function (sheet) {
        const bw = Number(sheet.dataset.baseW || 0);
        const bh = Number(sheet.dataset.baseH || 0);
        if (bw > 0 && bh > 0) {
          sheet.style.width = Math.round(bw * factor) + 'px';
          sheet.style.height = Math.round(bh * factor) + 'px';
          const tl = sheet.querySelector('.rw-pdf-text-overlay');
          if (tl) tl.style.transform = 'scale(' + factor.toFixed(4) + ')';
        }
      });
    },

    handleWriteImageFiles: function (fileList) {
      const self = this;
      const ed = document.getElementById('usLiveEditor');
      if (!ed || this.activeItemType !== 'write') return;
      const files = Array.from(fileList || []).filter(function (f) { return f && /^image\//i.test(f.type); });
      if (!files.length) return;
      files.slice(0, 6).forEach(function (file) {
        const reader = new FileReader();
        reader.onload = function () {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) return;
          const safeAlt = UI.escapeHtml(String(file.name || 'image').replace(/[\[\]]/g, ''));
          const figHtml =
            '<figure class="us-inline-img-figure" contenteditable="false">' +
              '<img src="' + dataUrl + '" alt="' + safeAlt + '" />' +
              '<button type="button" class="us-inline-img-del" title="Remove image">×</button>' +
            '</figure><p><br></p>';
          ed.focus();
          let ok = false;
          try { ok = document.execCommand('insertHTML', false, figHtml); } catch (_) {}
          if (!ok) ed.insertAdjacentHTML('beforeend', figHtml);
          self.syncLiveEditorToDraft();
        };
        reader.readAsDataURL(file);
      });
    },

    buildReadingDocContext: function (docObj, questionText) {
      if (!docObj || !docObj.text) return '';
      const full = String(docObj.text || '').trim();
      if (!full) return '';
      const MAX_FULL_CHARS = 24000;
      if (full.length <= MAX_FULL_CHARS) {
        return '[Full Document: ' + docObj.name + ']\n' + full;
      }
      const head = full.slice(0, 6000);
      const tail = full.slice(-4000);
      const tokens = String(questionText || '')
        .toLowerCase()
        .split(/[\s,，。；;！？?!:："'()（）\[\]]+/)
        .filter(function (w) { return w.length >= 2; })
        .slice(0, 8);
      const chunks = [];
      let budget = 14000;
      const middle = full.slice(6000, full.length - 4000);
      const lowerMid = middle.toLowerCase();
      const usedRanges = [];
      for (let i = 0; i < tokens.length && budget > 800; i++) {
        const idx = lowerMid.indexOf(tokens[i]);
        if (idx === -1) continue;
        const s = Math.max(0, idx - 600);
        const e = Math.min(middle.length, idx + 1400);
        if (usedRanges.some(function (r) { return s < r[1] && e > r[0]; })) continue;
        usedRanges.push([s, e]);
        const snip = middle.slice(s, e).trim();
        chunks.push(snip);
        budget -= snip.length;
      }
      const midPart = chunks.length
        ? ('\n\n[... Relevant Excerpts ...]\n' + chunks.join('\n---\n'))
        : ('\n\n[... Middle Section Sample ...]\n' + middle.slice(0, Math.min(middle.length, 6000)));
      return '[Document: ' + docObj.name + ' (' + full.length + ' chars, smart-windowed)]\n' + head + midPart + '\n\n[... Document Ending ...]\n' + tail;
    },

    clearPersistentSelectionHighlight: function () {
      try {
        if (typeof CSS !== 'undefined' && CSS.highlights) CSS.highlights.delete('ayn-active-selection');
      } catch (_) {}
      document.querySelectorAll('#rwStudioBody mark.ayn-sel-persist').forEach(function (mk) {
        const parent = mk.parentNode;
        if (!parent) return;
        while (mk.firstChild) parent.insertBefore(mk.firstChild, mk);
        parent.removeChild(mk);
        parent.normalize();
      });
    },

    applyPersistentSelectionHighlight: function (rangeObj) {
      this.clearPersistentSelectionHighlight();
      if (!rangeObj) return;
      try {
        if (typeof Highlight !== 'undefined' && typeof CSS !== 'undefined' && CSS.highlights) {
          CSS.highlights.set('ayn-active-selection', new Highlight(rangeObj.cloneRange()));
          return;
        }
      } catch (_) {}
      try {
        if (rangeObj.startContainer === rangeObj.endContainer && rangeObj.startContainer.nodeType === 3) {
          const mk = document.createElement('mark');
          mk.className = 'ayn-sel-persist';
          rangeObj.surroundContents(mk);
        }
      } catch (_) {}
    },

    syncLiveEditorToDraft: function () {
      const writeDoc = this.getActiveWriteDoc();
      const ed = document.getElementById('usLiveEditor');
      if (!writeDoc || !ed) return;
      writeDoc.content = htmlToMarkdown(ed);
      writeDoc.updatedAt = Date.now();
      saveDrafts(this.drafts);
      const countEl = document.getElementById('rwStudioWordCount');
      if (countEl) countEl.textContent = tr('usCharsCount', '{n} chars', { n: (ed.textContent || '').trim().length });
    },

    // Unified Spotlight Command Bar (Cmd/Ctrl + /) — Purely for conversation -> bubble reply
    openCommandBar: function () {
      const self = this;
      const body = document.getElementById('rwStudioBody');
      if (!body) return;
      this.cmdBarOpen = true;
      const esc = UI.escapeHtml.bind(UI);

      let bar = document.getElementById('usInlineCmdBar');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'usInlineCmdBar';
        bar.className = 'us-spotlight-cmd glass-panel';
        body.appendChild(bar);
      }

      const chips = []
        .concat(this.selectedPassage ? ['<span class="us-ctx-chip">' + esc(tr('usSelChip', 'Selection ({n} chars)', { n: this.selectedPassage.length })) + '<button type="button" data-cmd-rm-sel="1">×</button></span>'] : [])
        .concat(this.quotedContexts.map(function (qc) {
          return '<span class="us-ctx-chip is-quote">' + esc(tr('usQuoteChip', 'Quote: {name}', { name: qc.sourceName.slice(0, 14) })) + '<button type="button" data-cmd-rm-quote="' + esc(qc.id) + '">×</button></span>';
        }))
        .join('');

      bar.innerHTML =
        (chips ? ('<div class="us-ctx-chips-row" style="margin-bottom:6px;">' + chips + '</div>') : '') +
        '<div class="us-spotlight-row">' +
          '<span class="us-inline-slash">⌘/</span>' +
          '<input id="usInlineCmdInput" type="text" class="us-inline-cmd-input" placeholder="' + esc(tr('usCmdPlaceholder', 'Ask Ayn about this document, selection, or quotes…')) + '" autocomplete="off" />' +
          '<button type="button" id="usInlineCmdRunBtn" class="ayn-send-btn" style="height:28px;min-height:28px;padding:0 14px;font-size:12px;">' + esc(tr('usSend', 'Send')) + '</button>' +
          '<button type="button" id="usInlineCmdCloseBtn" class="us-seg-btn" title="' + esc(tr('usCloseEsc', 'Close (Esc)')) + '">×</button>' +
        '</div>';

      const rmSelBtn = bar.querySelector('[data-cmd-rm-sel]');
      if (rmSelBtn) {
        rmSelBtn.addEventListener('click', function () {
          self.selectedPassage = '';
          self.selectionRect = null;
          self.syncSelectionPopoverDom();
          self.openCommandBar();
        });
      }

      bar.querySelectorAll('[data-cmd-rm-quote]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const qid = btn.dataset.cmdRmQuote;
          self.quotedContexts = self.quotedContexts.filter(function (c) { return c.id !== qid; });
          self.syncQuoteBadge();
          self.openCommandBar();
        });
      });

      const inp = document.getElementById('usInlineCmdInput');
      const runBtn = document.getElementById('usInlineCmdRunBtn');
      const closeBtn = document.getElementById('usInlineCmdCloseBtn');

      const submit = function () {
        const prompt = String(inp ? inp.value : '').trim();
        if (!prompt && !self.selectedPassage && !self.quotedContexts.length) {
          self.closeCommandBar();
          return;
        }
        self.closeCommandBar();
        self.sendFloatingQuestion(prompt, 'chat');
      };

      if (closeBtn) closeBtn.addEventListener('click', function () { self.closeCommandBar(); });
      if (runBtn) runBtn.addEventListener('click', submit);
      if (inp) {
        inp.focus();
        inp.addEventListener('keydown', function (e) {
          if (e.isComposing) return;
          if (e.key === 'Enter') { e.preventDefault(); submit(); }
          if (e.key === 'Escape') { e.preventDefault(); self.closeCommandBar(); }
        });
      }
    },

    closeCommandBar: function () {
      this.cmdBarOpen = false;
      const bar = document.getElementById('usInlineCmdBar');
      if (bar) bar.remove();
    },

    // Format selected plain text into clean Markdown -> outputs ONLY in floating bubble (never overwrites doc)
    formatWriteSelectionToBubble: function () {
      const selText = String(this.selectedPassage || '').trim();
      if (!selText) return;
      this.sendFloatingQuestion(
        'Fix obvious typos and format this plain text into clean, readable Markdown structure (headings, lists, or tables if appropriate) without altering the original meaning:\n\n' + selText,
        'format'
      );
    },

    // Anchor selection micro-pill INSIDE `#usMainScroll` (`position: absolute`)
    // so it stays pinned to the selected text and scrolls with the document!
    syncSelectionPopoverDom: function () {
      const self = this;
      const scroller = document.getElementById('usMainScroll');
      const existing = document.getElementById('rwSelectionPopover');
      if (!this.selectedPassage || !scroller || !this.selectionRect) {
        this.clearPersistentSelectionHighlight();
        if (existing) existing.remove();
        return;
      }

      let popEl = existing;
      if (!popEl || popEl.parentElement !== scroller) {
        if (popEl) popEl.remove();
        popEl = document.createElement('div');
        popEl.id = 'rwSelectionPopover';
        popEl.className = 'rw-selection-popover rw-selection-mini-pill us-anchored-sel-pill';
        scroller.appendChild(popEl);
      }

      const activeWriteForSel = this.activeItemType === 'write' ? this.getActiveWriteDoc() : null;
      const isEditableWrite = !!(activeWriteForSel && activeWriteForSel.status !== 'archived');
      if (isEditableWrite) {
        popEl.innerHTML =
          '<div class="us-sel-pill-group">' +
            '<button type="button" id="usSelAskBtn" class="rw-mini-sel-btn" title="' + tr('usSelAskTitle', 'Discuss this selection with Ayn') + '"><span>' + tr('usSelAsk', 'Ask') + '</span></button>' +
            '<button type="button" id="usSelFormatBtn" class="rw-mini-sel-btn is-secondary" title="' + tr('usSelFormatTitle', 'Format into readable Markdown in bubble') + '"><span>' + tr('usSelFormat', 'Format') + '</span></button>' +
          '</div>';
      } else {
        popEl.innerHTML =
          '<div class="us-sel-pill-group">' +
            '<button type="button" id="rwPopExplainBtn" class="rw-mini-sel-btn" title="' + tr('usSelExplainTitle', 'Explain selection') + '"><span>' + tr('usSelExplain', 'Explain') + '</span></button>' +
            '<button type="button" id="rwPopQuoteBtn" class="rw-mini-sel-btn is-secondary" title="' + tr('usSelQuoteTitle', 'Quote and ask') + '"><span>' + tr('usSelQuote', 'Quote') + '</span></button>' +
          '</div>';
      }

      // Compute coordinates relative to `#usMainScroll` content (NOT viewport!)
      const scRect = scroller.getBoundingClientRect();
      const r = this.selectionRect;
      const pillW = 148;
      const pillH = 32;
      const relX = (typeof r.endX === 'number' && r.endX > 0 ? r.endX : r.left) - scRect.left + scroller.scrollLeft;
      const relTop = r.top - scRect.top + scroller.scrollTop;
      const relBottom = r.bottom - scRect.top + scroller.scrollTop;

      const maxLeft = Math.max(12, scroller.clientWidth - pillW - 12);
      const left = Math.max(12, Math.min(maxLeft, Math.round(relX - pillW * 0.45)));
      const top = (relTop - pillH - 8 >= 8) ? Math.round(relTop - pillH - 8) : Math.round(relBottom + 8);

      popEl.style.left = left + 'px';
      popEl.style.top = top + 'px';
      popEl.style.right = 'auto';
      popEl.style.bottom = 'auto';

      const askBtn = document.getElementById('usSelAskBtn');
      if (askBtn) {
        askBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        askBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.openCommandBar();
        });
      }

      const fmtBtn = document.getElementById('usSelFormatBtn');
      if (fmtBtn) {
        fmtBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        fmtBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.formatWriteSelectionToBubble();
        });
      }

      const explainBtn = document.getElementById('rwPopExplainBtn');
      if (explainBtn) {
        explainBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        explainBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const passage = self.selectedPassage;
          if (passage) self.sendFloatingQuestion('Briefly explain this excerpt:\n' + passage, 'chat');
        });
      }

      const quoteBtn = document.getElementById('rwPopQuoteBtn');
      if (quoteBtn) {
        quoteBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        quoteBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const passage = self.selectedPassage;
          if (!passage) return;
          const activeDoc = self.getActiveReadDoc();
          const activeAr = self.getActiveWriteDoc();
          self.quotedContexts.push({
            id: 'qt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            sourceName: (activeDoc && activeDoc.name) || (activeAr && activeAr.title) || tr('usDocMeta', 'Doc'),
            text: passage
          });
          self.selectedPassage = '';
          self.selectionRect = null;
          self.syncSelectionPopoverDom();
          self.syncQuoteBadge();
          self.openCommandBar();
        });
      }
    },

    syncFloatingBubbleDom: function () {
      const self = this;
      const body = document.getElementById('rwStudioBody');
      if (!body) return;
      let bubbleEl = document.getElementById('rwFloatingAnswerBubble');
      if (!this.floatingReply) {
        if (bubbleEl) bubbleEl.remove();
        return;
      }
      if (!bubbleEl) {
        bubbleEl = document.createElement('div');
        bubbleEl.id = 'rwFloatingAnswerBubble';
        bubbleEl.className = 'rw-floating-bubble glass-panel';
        body.appendChild(bubbleEl);
      }
      const esc = UI.escapeHtml.bind(UI);
      const isReady = this.floatingReply && this.floatingReply !== 'Thinking…';
      bubbleEl.innerHTML =
        '<div class="rw-floating-bubble-head">' +
          '<span style="font-size:13px;font-weight:700;color:var(--text-primary);">' + esc(this.floatingTitle || 'Ayn') + '</span>' +
          '<div style="display:inline-flex;align-items:center;gap:6px;">' +
            (isReady ? '<button type="button" id="usCopyBubbleBtn" class="us-seg-btn" title="' + tr('usCopyTitle', 'Copy to clipboard') + '">' + tr('usCopy', 'Copy') + '</button>' : '') +
            '<button type="button" id="rwCloseFloatingBubbleBtn" style="color:var(--text-muted);font-size:15px;">×</button>' +
          '</div>' +
        '</div>' +
        '<div class="rw-floating-bubble-body md-content selectable">' +
          ((typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(this.floatingReply) : esc(this.floatingReply)) +
        '</div>';

      const copyBtn = document.getElementById('usCopyBubbleBtn');
      if (copyBtn) {
        copyBtn.addEventListener('click', function () {
          const textToCopy = self.floatingReply || '';
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(textToCopy).then(function () {
              copyBtn.textContent = tr('usCopied', 'Copied');
              setTimeout(function () { if (copyBtn) copyBtn.textContent = tr('usCopy', 'Copy'); }, 1400);
            }).catch(function () {});
          }
        });
      }
      const closeBtn = document.getElementById('rwCloseFloatingBubbleBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          self.floatingReply = '';
          self.syncFloatingBubbleDom();
        });
      }
    },

    appendTurnToChatHistory: function (userText, replyText) {
      if (typeof AppState === 'undefined' || typeof Store === 'undefined') return;
      const nowTs = Date.now();
      const added = [];
      if (userText) added.push({ role: 'user', text: String(userText), at: nowTs });
      if (replyText) added.push({ role: 'assistant', text: String(replyText), at: nowTs + 1 });
      if (!added.length) return;
      AppState.turns = (Array.isArray(AppState.turns) ? AppState.turns : []).concat(added);
      AppState.lastTurnAt = nowTs + 1;
      Store.saveTurns(AppState.turns);
      if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
    },

    sendFloatingQuestion: async function (questionText, mode) {
      const q = String(questionText || '').trim();
      const sel = String(this.selectedPassage || '').trim();
      if (!q && !sel && !this.quotedContexts.length) return;
      if (!Store.hasActiveApiKey()) { UI.toast('Please configure an API key first.', 'warn'); return; }

      this.floatingTitle = mode === 'format' ? 'Ayn · Formatted Markdown' : 'Ayn';
      this.floatingReply = 'Thinking…';
      this.syncFloatingBubbleDom();

      const parts = [];
      if (this.activeItemType === 'read' && mode !== 'format') {
        const activeRead = this.getActiveReadDoc();
        const docCtx = this.buildReadingDocContext(activeRead, q || sel);
        if (docCtx) parts.push(docCtx);
      }
      if (sel && mode !== 'format') parts.push('[Selected Excerpt]\n' + sel);
      if (this.quotedContexts.length && mode !== 'format') {
        parts.push('[Quoted References]\n' + this.quotedContexts.map(function (c) {
          return '(' + c.sourceName + '): ' + c.text;
        }).join('\n---\n'));
      }
      parts.push('[User Question]\n' + (q || ('Discuss:\n' + sel)));

      const sys = mode === 'format'
        ? 'You are a precision Markdown editor. Format the user\'s plain text into clean, readable Markdown (headings, bold highlights, bullet lists, or tables if appropriate) and fix obvious typos without changing the original meaning. Respond in ' + t('llmReplyLang') + '. Output ONLY the formatted Markdown with no preamble or wrapper fences.'
        : 'You are Ayn, a concise and insightful companion. Respond in clean, readable Markdown in ' + t('llmReplyLang') + '.';

      try {
        const active = Store.getActiveProviderConfig();
        const reply = await LLM.call({
          providerId: active.providerId,
          config: active.config,
          tier: 'fast',
          system: sys,
          messages: [{ role: 'user', content: parts.join('\n\n') }],
          json: false,
          timeoutMs: 26000
        });
        const cleanReply = String(reply || '').replace(/^```(?:markdown|md)?\s*/i, '').replace(/\s*```$/, '').trim();
        this.floatingReply = cleanReply;
        this.syncFloatingBubbleDom();
        if (mode !== 'format') {
          this.quotedContexts = [];
          this.syncQuoteBadge();
        }
        this.appendTurnToChatHistory(q || sel, cleanReply);
      } catch (e) {
        this.floatingReply = 'Request failed: ' + (e && e.message ? e.message : String(e));
        this.syncFloatingBubbleDom();
      }
    },

    runBriefingInReader: async function (forceRefresh) {
      if (this.briefingStatus === 'loading') return;
      const existingDoc = this.briefingDocId
        ? this.docs.find(function (d) { return d.id === this.briefingDocId; }.bind(this))
        : null;
      if (existingDoc && !forceRefresh) {
        this.saveScrollState();
        this.activeItemType = 'read';
        this.activeItemId = existingDoc.id;
        this.render();
        return;
      }
      const bms = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
      if (!bms.length) return;
      if (!Store.hasActiveApiKey()) { UI.toast('Please configure an API key first.', 'warn'); return; }

      this.saveScrollState();
      this.briefingStatus = 'loading';
      const loadingDocId = 'rw_briefing_doc';
      const loadingMd = '### Generating Bookmark Briefing…\n\nAnalyzing **' + bms.length + '** bookmarked sources in place…';
      const loadingDoc = {
        id: loadingDocId,
        type: 'read',
        name: 'Briefing (Searching…)',
        file: null,
        isPdf: false,
        text: loadingMd,
        html: (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(loadingMd) : loadingMd,
        kind: 'md',
        scrollTop: 0
      };
      const prevIdx = this.docs.findIndex(function (d) { return d.id === loadingDocId; });
      if (prevIdx >= 0) this.docs[prevIdx] = loadingDoc;
      else this.docs.unshift(loadingDoc);
      this.briefingDocId = loadingDocId;
      this.activeItemType = 'read';
      this.activeItemId = loadingDocId;
      this.render();

      const bmLines = bms.slice(0, 20).map(function (b, idx) {
        return (idx + 1) + '. [' + (b.tag || 'General') + '] ' + (b.title || b.url) + ' - ' + b.url + (b.note ? (' (' + b.note + ')') : '');
      }).join('\n');

      try {
        const active = Store.getActiveProviderConfig();
        const reply = await LLM.call({
          providerId: active.providerId,
          config: active.config,
          tier: 'fast',
          system: 'Produce a structured Markdown briefing grouped by category with links in ' + t('llmReplyLang') + '.',
          messages: [{ role: 'user', content: 'Summarize latest updates and key takeaways from these bookmarked sources:\n' + bmLines }],
          json: false,
          timeoutMs: 32000
        });
        const mdContent = String(reply || '').trim() || 'No briefing content generated.';
        const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const readyDoc = {
          id: loadingDocId,
          type: 'read',
          name: 'Briefing (' + nowLabel + ')',
          file: null,
          isPdf: false,
          text: mdContent,
          html: (typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(mdContent) : mdContent,
          kind: 'md',
          scrollTop: 0
        };
        const idxNow = this.docs.findIndex(function (d) { return d.id === loadingDocId; });
        if (idxNow >= 0) this.docs[idxNow] = readyDoc;
        else this.docs.unshift(readyDoc);
        this.briefingStatus = 'ready';
        if (this.isOpen()) this.render();
      } catch (err) {
        this.briefingStatus = 'error';
        if (this.isOpen()) this.render();
      }
    },

    updateHeaderMeta: function () {
      const self = this;
      const ctxActions = document.getElementById('usContextualActions');
      const docLabel = document.getElementById('usActiveDocLabel');
      const countEl = document.getElementById('rwStudioWordCount');
      const activeRead = this.activeItemType === 'read' ? this.getActiveReadDoc() : null;
      const activeWrite = this.activeItemType === 'write' ? this.getActiveWriteDoc() : null;

      if (ctxActions) {
        if (activeRead || activeWrite) {
          const isArchived = !!(activeWrite && activeWrite.status === 'archived');
          const zoomHtml =
            '<div class="rw-zoom-cluster">' +
              '<button type="button" id="rwZoomOutBtn" class="rw-zoom-btn" title="' + tr('usZoomOut', 'Zoom Out') + '">−</button>' +
              '<button type="button" id="rwZoomPctLabel" class="rw-zoom-pct" title="' + tr('usZoomReset', 'Click to reset to 100%') + '">' + this.scalePercent + '%</button>' +
              '<button type="button" id="rwZoomInBtn" class="rw-zoom-btn" title="' + tr('usZoomIn', 'Zoom In') + '">+</button>' +
            '</div>';
          const writeBtns = activeWrite
            ? (isArchived
                ? ('<button type="button" id="usUnarchiveBtn" class="btn-ghost" title="' + tr('usUnarchiveTitle', 'Restore to editable draft') + '">' + tr('usUnarchiveBtn', 'Restore Draft') + '</button>' +
                   '<button type="button" id="usExportMdBtn" class="btn-ghost">' + tr('usExportMd', 'Export MD') + '</button>')
                : ('<button type="button" id="usInsertImgBtn" class="btn-ghost" title="' + tr('usInsertImgTitle', 'Insert Image (or Cmd/Ctrl+V)') + '">' + tr('usInsertImgBtn', '+ Image') + '</button>' +
                   '<button type="button" id="usArchiveBtn" class="btn-ghost" title="' + tr('usArchiveTitle', 'Archive this draft as read-only') + '">' + tr('usArchiveBtn', 'Archive') + '</button>' +
                   '<button type="button" id="usExportMdBtn" class="btn-ghost">' + tr('usExportMd', 'Export MD') + '</button>'))
            : '';
          ctxActions.innerHTML = zoomHtml + writeBtns;

          document.getElementById('rwZoomOutBtn').addEventListener('click', function () { self.scalePercent = Math.max(60, self.scalePercent - 15); self.applyReadZoom(); });
          document.getElementById('rwZoomInBtn').addEventListener('click', function () { self.scalePercent = Math.min(200, self.scalePercent + 15); self.applyReadZoom(); });
          const zReset = document.getElementById('rwZoomPctLabel');
          if (zReset) zReset.addEventListener('click', function () { self.scalePercent = 100; self.applyReadZoom(); });

          const imgBtn = document.getElementById('usInsertImgBtn');
          if (imgBtn) {
            imgBtn.addEventListener('click', function () {
              const inp = document.getElementById('usWriteImageInput');
              if (inp) inp.click();
            });
          }
          const archiveBtn = document.getElementById('usArchiveBtn');
          if (archiveBtn && activeWrite) {
            archiveBtn.addEventListener('click', function () {
              self.syncLiveEditorToDraft();
              activeWrite.status = 'archived';
              activeWrite.archivedAt = Date.now();
              activeWrite.updatedAt = Date.now();
              saveDrafts(self.drafts);
              self.archiveCollapsed = false;
              self.selectedPassage = '';
              self.selectionRect = null;
              self.render();
              if (typeof UI !== 'undefined' && UI.toast) UI.toast(tr('usArchivedToast', 'Article archived'), 'success');
            });
          }
          const unarchiveBtn = document.getElementById('usUnarchiveBtn');
          if (unarchiveBtn && activeWrite) {
            unarchiveBtn.addEventListener('click', function () {
              activeWrite.status = 'draft';
              activeWrite.archivedAt = 0;
              activeWrite.updatedAt = Date.now();
              saveDrafts(self.drafts);
              self.selectedPassage = '';
              self.selectionRect = null;
              self.render();
              if (typeof UI !== 'undefined' && UI.toast) UI.toast(tr('usUnarchivedToast', 'Restored to drafts'), 'success');
            });
          }
          const expBtn = document.getElementById('usExportMdBtn');
          if (expBtn && activeWrite) {
            expBtn.addEventListener('click', function () {
              if (activeWrite.status !== 'archived') self.syncLiveEditorToDraft();
              const md = '# ' + (activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) + '\n\n' + (activeWrite.content || '') + '\n';
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = (activeWrite.title || 'ayn-draft').replace(/[\\/:*?"<>|]+/g, '_') + '.md';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1200);
              if (typeof UI !== 'undefined' && UI.toast) UI.toast(tr('usExportedMdToast', 'Exported Markdown'), 'success');
            });
          }
        } else {
          ctxActions.innerHTML = '';
        }
      }

      if (docLabel) {
        docLabel.textContent = activeWrite ? (activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) : (activeRead ? activeRead.name : tr('usStudioTitle', 'Reading & Writing'));
      }
      if (countEl) {
        if (activeWrite) countEl.textContent = tr('usCharsCount', '{n} chars', { n: (activeWrite.content || '').length });
        else if (activeRead) countEl.textContent = activeRead.isPdf ? 'PDF' : tr('usCharsCount', '{n} chars', { n: (activeRead.text || '').length });
        else countEl.textContent = '';
      }
      this.syncQuoteBadge();
    },

    renderSidebarDom: function () {
      const self = this;
      const sidebarEl = document.getElementById('usSidebarEl');
      const layout = document.getElementById('usLayoutRoot');
      if (!sidebarEl) return;
      if (layout) layout.classList.toggle('is-sidebar-collapsed', this.sidebarCollapsed);

      const esc = UI.escapeHtml.bind(UI);
      const allBookmarks = (typeof BookmarkStore !== 'undefined' && BookmarkStore.getAll) ? BookmarkStore.getAll() : [];
      const bStatus = this.briefingStatus || 'idle';
      const hasBriefing = !!(this.briefingDocId && this.docs.some(function (d) { return d.id === self.briefingDocId; }));
      const briefingCardHtml = allBookmarks.length > 0
        ? ('<div id="rwBookmarkFeedCard" class="rw-bm-feed-card ' + (bStatus === 'loading' ? 'is-loading' : (hasBriefing ? 'is-ready' : '')) + '" role="button" tabindex="0">' +
            '<div class="rw-bm-feed-card-top">' +
              '<span class="rw-bm-feed-dot"></span>' +
              '<span class="rw-bm-feed-title">' + esc(tr('usBriefingTitle', 'Briefing')) + '</span>' +
              '<span class="rw-bm-feed-count">' + esc(bStatus === 'loading' ? tr('usBriefingSearching', 'Searching…') : tr('usBriefingSrcCount', '{n} src', { n: allBookmarks.length })) + '</span>' +
            '</div>' +
            '<div class="rw-bm-feed-sub">' + esc(bStatus === 'loading' ? tr('usBriefingSearchingSub', 'Searching bookmarked sources…') : (hasBriefing ? tr('usBriefingReadySub', 'Ready — click to read') : tr('usBriefingIdleSub', 'Generate bookmark briefing'))) + '</div>' +
            (hasBriefing ? '<div class="rw-bm-feed-actions"><button type="button" id="rwOpenBriefingBtn" class="rw-bm-mini-act">' + esc(tr('usBriefingOpen', 'Open')) + '</button><button type="button" id="rwRefreshBriefingBtn" class="rw-bm-mini-act">' + esc(tr('usBriefingRefresh', 'Refresh')) + '</button></div>' : '') +
          '</div>')
        : '';

      const readListHtml = this.docs.map(function (doc) {
        const isAct = self.activeItemType === 'read' && self.activeItemId === doc.id;
        return (
          '<div class="rw-doc-item ' + (isAct ? 'is-active' : '') + '" data-us-open-read="' + esc(doc.id) + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="rw-doc-item-name">' + esc(doc.name) + '</div>' +
              '<div class="rw-doc-item-meta">' + esc(doc.isPdf ? 'PDF' : tr('usDocMeta', 'Doc')) + '</div>' +
            '</div>' +
            '<button type="button" class="rw-doc-del-btn" data-us-del-read="' + esc(doc.id) + '" title="' + esc(tr('usRemoveDoc', 'Remove')) + '">×</button>' +
          '</div>'
        );
      }).join('');

      const activeDrafts = this.drafts.filter(function (d) { return d && d.status !== 'archived'; });
      const archivedDrafts = this.drafts.filter(function (d) { return d && d.status === 'archived'; });

      const draftListHtml = activeDrafts.map(function (dr) {
        const isAct = self.activeItemType === 'write' && self.activeItemId === dr.id;
        return (
          '<div class="rw-doc-item ' + (isAct ? 'is-active' : '') + '" data-us-open-write="' + esc(dr.id) + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="rw-doc-item-name">✎ ' + esc(dr.title || tr('usUntitledDoc', 'Untitled Document')) + '</div>' +
              '<div class="rw-doc-item-meta">' + esc(tr('usCharsCount', '{n} chars', { n: dr.content ? dr.content.length : 0 })) + '</div>' +
            '</div>' +
            '<button type="button" class="rw-doc-del-btn" data-us-del-write="' + esc(dr.id) + '" title="' + esc(tr('usDeleteDraft', 'Delete article')) + '">×</button>' +
          '</div>'
        );
      }).join('');

      const archivedListHtml = archivedDrafts.map(function (dr) {
        const isAct = self.activeItemType === 'write' && self.activeItemId === dr.id;
        return (
          '<div class="rw-doc-item is-archived-item ' + (isAct ? 'is-active' : '') + '" data-us-open-write="' + esc(dr.id) + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="rw-doc-item-name">✓ ' + esc(dr.title || tr('usUntitledDoc', 'Untitled Document')) + '</div>' +
              '<div class="rw-doc-item-meta">' + esc(tr('usCharsCount', '{n} chars', { n: dr.content ? dr.content.length : 0 })) + '</div>' +
            '</div>' +
            '<button type="button" class="rw-doc-del-btn" data-us-del-write="' + esc(dr.id) + '" title="' + esc(tr('usDeleteDraft', 'Delete article')) + '">×</button>' +
          '</div>'
        );
      }).join('');

      const archivedSectionHtml = archivedDrafts.length
        ? ('<button type="button" id="usToggleArchivedBtn" class="us-sidebar-sec-label us-sidebar-sec-toggle" aria-expanded="' + (!this.archiveCollapsed ? 'true' : 'false') + '">' +
            '<span>' + esc(tr('usSectionArchived', 'Archived')) + ' (' + archivedDrafts.length + ')</span>' +
            '<span class="us-sec-chevron">' + (this.archiveCollapsed ? '▸' : '▾') + '</span>' +
          '</button>' +
          (this.archiveCollapsed ? '' : archivedListHtml))
        : '';

      sidebarEl.innerHTML =
        briefingCardHtml +
        '<div class="us-sidebar-cta-stack">' +
          '<button type="button" id="rwSidebarAddDocBtn" class="btn-primary" style="width:100%;">' + esc(tr('usAddDoc', '+ Add Document')) + '</button>' +
          '<button type="button" id="usSidebarNewDocBtn" class="btn-ghost" style="width:100%;">' + esc(tr('usNewDoc', '+ New Document')) + '</button>' +
        '</div>' +
        '<div class="rw-read-doc-list">' +
          (draftListHtml ? ('<div class="us-sidebar-sec-label">' + esc(tr('usSectionDrafts', 'Drafts')) + '</div>' + draftListHtml) : '') +
          (readListHtml ? ('<div class="us-sidebar-sec-label">' + esc(tr('usSectionDocs', 'Documents')) + '</div>' + readListHtml) : '') +
          archivedSectionHtml +
        '</div>';

      const sideAdd = document.getElementById('rwSidebarAddDocBtn');
      if (sideAdd) sideAdd.addEventListener('click', function () { document.getElementById('rwStudioDocInput').click(); });
      const sideNew = document.getElementById('usSidebarNewDocBtn');
      if (sideNew) sideNew.addEventListener('click', function () { self.createNewWriteDoc(); });
      const archToggle = document.getElementById('usToggleArchivedBtn');
      if (archToggle) {
        archToggle.addEventListener('click', function () {
          self.archiveCollapsed = !self.archiveCollapsed;
          self.renderSidebarDom();
        });
      }

      const bmCard = document.getElementById('rwBookmarkFeedCard');
      if (bmCard) {
        bmCard.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('#rwRefreshBriefingBtn')) {
            ev.stopPropagation();
            self.runBriefingInReader(true);
            return;
          }
          self.runBriefingInReader(false);
        });
      }

      sidebarEl.querySelectorAll('[data-us-open-read]').forEach(function (el) {
        el.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('[data-us-del-read]')) return;
          if (self.activeItemType === 'read' && self.activeItemId === el.dataset.usOpenRead) return;
          self.saveScrollState();
          self.activeItemType = 'read';
          self.activeItemId = el.dataset.usOpenRead;
          self.selectedPassage = '';
          self.selectionRect = null;
          sidebarEl.querySelectorAll('.rw-doc-item.is-active').forEach(function (n) { n.classList.remove('is-active'); });
          el.classList.add('is-active');
          self.updateHeaderMeta();
          self.renderMainPaneDom();
          self.syncSelectionPopoverDom();
        });
      });
      sidebarEl.querySelectorAll('[data-us-del-read]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const id = btn.dataset.usDelRead;
          self.docs = self.docs.filter(function (d) { return d.id !== id; });
          if (self.activeItemId === id) {
            self.activeItemId = self.docs[0] ? self.docs[0].id : (self.drafts[0] ? self.drafts[0].id : '');
            self.activeItemType = self.docs[0] ? 'read' : 'write';
          }
          self.render();
        });
      });

      sidebarEl.querySelectorAll('[data-us-open-write]').forEach(function (el) {
        el.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('[data-us-del-write]')) return;
          if (self.activeItemType === 'write' && self.activeItemId === el.dataset.usOpenWrite) return;
          self.saveScrollState();
          self.activeItemType = 'write';
          self.activeItemId = el.dataset.usOpenWrite;
          self.selectedPassage = '';
          self.selectionRect = null;
          sidebarEl.querySelectorAll('.rw-doc-item.is-active').forEach(function (n) { n.classList.remove('is-active'); });
          el.classList.add('is-active');
          self.updateHeaderMeta();
          self.renderMainPaneDom();
          self.syncSelectionPopoverDom();
        });
      });
      sidebarEl.querySelectorAll('[data-us-del-write]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const id = btn.dataset.usDelWrite;
          self.drafts = self.drafts.filter(function (d) { return d.id !== id; });
          saveDrafts(self.drafts);
          if (self.activeItemId === id) {
            self.activeItemId = self.drafts[0] ? self.drafts[0].id : (self.docs[0] ? self.docs[0].id : '');
            self.activeItemType = self.drafts[0] ? 'write' : 'read';
          }
          self.render();
        });
      });
    },

    renderMainPaneDom: function () {
      const self = this;
      const host = document.getElementById('usMainPaneHost');
      if (!host) return;
      const esc = UI.escapeHtml.bind(UI);
      const activeRead = this.activeItemType === 'read' ? this.getActiveReadDoc() : null;
      const activeWrite = this.activeItemType === 'write' ? this.getActiveWriteDoc() : null;

      if (activeWrite && activeWrite.status === 'archived') {
        const renderedArchivedHtml = (activeWrite.content && typeof UI !== 'undefined' && UI.renderMarkdown)
          ? UI.renderMarkdown(activeWrite.content)
          : '';
        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="us-write-canvas us-archived-readonly">' +
              '<div class="us-archived-readonly-head">' +
                '<span class="us-archived-badge">' + esc(tr('usArchivedBadge', 'Archived · Read-only')) + '</span>' +
              '</div>' +
              '<h1 class="us-archived-readonly-title">' + esc(activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) + '</h1>' +
              '<div id="usArchivedBody" class="us-live-md-editor md-content selectable">' + renderedArchivedHtml + '</div>' +
            '</div>' +
          '</div>';
        this.applyReadZoom();
        this.restoreScrollState();
        this.syncFloatingBubbleDom();
        return;
      }

      if (activeWrite) {
        const initialHtml = (activeWrite.content && typeof UI !== 'undefined' && UI.renderMarkdown)
          ? UI.renderMarkdown(activeWrite.content)
          : '';
        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="us-write-canvas">' +
              '<input id="usDraftTitleInput" type="text" class="studio-writer-title" placeholder="' + esc(tr('usDocTitlePlaceholder', 'Document Title…')) + '" value="' + esc(activeWrite.title || '') + '" />' +
              '<div id="usLiveEditor" class="us-live-md-editor md-content selectable" contenteditable="true" data-placeholder="' + esc(tr('usEditorPlaceholder', 'Write naturally in plain text… Highlight any passage to Ask or Format, or press Cmd/Ctrl+/ to chat with Ayn.')) + '">' + initialHtml + '</div>' +
            '</div>' +
          '</div>';

        const titleInp = document.getElementById('usDraftTitleInput');
        if (titleInp) {
          titleInp.addEventListener('input', function () {
            activeWrite.title = titleInp.value;
            activeWrite.updatedAt = Date.now();
            saveDrafts(self.drafts);
            const lbl = document.getElementById('usActiveDocLabel');
            if (lbl) lbl.textContent = activeWrite.title || tr('usUntitledDoc', 'Untitled Document');
          });
        }

        const ed = document.getElementById('usLiveEditor');
        if (ed) {
          ed.addEventListener('input', function () {
            self.syncLiveEditorToDraft();
          });

          // When user copies formatted Markdown from Ayn's bubble and pastes into the editor,
          // automatically render it into clean readable formatted Markdown HTML!
          ed.addEventListener('click', function (ev) {
            const delBtn = ev.target && ev.target.closest ? ev.target.closest('.us-inline-img-del') : null;
            if (delBtn) {
              ev.preventDefault();
              ev.stopPropagation();
              const fig = delBtn.closest('.us-inline-img-figure');
              if (fig) fig.remove();
              self.syncLiveEditorToDraft();
            }
          });

          ed.addEventListener('paste', function (ev) {
            const items = ev.clipboardData && ev.clipboardData.items ? Array.from(ev.clipboardData.items) : [];
            const imgFiles = items.filter(function (it) { return it.type && it.type.indexOf('image/') === 0; })
              .map(function (it) { return it.getAsFile(); })
              .filter(Boolean);
            if (imgFiles.length) {
              ev.preventDefault();
              self.handleWriteImageFiles(imgFiles);
              return;
            }
            const plain = ev.clipboardData ? ev.clipboardData.getData('text/plain') : '';
            if (plain && looksLikeStructuredMarkdown(plain) && typeof UI !== 'undefined' && UI.renderMarkdown) {
              ev.preventDefault();
              const rendered = UI.renderMarkdown(plain);
              try {
                document.execCommand('insertHTML', false, rendered);
              } catch (_) {
                ed.innerHTML += rendered;
              }
              self.syncLiveEditorToDraft();
            }
          });

          ed.addEventListener('mouseup', function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover')) return;
            setTimeout(function () {
              const selObj = window.getSelection ? window.getSelection() : null;
              const txt = selObj ? String(selObj.toString() || '').trim() : '';
              if (txt.length >= 2 && selObj.rangeCount > 0 && ed.contains(selObj.anchorNode)) {
                const r = selObj.getRangeAt(0);
                const rects = r.getClientRects ? Array.from(r.getClientRects()).filter(function (rc) { return rc.width > 0 || rc.height > 0; }) : [];
                const lastR = rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
                const br = r.getBoundingClientRect();
                self.selectedPassage = txt.slice(0, 2000);
                self.selectionRect = { left: lastR.left, right: lastR.right, endX: lastR.right, top: br.top, bottom: lastR.bottom };
                self.applyPersistentSelectionHighlight(r);
                self.syncSelectionPopoverDom();
              } else if (self.selectedPassage) {
                self.selectedPassage = '';
                self.selectionRect = null;
                self.syncSelectionPopoverDom();
              }
            }, 10);
          });
        }
        this.applyReadZoom();
        this.restoreScrollState();
      } else if (activeRead) {
        const renderedBody = activeRead.isPdf
          ? '<div id="rwPdfPagesContainer" class="rw-pdf-pages-stack"></div>'
          : ((activeRead.kind === 'md' || activeRead.kind === 'html') && activeRead.html
            ? '<div id="rwReadContentArea" class="rw-read-content ' + (activeRead.kind === 'md' ? 'md-content' : 'doc-rich-block') + '">' + activeRead.html + '</div>'
            : '<div id="rwReadContentArea" class="rw-read-content">' + esc(activeRead.text) + '</div>');

        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="rw-read-prose-wrap">' +
              '<div class="rw-read-doc-title">' + esc(activeRead.name) + '</div>' +
              renderedBody +
            '</div>' +
          '</div>';

        if (activeRead.isPdf) {
          this.renderPdfPagesInto(document.getElementById('rwPdfPagesContainer'), activeRead);
        } else {
          this.applyReadZoom();
          this.restoreScrollState();
        }

        const scroller = document.getElementById('usMainScroll');
        if (scroller) {
          scroller.addEventListener('mouseup', function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover, #rwFloatingAnswerBubble')) return;
            setTimeout(function () {
              const selObj = window.getSelection ? window.getSelection() : null;
              const sel = selObj ? String(selObj.toString() || '').trim() : '';
              if (sel && sel.length >= 1) {
                let rect = null;
                let activeRange = null;
                try {
                  if (selObj.rangeCount > 0) {
                    activeRange = selObj.getRangeAt(0);
                    const rects = activeRange.getClientRects ? Array.from(activeRange.getClientRects()).filter(function (rc) { return rc.width > 0 || rc.height > 0; }) : [];
                    const lastR = rects.length ? rects[rects.length - 1] : activeRange.getBoundingClientRect();
                    const br = activeRange.getBoundingClientRect();
                    if (lastR) rect = { left: lastR.left, right: lastR.right, endX: lastR.right, top: br ? br.top : lastR.top, bottom: lastR.bottom };
                  }
                } catch (_) {}
                self.selectedPassage = sel.slice(0, 2000);
                self.selectionRect = rect;
                if (activeRange) self.applyPersistentSelectionHighlight(activeRange);
                self.syncSelectionPopoverDom();
              } else if (self.selectedPassage) {
                self.selectedPassage = '';
                self.selectionRect = null;
                self.syncSelectionPopoverDom();
              }
            }, 10);
          });
        }
      } else {
        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="rw-read-prose-wrap" style="align-items:center;text-align:center;padding:72px 16px;">' +
              '<h3 style="font-size:20px;font-weight:700;color:var(--text-primary);">Minimalist Reading & Writing Studio</h3>' +
              '<p style="font-size:14.5px;color:var(--text-secondary);max-width:46ch;">Distraction-free canvas. Press <strong>Cmd/Ctrl + /</strong> anytime to talk with Ayn.</p>' +
              '<div style="display:flex;gap:10px;margin-top:10px;">' +
                '<button type="button" id="usEmptyAddDocBtn" class="btn-primary">+ Add Document</button>' +
                '<button type="button" id="usEmptyNewDocBtn" class="btn-ghost">+ New Document</button>' +
              '</div>' +
            '</div>' +
          '</div>';
        const eAdd = document.getElementById('usEmptyAddDocBtn');
        if (eAdd) eAdd.addEventListener('click', function () { document.getElementById('rwStudioDocInput').click(); });
        const eNew = document.getElementById('usEmptyNewDocBtn');
        if (eNew) eNew.addEventListener('click', function () { self.createNewWriteDoc(); });
      }
    },

    render: function () {
      this.syncTaskIsland();
      this.updateHeaderMeta();
      this.renderSidebarDom();
      this.renderMainPaneDom();
      this.syncSelectionPopoverDom();
      this.syncFloatingBubbleDom();
    }
  };

  globalScope.UnifiedStudio = UnifiedStudio;
  globalScope.ReadingWritingStudio = UnifiedStudio;
})(typeof window !== 'undefined' ? window : globalThis);
