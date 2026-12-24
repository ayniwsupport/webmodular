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
  function isWritingStudioEnabled() {
    return !!(typeof window !== 'undefined' && window.AYN_ENABLE_WRITING_STUDIO === true);
  }

  function _usLang7() {
    const raw = String(
      (typeof getLangCode === 'function' ? getLangCode() : '') ||
      (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) ||
      'en'
    ).toLowerCase();
    if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0 || raw.indexOf('zh-hant') === 0) return 'zh-TW';
    if (raw.indexOf('zh') === 0) return 'zh-CN';
    if (raw.indexOf('ja') === 0) return 'ja';
    if (raw.indexOf('ko') === 0) return 'ko';
    if (raw.indexOf('fr') === 0) return 'fr';
    if (raw.indexOf('es') === 0) return 'es';
    return 'en';
  }

  function _usTr7(map) {
    return (map && map[_usLang7()]) || (map && map['en']) || '';
  }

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

  function compressImageFileToDataUrl(file) {
    return new Promise(function (resolve) {
      if (!file) return resolve('');
      const mime = String(file.type || '').toLowerCase();
      const reader = new FileReader();
      reader.onerror = function () { resolve(''); };
      reader.onload = function () {
        const origUrl = String(reader.result || '');
        if (!origUrl) return resolve('');
        // Preserve SVG vectors and animated GIFs untouched
        if (mime === 'image/svg+xml' || mime === 'image/gif') return resolve(origUrl);

        const img = new Image();
        img.onerror = function () { resolve(origUrl); };
        img.onload = function () {
          try {
            const w = img.naturalWidth || img.width || 0;
            const h = img.naturalHeight || img.height || 0;
            if (!w || !h) return resolve(origUrl);
            const MAX_DIM = 1600;
            // Skip re-encoding if already small enough in both dimensions and file size (< 140 KB)
            if (w <= MAX_DIM && h <= MAX_DIM && file.size > 0 && file.size <= 140 * 1024) {
              return resolve(origUrl);
            }
            const scale = Math.min(1, MAX_DIM / Math.max(w, h));
            const tw = Math.max(1, Math.round(w * scale));
            const th = Math.max(1, Math.round(h * scale));
            const canvas = document.createElement('canvas');
            canvas.width = tw;
            canvas.height = th;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(origUrl);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, tw, th);

            let outUrl = '';
            try {
              const webpUrl = canvas.toDataURL('image/webp', 0.85);
              if (webpUrl && webpUrl.indexOf('data:image/webp') === 0) outUrl = webpUrl;
            } catch (_) {}
            if (!outUrl) {
              // Fill white background before JPEG fallback if source might have alpha
              if (mime === 'image/png') {
                ctx.globalCompositeOperation = 'destination-over';
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, tw, th);
              }
              outUrl = canvas.toDataURL('image/jpeg', 0.86);
            }
            if (outUrl && outUrl.length < origUrl.length) {
              resolve(outUrl);
            } else {
              resolve(origUrl);
            }
          } catch (_) {
            resolve(origUrl);
          }
        };
        img.src = origUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function buildInlineImgFigureHtml(src, rawAlt, isWide) {
    const cleanAlt = String(rawAlt || 'image').replace(/\|wide$/i, '').replace(/[\[\]]/g, '').trim() || 'image';
    const esc = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml.bind(UI) : function (s) { return String(s || ''); };
    const wideCls = isWide ? ' is-wide' : '';
    const sizeLabel = isWide ? tr('usImgStandard', 'Fit') : tr('usImgWide', 'Full');
    const sizeTitle = isWide ? tr('usImgToStandardTitle', 'Standard width') : tr('usImgToWideTitle', 'Full width');
    return (
      '<figure class="us-inline-img-figure' + wideCls + '" contenteditable="false">' +
        '<img src="' + esc(src) + '" alt="' + esc(cleanAlt) + '" loading="lazy" />' +
        '<div class="us-inline-img-tools">' +
          '<button type="button" class="us-inline-img-btn us-inline-img-size" title="' + sizeTitle + '">' + sizeLabel + '</button>' +
          '<button type="button" class="us-inline-img-btn us-inline-img-del" title="' + esc(tr('usImgRemoveTitle', 'Remove image')) + '">×</button>' +
        '</div>' +
      '</figure>'
    );
  }

  function findAncestorTag(node, root, tagNames) {
    const tags = Array.isArray(tagNames) ? tagNames : [tagNames];
    let cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur !== root && cur !== document.body) {
      if (cur.nodeType === 1 && tags.indexOf(cur.tagName.toUpperCase()) !== -1) {
        return cur;
      }
      cur = cur.parentNode;
    }
    return null;
  }

  function placeCaretInNode(el, atEnd) {
    if (!el || !window.getSelection) return;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(!atEnd);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}
  }

  function unwrapBlockToParagraph(blockEl, caretMode) {
    if (!blockEl || !blockEl.parentNode) return null;
    const parent = blockEl.parentNode;
    const hasBlockChildren = Array.from(blockEl.children).some(function (ch) {
      return /^(P|DIV|BLOCKQUOTE|H[1-6]|UL|OL)$/.test(ch.tagName);
    });
    let firstOut = null;
    let lastOut = null;
    if (hasBlockChildren) {
      const nodes = Array.from(blockEl.childNodes);
      nodes.forEach(function (n) {
        if (n.nodeType === 3) {
          if (!String(n.nodeValue || '').trim()) return;
          const p = document.createElement('p');
          p.textContent = n.nodeValue;
          parent.insertBefore(p, blockEl);
          if (!firstOut) firstOut = p;
          lastOut = p;
        } else if (n.nodeType === 1) {
          const p = document.createElement('p');
          p.innerHTML = n.innerHTML || '<br>';
          parent.insertBefore(p, blockEl);
          if (!firstOut) firstOut = p;
          lastOut = p;
        }
      });
    } else {
      const p = document.createElement('p');
      p.innerHTML = blockEl.innerHTML || '<br>';
      parent.insertBefore(p, blockEl);
      firstOut = p;
      lastOut = p;
    }
    if (!firstOut) {
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      parent.insertBefore(p, blockEl);
      firstOut = p;
      lastOut = p;
    }
    parent.removeChild(blockEl);
    if (caretMode === 'start') placeCaretInNode(firstOut, false);
    else if (caretMode === 'end') placeCaretInNode(lastOut, true);
    return firstOut;
  }

  function exitBlockquoteToNewParagraph(bqEl, emptyChildEl) {
    if (!bqEl || !bqEl.parentNode) return;
    if (emptyChildEl && emptyChildEl.parentNode === bqEl) {
      bqEl.removeChild(emptyChildEl);
    }
    // Trim trailing <br> nodes left by the first Enter
    while (bqEl.lastChild && bqEl.lastChild.nodeName === 'BR') {
      bqEl.removeChild(bqEl.lastChild);
    }
    const p = document.createElement('p');
    p.innerHTML = '<br>';
    if (bqEl.nextSibling) {
      bqEl.parentNode.insertBefore(p, bqEl.nextSibling);
    } else {
      bqEl.parentNode.appendChild(p);
    }
    // If blockquote became completely empty, remove it
    if (!String(bqEl.textContent || '').trim() && !bqEl.querySelector('img')) {
      bqEl.parentNode.removeChild(bqEl);
    }
    placeCaretInNode(p, false);
  }

  function isCaretAtStartOf(el, range) {
    if (!el || !range || !range.collapsed) return false;
    try {
      const pre = document.createRange();
      pre.selectNodeContents(el);
      pre.setEnd(range.startContainer, range.startOffset);
      return pre.toString().length === 0;
    } catch (_) {
      return false;
    }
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
      } else if (tag === 'pre' || (node.classList && node.classList.contains('md-code-block'))) {
        const codeEl = tag === 'pre' ? node : (node.querySelector('pre code') || node.querySelector('pre'));
        const langEl = node.querySelector ? node.querySelector('.md-code-lang') : null;
        const lang = langEl ? String(langEl.textContent || '').trim().toLowerCase() : '';
        const code = codeEl ? (codeEl.textContent || '') : '';
        blocks.push('```' + (lang && lang !== 'code' ? lang : '') + '\n' + code.replace(/\n$/, '') + '\n```');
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
          const baseAlt = String(img.getAttribute('alt') || 'image').replace(/\|wide$/i, '').replace(/[\[\]]/g, '').trim() || 'image';
          const isWide = tag === 'figure' && node.classList && node.classList.contains('is-wide');
          const alt = isWide ? (baseAlt + '|wide') : baseAlt;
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
    savedSelectionRange: null,
    floatingReply: '',
    floatingPending: false,
    floatingReqId: 0,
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
              '<span class="us-brand-mark ayn-pure-mark" aria-hidden="true" title="Ayuni">' +
                '<svg width="22" height="22" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M 34.54 45.11 A 32.0 33.0 0 0 1 93.46 45.11" stroke="currentColor" stroke-width="5.5" stroke-linecap="round"/><ellipse cx="51.0" cy="71.0" rx="4.5" ry="8.0" transform="rotate(-14.0 51.0 71.0)" fill="currentColor"/><ellipse cx="77.0" cy="71.0" rx="4.5" ry="8.0" transform="rotate(14.0 77.0 71.0)" fill="currentColor"/></svg>' +
              '</span>' +
              '<div id="usReaderTabsBar" class="us-reader-tabs"></div>' +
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
              '<button type="button" id="usCmdTriggerBtn" class="btn-ghost us-cmd-trigger-btn" title="' + tr('usAskAynShortcut', 'Ask Ayuni (Cmd+/ or Ctrl+/)') + '">' +
                '<span>⌘/</span>' +
                '<span id="usCmdQuoteBadge" class="us-cmd-quote-badge hidden">0</span>' +
              '</button>' +
              '<button type="button" id="rwStudioCloseBtn" class="os-icon-btn us-exit-btn" data-tip="' + (/^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh')) ? '返回对话' : 'Back to Chat') + '" data-tip-align="right" aria-label="Back to Chat">' +
                '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
              '</button>' +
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
          const ovFs = document.getElementById('rwStudioOverlay');
          if (ovFs && ovFs.classList.contains('is-reader-fullscreen')) { ovFs.classList.remove('is-reader-fullscreen'); self.updateHeaderMeta(); return; }
          if (self.closeImageLightbox && self.closeImageLightbox()) return;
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

    syncSessionDocs: function () {
      const self = this;
      const pushEntry = function (cd) {
        if (!cd || !cd.id) return;
        if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(cd.id))) return;
        const existingDoc = self.docs.find(function (d) { return d.id === cd.id; });
        if (existingDoc) {
          if (!existingDoc.text && cd.text) existingDoc.text = cd.text;
          if (!existingDoc.html && (cd.html || (cd.info && (cd.info.mdHtml || cd.info.html)))) {
            existingDoc.html = cd.html || (cd.info && (cd.info.mdHtml || cd.info.html)) || '';
          }
          if (!existingDoc.sourceUrl && (cd.sourceUrl || (cd.info && cd.info.sourceUrl))) {
            existingDoc.sourceUrl = String(cd.sourceUrl || (cd.info && cd.info.sourceUrl) || '');
          }
          return;
        }
        const fName = cd.fileName || cd.name || 'Imported Document';
        const isPdf = !!(cd.isPdf || (cd.file && (/\.pdf$/i.test(cd.file.name || '') || cd.file.type === 'application/pdf')));
        const kind = cd.kind || (isPdf ? 'pdf' : ((cd.info && cd.info.isMd) ? 'md' : ((cd.info && (cd.info.isDocx || cd.info.isSheet)) ? 'html' : 'text')));
        let htmlContent = cd.html || (cd.info && (cd.info.mdHtml || cd.info.html)) || '';
        if (!htmlContent && kind === 'md' && cd.text && typeof UI !== 'undefined' && UI.renderMarkdown) {
          htmlContent = UI.renderMarkdown(cd.text);
        }
        const isUploadedFlag = typeof cd.isUploaded === 'boolean'
          ? cd.isUploaded
          : !(/^(memdoc_|task_|briefing_)/.test(String(cd.id || '')) || cd.source === 'memory' || cd.source === 'task' || cd.source === 'briefing');
        self.docs.unshift({
          id: cd.id,
          type: 'read',
          name: fName,
          file: isPdf ? (cd.file || null) : null,
          isPdf: !!(isPdf && cd.file),
          isUploaded: isUploadedFlag,
          source: String(cd.source || (isUploadedFlag ? 'upload' : 'internal')),
          sourceUrl: String(cd.sourceUrl || (cd.info && cd.info.sourceUrl) || ''),
          text: cd.text || '',
          html: htmlContent,
          kind: (isPdf && !cd.file) ? 'text' : kind,
          scrollTop: 0
        });
      };
      if (typeof SessionDocStore !== 'undefined' && SessionDocStore.getAll) {
        SessionDocStore.getAll().forEach(pushEntry);
      }
      if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.docsById) {
        Object.keys(WorkModePdfReader.docsById).forEach(function (k) { pushEntry(WorkModePdfReader.docsById[k]); });
      }
      if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.currentDoc) {
        pushEntry(WorkModePdfReader.currentDoc);
      }
    },

    openDocById: function (docId) {
      if (typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.isPurged && ArchivedDocStore.isPurged(String(docId || ''))) {
        if (typeof UI !== 'undefined' && UI.toast) {
          UI.toast(/^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh')) ? '该文档已被彻底删除' : 'This document was permanently deleted', 'warn');
        }
        return;
      }
      this.mount();
      this.syncSessionDocs();
      const target = this.docs.find(function (d) { return d.id === docId; });
      if (target) {
        this.activeItemType = 'read';
        this.activeItemId = target.id;
      } else if (this.docs.length) {
        this.activeItemType = 'read';
        this.activeItemId = this.docs[0].id;
      }
      this.open('read');
    },

    open: function (modeHint) {
      this.mount();
      this.drafts = loadDrafts();
      this.syncSessionDocs();

      const _writingOn = isWritingStudioEnabled();
      if (!_writingOn && this.activeItemType === 'write') {
        this.activeItemType = 'read';
        this.activeItemId = this.docs.length ? this.docs[0].id : '';
      }
      if (!this.activeItemId) {
        if (_writingOn && modeHint === 'write' && this.drafts.length) {
          this.activeItemType = 'write';
          this.activeItemId = this.drafts[0].id;
        } else if (this.docs.length) {
          this.activeItemType = 'read';
          this.activeItemId = this.docs[0].id;
        } else if (_writingOn && this.drafts.length) {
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
      if (typeof UI !== 'undefined' && typeof UI.syncOsNavActive === 'function') {
        UI.syncOsNavActive('reader');
      }
    },

    close: function () {
      this.saveScrollState();
      this.closeCommandBar();
      if (typeof this.closeReaderAskPopover === 'function') this.closeReaderAskPopover();
      this.clearPersistentSelectionHighlight();
      const el = document.getElementById('rwStudioOverlay');
      if (el) { el.classList.remove('is-reader-fullscreen'); el.classList.add('hidden'); }
      const stageMainEl = document.querySelector('main.main-stage');
      if (stageMainEl) stageMainEl.classList.remove('hidden');
      const footerBarEl = document.getElementById('complianceFooterBar');
      if (footerBarEl) footerBarEl.classList.remove('hidden');
      if (typeof UI !== 'undefined' && typeof UI.syncOsNavActive === 'function') {
        UI.syncOsNavActive('assistant');
      }
      this.selectedPassage = '';
      this.selectionRect = null;
      this.savedSelectionRange = null;
      if (!this.floatingPending) {
        this.floatingReply = '';
      }
      this.closeImageLightbox();
      this.syncOutlineRailDom();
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
      if (cmdBtn) cmdBtn.title = tr('usAskAynShortcut', 'Ask Ayuni (Cmd+/ or Ctrl+/)');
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
      if (!isWritingStudioEnabled()) return;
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

    importRemoteMdDoc: function (remoteDoc) {
      if (!remoteDoc || !remoteDoc.text) return null;
      this.saveScrollState();
      const docObj = {
        id: 'rmddoc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        type: 'read',
        name: remoteDoc.fileName || 'remote.md',
        fileName: remoteDoc.fileName || 'remote.md',
        file: null,
        isPdf: false,
        text: remoteDoc.text,
        html: remoteDoc.mdHtml || ((typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(remoteDoc.text) : ''),
        kind: 'md',
        source: 'remote_md',
        sourceUrl: remoteDoc.sourceUrl || '',
        isUploaded: true,
        info: Object.assign({ isMd: true, isTxt: true, isRemote: true, sourceUrl: remoteDoc.sourceUrl || '', mdHtml: remoteDoc.mdHtml || '' }, remoteDoc.info || {}),
        scrollTop: 0
      };
      this.docs.unshift(docObj);
      this.activeItemType = 'read';
      this.activeItemId = docObj.id;
      if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add) {
        SessionDocStore.add(docObj);
      }
      if (typeof WorkModePdfReader !== 'undefined') {
        if (WorkModePdfReader.docsById) WorkModePdfReader.docsById[docObj.id] = docObj;
        WorkModePdfReader.currentDoc = docObj;
      }
      if (typeof AppState !== 'undefined' && typeof Store !== 'undefined' && docObj.text) {
        const nowTs = Date.now();
        AppState.turns = (AppState.turns || []).concat([{
          role: 'user',
          type: 'pdf_upload',
          pdfDocId: docObj.id,
          pdfFileName: docObj.fileName,
          pdfChars: docObj.text.length,
          sourceUrl: docObj.sourceUrl,
          text: 'Markdown: ' + docObj.fileName + ' (' + docObj.text.length + ' chars)',
          at: nowTs
        }]);
        Store.saveTurns(AppState.turns);
        AppState.lastTurnAt = nowTs;
        if (AppState.sessionInputMode !== 'text' && AppState.sessionInputMode !== 'voice' && Store.hasActiveApiKey && Store.hasActiveApiKey()) {
          AppState.sessionInputMode = 'text';
          AppState.textMode = true;
          if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
        }
        if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
        if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
      }
      this.render();
      if (typeof UI !== 'undefined' && UI.toast) {
        UI.toast(
          /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'))
            ? ('已导入远程 Markdown「' + docObj.name + '」')
            : ('Imported remote Markdown "' + docObj.name + '"'),
          'success'
        );
      }
      return docObj;
    },

    refreshRemoteMdDoc: async function (docId) {
      const target = this.docs.find(function (d) { return d.id === docId; });
      if (!target || !target.sourceUrl || typeof RemoteMdService === 'undefined' || !RemoteMdService.fetchMarkdown) return;
      const btn = document.getElementById('rwRemoteRefreshBtn');
      if (btn) btn.disabled = true;
      try {
        const fresh = await RemoteMdService.fetchMarkdown(target.sourceUrl);
        target.text = fresh.text;
        target.html = fresh.mdHtml || ((typeof UI !== 'undefined' && UI.renderMarkdown) ? UI.renderMarkdown(fresh.text) : '');
        target.info = Object.assign({}, target.info || {}, fresh.info || {});
        if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add) {
          SessionDocStore.add(target);
        }
        if (typeof WorkModePdfReader !== 'undefined' && WorkModePdfReader.docsById && WorkModePdfReader.docsById[target.id]) {
          WorkModePdfReader.docsById[target.id].text = target.text;
          WorkModePdfReader.docsById[target.id].info = target.info;
        }
        this.renderMainPaneDom();
        this.updateHeaderMeta();
        if (typeof UI !== 'undefined' && UI.toast) {
          UI.toast(
            /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'))
              ? '已刷新远程 Markdown 内容'
              : 'Remote Markdown refreshed',
            'success'
          );
        }
      } catch (err) {
        if (typeof UI !== 'undefined' && UI.toast) {
          UI.toast(err && err.message ? err.message : String(err), 'error');
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    },

    openAddDocMenu: function (anchorEl) {
      const self = this;
      if (typeof RemoteMdService !== 'undefined' && typeof RemoteMdService.openUploadChoicePopover === 'function') {
        RemoteMdService.openUploadChoicePopover(anchorEl, {
          onLocal: function () {
            const inp = document.getElementById('rwStudioDocInput');
            if (inp) inp.click();
          },
          onRemote: function () {
            RemoteMdService.openImportModal({
              onLoaded: function (remoteDoc) {
                self.importRemoteMdDoc(remoteDoc);
              }
            });
          }
        });
      } else {
        const inp = document.getElementById('rwStudioDocInput');
        if (inp) inp.click();
      }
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
            fileName: fName,
            file: isPdf ? file : null,
            isPdf: isPdf,
            text: text,
            html: html,
            kind: kind,
            source: 'upload',
            isUploaded: true,
            info: { isMd: isMd, isTxt: isTxt, isDocx: isDocx, isSheet: isSheet, mdHtml: isMd ? html : '', html: !isMd ? html : '' },
            scrollTop: 0
          };
          this.docs.unshift(docObj);
          this.activeItemType = 'read';
          this.activeItemId = docObj.id;
          if (typeof SessionDocStore !== 'undefined' && SessionDocStore.add && text) {
            SessionDocStore.add(docObj);
          }
          if (typeof WorkModePdfReader !== 'undefined') {
            if (WorkModePdfReader.docsById) WorkModePdfReader.docsById[docObj.id] = docObj;
            WorkModePdfReader.currentDoc = docObj;
          }
          if (typeof AppState !== 'undefined' && typeof Store !== 'undefined' && text) {
            const nowTs = Date.now();
            const kindLbl = isMd ? 'Markdown' : (isPdf ? 'PDF' : (isDocx ? 'Word' : (isSheet ? 'Sheet' : 'Text')));
            AppState.turns = (AppState.turns || []).concat([{
              role: 'user',
              type: 'pdf_upload',
              pdfDocId: docObj.id,
              pdfFileName: fName,
              pdfChars: text.length,
              text: kindLbl + ': ' + fName + ' (' + text.length + ' chars)',
              at: nowTs
            }]);
            Store.saveTurns(AppState.turns);
            AppState.lastTurnAt = nowTs;
            if (AppState.sessionInputMode !== 'text' && AppState.sessionInputMode !== 'voice' && Store.hasActiveApiKey && Store.hasActiveApiKey()) {
              AppState.sessionInputMode = 'text';
              AppState.textMode = true;
              if (typeof UI !== 'undefined' && UI.renderStateUI) UI.renderStateUI();
            }
            if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
          }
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

    getReadWidthMode: function () {
      if (this.readWidthMode) return this.readWidthMode;
      let saved = 'default';
      try {
        const v = window.localStorage.getItem('ayn_reader_width_v2');
        if (v === 'default' || v === 'wide' || v === 'full' || v === 'narrow') saved = v;
      } catch (_) {}
      this.readWidthMode = saved;
      return saved;
    },

    applyReadWidth: function () {
      const mode = this.getReadWidthMode();
      const ov = document.getElementById('rwStudioOverlay');
      if (ov) ov.setAttribute('data-read-width', mode);
      const map = { default: '74ch', narrow: '60ch', wide: '1080px', full: '100%' };
      const targetMaxW = map[mode] || '74ch';
      document.querySelectorAll('#rwStudioOverlay .rw-read-prose-wrap, #rwStudioOverlay .us-write-canvas').forEach(function (el) {
        el.style.maxWidth = targetMaxW;
      });
    },

    applyReadZoom: function () {
      this.applyReadWidth();
      const pct = Math.max(60, Math.min(200, this.scalePercent || 100));
      const factor = pct / 100;
      const pctLabel = document.getElementById('rwZoomPctLabel');
      if (pctLabel) pctLabel.textContent = pct + '%';
      const contentEl = document.getElementById('rwReadContentArea');
      if (contentEl) contentEl.style.fontSize = (17 * factor).toFixed(2) + 'px';
      const liveEd = document.getElementById('usLiveEditor');
      if (liveEd) liveEd.style.fontSize = (16 * factor).toFixed(2) + 'px';
      const archivedEd = document.getElementById('usArchivedBody');
      if (archivedEd) archivedEd.style.fontSize = (16 * factor).toFixed(2) + 'px';
      const titleInp = document.getElementById('usDraftTitleInput');
      if (titleInp) titleInp.style.fontSize = (29 * factor).toFixed(2) + 'px';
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
        compressImageFileToDataUrl(file).then(function (dataUrl) {
          if (!dataUrl) return;
          const figHtml = buildInlineImgFigureHtml(dataUrl, file.name || 'image', false) + '<p><br></p>';
          ed.focus();
          let ok = false;
          try { ok = document.execCommand('insertHTML', false, figHtml); } catch (_) {}
          if (!ok) ed.insertAdjacentHTML('beforeend', figHtml);
          self.syncLiveEditorToDraft();
        });
      });
    },

    decorateWriteEditorImages: function (ed) {
      if (!ed) return;
      const imgs = Array.from(ed.querySelectorAll('img'));
      imgs.forEach(function (img) {
        if (img.closest('.us-inline-img-figure')) return;
        const src = img.getAttribute('src') || '';
        if (!src) return;
        const rawAlt = String(img.getAttribute('alt') || 'image');
        const isWide = /\|wide$/i.test(rawAlt);
        const tmp = document.createElement('div');
        tmp.innerHTML = buildInlineImgFigureHtml(src, rawAlt, isWide);
        const fig = tmp.firstElementChild;
        if (!fig) return;
        const parent = img.parentElement;
        if (parent && parent.tagName === 'P' && parent.childNodes.length === 1) {
          parent.replaceWith(fig);
        } else {
          img.replaceWith(fig);
        }
      });
    },

    openImageLightbox: function (src, altText) {
      if (!src) return;
      const self = this;
      this.closeImageLightbox();
      const box = document.createElement('div');
      box.id = 'usImgLightbox';
      box.className = 'us-img-lightbox';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      const cleanAlt = String(altText || '').replace(/\|wide$/i, '').trim();
      box.innerHTML =
        '<button type="button" class="us-img-lightbox-close" aria-label="' + UI.escapeHtml(tr('usImgCloseLightbox', 'Close')) + '">×</button>' +
        '<div class="us-img-lightbox-stage">' +
          '<img src="' + UI.escapeHtml(src) + '" alt="' + UI.escapeHtml(cleanAlt) + '" />' +
          (cleanAlt && cleanAlt !== 'image' ? '<div class="us-img-lightbox-cap">' + UI.escapeHtml(cleanAlt) + '</div>' : '') +
        '</div>';
      box.addEventListener('click', function (ev) {
        if (ev.target === box || ev.target.closest('.us-img-lightbox-close') || ev.target.tagName === 'IMG') {
          self.closeImageLightbox();
        }
      });
      document.body.appendChild(box);
    },

    closeImageLightbox: function () {
      const box = document.getElementById('usImgLightbox');
      if (box) {
        box.remove();
        return true;
      }
      return false;
    },

    buildReadingDocContext: function (docObj, questionText) {
      if (!docObj || !docObj.text) return '';
      const full = String(docObj.text || '').trim();
      if (!full) return '';
      const MAX_FULL_CHARS = 60000;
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
      const plainLen = (ed.textContent || '').replace(/\s+/g, '').length;
      const mins = Math.max(1, Math.ceil(plainLen / 400));
      const countEl = document.getElementById('rwStudioWordCount');
      if (countEl) {
        countEl.innerHTML = '<span class="us-save-dot" aria-hidden="true"></span>' +
          UI.escapeHtml(tr('usCharsCount', '{n} chars', { n: plainLen }) + ' · ' + mins + 'm');
      }
      this.syncOutlineRailDom();
    },

    syncOutlineRailDom: function () {
      const body = document.getElementById('rwStudioBody');
      const existing = document.getElementById('usOutlineRail');
      const overlay = document.getElementById('rwStudioOverlay');
      if (!body || !overlay || overlay.classList.contains('hidden')) {
        if (existing) existing.remove();
        return;
      }
      const rootEl = document.getElementById('usLiveEditor') || document.getElementById('usArchivedBody') || document.getElementById('rwReadContentArea');
      const headings = rootEl ? Array.from(rootEl.querySelectorAll('h1, h2, h3')) : [];
      if (headings.length < 2) {
        if (existing) existing.remove();
        return;
      }
      let rail = existing;
      if (!rail) {
        rail = document.createElement('nav');
        rail.id = 'usOutlineRail';
        rail.className = 'us-outline-rail';
        rail.setAttribute('aria-label', 'Document Outline');
        body.appendChild(rail);
      }
      rail.innerHTML = '';
      headings.slice(0, 18).forEach(function (h, idx) {
        const tag = (h.tagName || 'H2').toLowerCase();
        const label = String(h.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 36) || ('Section ' + (idx + 1));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'us-outline-item is-' + tag;
        btn.innerHTML = '<span class="us-outline-label">' + UI.escapeHtml(label) + '</span><span class="us-outline-tick"></span>';
        btn.addEventListener('click', function () {
          h.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
        rail.appendChild(btn);
      });
    },

    // Unified Spotlight Command Bar (Cmd/Ctrl + /) — Purely for conversation -> bubble reply
    openCommandBar: function () {
      const legacy = document.getElementById('usInlineCmdBar');
      if (legacy) legacy.remove();
      this.cmdBarOpen = true;
      this.openReaderAskPopover(this.selectionRect || null, true);
    },

    closeCommandBar: function () {
      this.cmdBarOpen = false;
      const legacy = document.getElementById('usInlineCmdBar');
      if (legacy) legacy.remove();
      this.closeReaderAskPopover();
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
        const liveEdForState = document.getElementById('usLiveEditor');
        const selNode = (this.savedSelectionRange && this.savedSelectionRange.commonAncestorContainer)
          || (window.getSelection && window.getSelection().anchorNode) || null;
        const activeH2 = !!(liveEdForState && selNode && findAncestorTag(selNode, liveEdForState, 'H2'));
        const activeBold = !!(liveEdForState && selNode && findAncestorTag(selNode, liveEdForState, ['B', 'STRONG']));
        const activeUl = !!(liveEdForState && selNode && findAncestorTag(selNode, liveEdForState, 'UL'));
        const activeQuote = !!(liveEdForState && selNode && findAncestorTag(selNode, liveEdForState, 'BLOCKQUOTE'));
        popEl.innerHTML =
          '<div class="us-sel-pill-group">' +
            '<button type="button" class="us-sel-fmt-btn' + (activeH2 ? ' is-active' : '') + '" data-us-fmt="h2" title="' + tr('usFmtH2Title', 'Heading 2') + '">H2</button>' +
            '<button type="button" class="us-sel-fmt-btn' + (activeBold ? ' is-active' : '') + '" data-us-fmt="bold" title="' + tr('usFmtBoldTitle', 'Bold (Cmd/Ctrl+B)') + '"><b>B</b></button>' +
            '<button type="button" class="us-sel-fmt-btn' + (activeUl ? ' is-active' : '') + '" data-us-fmt="ul" title="' + tr('usFmtUlTitle', 'Bullet List') + '">•</button>' +
            '<button type="button" class="us-sel-fmt-btn' + (activeQuote ? ' is-active' : '') + '" data-us-fmt="quote" title="' + tr('usFmtQuoteTitle', 'Quote') + '">❝</button>' +
            '<span class="us-sel-sep" aria-hidden="true"></span>' +
            '<button type="button" id="usSelAskBtn" class="rw-mini-sel-btn" title="' + tr('usSelAskTitle', 'Discuss this selection with Ayuni') + '"><span>' + tr('usSelAsk', 'Ask') + '</span></button>' +
            '<button type="button" id="usSelFormatBtn" class="rw-mini-sel-btn is-secondary" title="' + tr('usSelFormatTitle', 'Format into readable Markdown in bubble') + '"><span>' + tr('usSelFormat', 'Format') + '</span></button>' +
          '</div>';
      } else {
        const isZhSel = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
        const expTip = isZhSel ? '解读' : tr('usSelExplain', 'Explain');
        const askTip = isZhSel ? '交流' : 'Discuss';
        popEl.innerHTML =
          '<div class="us-sel-pill-group">' +
            '<button type="button" id="rwPopExplainBtn" class="rw-mini-sel-btn is-icon-only" data-tip="' + expTip + '" data-tip-pos="top" aria-label="' + expTip + '">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>' +
            '</button>' +
            '<button type="button" id="rwPopAskBtn" class="rw-mini-sel-btn is-secondary is-icon-only" data-tip="' + askTip + '" data-tip-pos="top" aria-label="' + askTip + '">' +
              '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
            '</button>' +
          '</div>';
      }

      // Compute coordinates relative to `#usMainScroll` content with smart viewport avoidance
      const scRect = scroller.getBoundingClientRect();
      const r = this.selectionRect;
      popEl.style.visibility = 'hidden';
      popEl.style.left = '0px';
      popEl.style.top = '0px';
      const pillW = Math.max(120, Math.round(popEl.offsetWidth || 148));
      const pillH = Math.max(28, Math.round(popEl.offsetHeight || 34));
      const gap = 10;

      const selLeft = r.left - scRect.left + scroller.scrollLeft;
      const selRight = (typeof r.right === 'number' && r.right >= r.left ? r.right : r.left) - scRect.left + scroller.scrollLeft;
      const selCenterX = (selLeft + selRight) * 0.5;
      const relTop = r.top - scRect.top + scroller.scrollTop;
      const relBottom = r.bottom - scRect.top + scroller.scrollTop;

      const maxLeft = Math.max(12, scroller.clientWidth - pillW - 12);
      const left = Math.max(12, Math.min(maxLeft, Math.round(selCenterX - pillW * 0.5)));

      // Prefer above the selection if there is enough room in the visible scroll viewport; otherwise place below
      const visibleTop = scroller.scrollTop + 8;
      const visibleBottom = scroller.scrollTop + scroller.clientHeight - 8;
      const aboveTop = Math.round(relTop - pillH - gap);
      const belowTop = Math.round(relBottom + gap);
      let top = aboveTop;
      if (aboveTop < visibleTop && belowTop + pillH <= visibleBottom) {
        top = belowTop;
      } else if (aboveTop < 8) {
        top = belowTop;
      }

      popEl.style.left = left + 'px';
      popEl.style.top = top + 'px';
      popEl.style.right = 'auto';
      popEl.style.bottom = 'auto';
      popEl.style.visibility = 'visible';

      popEl.querySelectorAll('[data-us-fmt]').forEach(function (fmtEl) {
        fmtEl.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        fmtEl.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const cmd = fmtEl.getAttribute('data-us-fmt');
          const liveEd = document.getElementById('usLiveEditor');
          if (liveEd && typeof liveEd.focus === 'function') {
            try { liveEd.focus({ preventScroll: true }); } catch (_) { liveEd.focus(); }
          }
          if (self.savedSelectionRange && window.getSelection) {
            try {
              const s = window.getSelection();
              s.removeAllRanges();
              s.addRange(self.savedSelectionRange.cloneRange());
            } catch (_) {}
          }
          try {
            const curSel = window.getSelection ? window.getSelection() : null;
            const anchorNode = (curSel && curSel.rangeCount > 0) ? curSel.getRangeAt(0).commonAncestorContainer : null;
            if (cmd === 'bold') {
              document.execCommand('bold');
            } else if (cmd === 'h2') {
              const existingH2 = liveEd && anchorNode ? findAncestorTag(anchorNode, liveEd, 'H2') : null;
              if (existingH2) unwrapBlockToParagraph(existingH2, 'end');
              else document.execCommand('formatBlock', false, '<h2>');
            } else if (cmd === 'quote') {
              const existingBq = liveEd && anchorNode ? findAncestorTag(anchorNode, liveEd, 'BLOCKQUOTE') : null;
              if (existingBq) unwrapBlockToParagraph(existingBq, 'end');
              else document.execCommand('formatBlock', false, '<blockquote>');
            } else if (cmd === 'ul') {
              document.execCommand('insertUnorderedList');
            }
          } catch (_) {}
          self.syncLiveEditorToDraft();
          self.selectedPassage = '';
          self.selectionRect = null;
          self.savedSelectionRange = null;
          self.syncSelectionPopoverDom();
        });
      });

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
          if (passage) {
            const isZhExp = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
            self.sendFloatingQuestion(isZhExp ? '请简要解读这段内容' : 'Briefly explain this excerpt', 'chat');
          }
        });
      }

      const quoteBtn = document.getElementById('rwPopQuoteBtn');
      if (quoteBtn) {
        quoteBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        quoteBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.addCurrentSelectionToAnchoredAsk(false);
        });
      }

      const popAskBtn = document.getElementById('rwPopAskBtn');
      if (popAskBtn) {
        popAskBtn.addEventListener('pointerdown', function (ev) { ev.preventDefault(); });
        popAskBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.addCurrentSelectionToAnchoredAsk(true);
        });
      }
    },

    addCurrentSelectionToAnchoredAsk: function (focusInput) {
      const passage = String(this.selectedPassage || '').trim();
      const anchorRect = this.selectionRect ? Object.assign({}, this.selectionRect) : null;
      if (passage) {
        const activeDoc = this.getActiveReadDoc();
        const activeAr = this.getActiveWriteDoc();
        const normKey = passage.replace(/\s+/g, ' ').trim();
        const exists = (this.quotedContexts || []).some(function (q) {
          return String(q.text || '').replace(/\s+/g, ' ').trim() === normKey;
        });
        if (!exists) {
          this.quotedContexts.push({
            id: 'qt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            sourceName: (activeDoc && activeDoc.name) || (activeAr && activeAr.title) || tr('usDocMeta', 'Doc'),
            text: passage
          });
        }
      }
      this.selectedPassage = '';
      this.selectionRect = null;
      this.syncSelectionPopoverDom();
      this.syncQuoteBadge();
      this.openReaderAskPopover(anchorRect, focusInput !== false);
    },

    closeReaderAskPopover: function () {
      this.cmdBarOpen = false;
      const pop = document.getElementById('rwReaderAskPopover');
      if (pop) pop.remove();
      this._askAnchorRect = null;
    },

    openReaderAskPopover: function (anchorRect, focusInput) {
      const self = this;
      if (anchorRect) this._askAnchorRect = anchorRect;
      const host = document.getElementById('rwStudioOverlay');
      if (!host) return;
      let pop = document.getElementById('rwReaderAskPopover');
      const prevDraft = pop && pop.querySelector('#rwReaderAskInput') ? pop.querySelector('#rwReaderAskInput').value : '';
      if (!pop) {
        pop = document.createElement('div');
        pop.id = 'rwReaderAskPopover';
        pop.className = 'reader-ask-popover';
        host.appendChild(pop);
      }
      const esc = UI.escapeHtml.bind(UI);
      const isZh = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
      const quotes = Array.isArray(this.quotedContexts) ? this.quotedContexts : [];
      const titleTxt = isZh ? '引用追问' : 'Quoted Ask';
      const clearTip = isZh ? '清空引用' : 'Clear quotes';
      const closeTip = isZh ? '关闭' : 'Close';
      const sendTip = isZh ? '发送' : 'Send';
      const phTxt = quotes.length > 1
        ? (isZh ? '围绕已选 ' + quotes.length + ' 段引用提问…' : 'Ask about these ' + quotes.length + ' quotes…')
        : (isZh ? '针对所选段落提问，可继续划选叠加多段…' : 'Ask about this excerpt (select more to stack)…');

      const quotesHtml = quotes.map(function (q, idx) {
        return (
          '<div class="reader-ask-quote-item">' +
            '<span class="reader-ask-qnum">' + (idx + 1) + '</span>' +
            '<span class="reader-ask-qtext">' + esc(q.text) + '</span>' +
            '<button type="button" class="reader-ask-qrm" data-ask-rm-q="' + esc(q.id) + '" aria-label="Remove">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
            '</button>' +
          '</div>'
        );
      }).join('');

      pop.innerHTML =
        '<div class="reader-ask-head">' +
          '<span class="reader-ask-title">' +
            '<span>' + esc(titleTxt) + '</span>' +
            '<span class="reader-ask-count">' + quotes.length + '</span>' +
          '</span>' +
          '<div style="display:inline-flex;align-items:center;gap:4px;">' +
            (quotes.length ? '<button type="button" id="rwReaderAskClearBtn" class="os-icon-btn" style="width:24px;height:24px;min-width:24px;" data-tip="' + esc(clearTip) + '" aria-label="' + esc(clearTip) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>' : '') +
            '<button type="button" id="rwReaderAskCloseBtn" class="os-icon-btn" style="width:24px;height:24px;min-width:24px;" data-tip="' + esc(closeTip) + '" data-tip-align="right" aria-label="' + esc(closeTip) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
          '</div>' +
        '</div>' +
        (quotes.length ? ('<div class="reader-ask-quotes">' + quotesHtml + '</div>') : '') +
        '<div class="reader-ask-input-row">' +
          '<input id="rwReaderAskInput" type="text" class="reader-ask-input" placeholder="' + esc(phTxt) + '" value="' + esc(prevDraft) + '" />' +
          '<button type="button" id="rwReaderAskSendBtn" class="reader-ask-send" data-tip="' + esc(sendTip) + '" data-tip-pos="top" aria-label="' + esc(sendTip) + '">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>' +
          '</button>' +
        '</div>';

      const r = this._askAnchorRect || { left: window.innerWidth * 0.5 - 120, right: window.innerWidth * 0.5 + 120, top: 180, bottom: 210 };
      const popW = Math.min(412, window.innerWidth - 24);
      const popH = Math.min(340, pop.offsetHeight || 200);
      const cx = ((r.left || 0) + (r.right || r.left || 0)) * 0.5;
      const left = Math.max(12, Math.min(window.innerWidth - popW - 12, Math.round(cx - popW * 0.5)));
      let top = Math.round((r.bottom || 180) + 12);
      if (top + popH > window.innerHeight - 16) {
        top = Math.max(66, Math.round((r.top || 220) - popH - 12));
      }
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';

      pop.querySelectorAll('[data-ask-rm-q]').forEach(function (rmBtn) {
        rmBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          const id = rmBtn.getAttribute('data-ask-rm-q');
          self.quotedContexts = (self.quotedContexts || []).filter(function (q) { return q.id !== id; });
          self.syncQuoteBadge();
          if (!self.quotedContexts.length) {
            self.closeReaderAskPopover();
          } else {
            self.openReaderAskPopover(null, false);
          }
        });
      });

      const clearBtn = pop.querySelector('#rwReaderAskClearBtn');
      if (clearBtn) {
        clearBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.quotedContexts = [];
          self.syncQuoteBadge();
          self.closeReaderAskPopover();
        });
      }
      const closeBtn = pop.querySelector('#rwReaderAskCloseBtn');
      if (closeBtn) {
        closeBtn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.closeReaderAskPopover();
        });
      }
      const inp = pop.querySelector('#rwReaderAskInput');
      const sendBtn = pop.querySelector('#rwReaderAskSendBtn');
      const doSend = function () {
        const qVal = inp ? String(inp.value || '').trim() : '';
        const finalQ = qVal || (isZh ? '请结合以上引用段落做清晰解读并梳理关键联系。' : 'Please explain and connect the quoted excerpts clearly.');
        self.closeReaderAskPopover();
        self.sendFloatingQuestion(finalQ, 'chat');
      };
      if (sendBtn) sendBtn.addEventListener('click', function (ev) { ev.stopPropagation(); doSend(); });
      if (inp) {
        inp.addEventListener('keydown', function (ev) {
          if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(ev) : (ev.isComposing || ev.keyCode === 229 || ev.which === 229 || ev.key === 'Process'))) return;
          if (ev.key === 'Enter' && !ev.shiftKey) {
            ev.preventDefault();
            doSend();
          } else if (ev.key === 'Escape') {
            ev.stopPropagation();
            self.closeReaderAskPopover();
          }
        });
        if (focusInput) setTimeout(function () { try { inp.focus(); } catch (_) {} }, 20);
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
      const isTyping = this.floatingReply === 'Thinking…' || this.floatingReply === '__TYPING__';
      const isReady = !!(this.floatingReply && !isTyping);
      bubbleEl.classList.toggle('is-typing', isTyping);
      if (isTyping) {
        bubbleEl.innerHTML =
          '<div class="rw-floating-bubble-body" aria-label="Thinking">' +
            '<span class="ios-typing-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
          '</div>';
        return;
      }
      const copyTip = tr('usCopy', '复制');
      const closeTip = tr('usClose', '关闭');
      bubbleEl.innerHTML =
        '<div class="rw-floating-bubble-head">' +
          '<span style="font-size:13px;font-weight:700;color:var(--text-primary);">' + esc(this.floatingTitle || 'Ayuni') + '</span>' +
          '<div style="display:inline-flex;align-items:center;gap:4px;">' +
            (isReady ? '<button type="button" id="usCopyBubbleBtn" class="os-icon-btn" style="width:26px;height:26px;min-width:26px;" data-tip="' + esc(copyTip) + '" aria-label="' + esc(copyTip) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>' : '') +
            '<button type="button" id="rwCloseFloatingBubbleBtn" class="os-icon-btn" style="width:26px;height:26px;min-width:26px;" data-tip="' + esc(closeTip) + '" data-tip-align="right" aria-label="' + esc(closeTip) + '"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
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
              copyBtn.setAttribute('data-tip', tr('usCopied', '已复制'));
              copyBtn.classList.add('is-active');
              setTimeout(function () {
                if (copyBtn) {
                  copyBtn.setAttribute('data-tip', copyTip);
                  copyBtn.classList.remove('is-active');
                }
              }, 1400);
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

    appendTurnToChatHistory: function (userText, replyText, quotesMeta) {
      if (typeof AppState === 'undefined' || typeof Store === 'undefined') return;
      const nowTs = Date.now();
      const added = [];
      if (userText) {
        const userTurn = { role: 'user', text: String(userText), at: nowTs };
        if (Array.isArray(quotesMeta) && quotesMeta.length) {
          userTurn.quotes = quotesMeta.map(function (qt) {
            return { sourceName: String(qt.sourceName || ''), text: String(qt.text || '') };
          });
        }
        added.push(userTurn);
      }
      if (replyText) added.push({ role: 'assistant', text: String(replyText), at: nowTs + 1 });
      if (!added.length) return;
      AppState.turns = (Array.isArray(AppState.turns) ? AppState.turns : []).concat(added);
      AppState.lastTurnAt = nowTs + 1;
      Store.saveTurns(AppState.turns);
      if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();
      if (typeof UI !== 'undefined' && UI.updateIdleArchivePrompt) UI.updateIdleArchivePrompt();
    },

    isFloatingBusy: function () {
      return !!this.floatingPending;
    },

    cancelFloatingRequest: function () {
      this.floatingReqId = (this.floatingReqId || 0) + 1;
      this.floatingPending = false;
      this.floatingReply = '';
      this.syncFloatingBubbleDom();
      if (typeof UI !== 'undefined' && typeof UI.renderStateUI === 'function') {
        UI.renderStateUI();
      }
    },

    sendFloatingQuestion: async function (questionText, mode) {
      const q = String(questionText || '').trim();
      const sel = String(this.selectedPassage || '').trim();
      if (!q && !sel && !this.quotedContexts.length) return;
      if (!Store.hasActiveApiKey()) { UI.toast('Please configure an API key first.', 'warn'); return; }

      const mainConvBusy = (typeof AppState !== 'undefined') &&
        (AppState.convState === 'thinking' || AppState.convState === 'speaking' || AppState.convState === 'speaking_thinking');
      if (this.floatingPending || mainConvBusy) {
        if (typeof UI !== 'undefined' && UI.toast) {
          UI.toast(
            /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'))
              ? '上一条提问正在回复中，请稍候…'
              : 'Previous question is still replying, please wait…',
            'info'
          );
        }
        if (this.floatingPending) this.syncFloatingBubbleDom();
        return;
      }

      const reqId = (this.floatingReqId || 0) + 1;
      this.floatingReqId = reqId;
      this.floatingPending = true;
      this.floatingTitle = mode === 'format' ? 'Ayn · Formatted Markdown' : 'Ayn';
      this.floatingReply = 'Thinking…';
      this.syncFloatingBubbleDom();
      if (typeof UI !== 'undefined' && typeof UI.renderStateUI === 'function') {
        UI.renderStateUI();
      }

      const activeRead = this.activeItemType === 'read' ? this.getActiveReadDoc() : null;
      const activeWrite = this.activeItemType === 'write' ? this.getActiveWriteDoc() : null;
      const activeSourceName = (activeRead && activeRead.name) || (activeWrite && activeWrite.title) || '';
      const quotedSnapshot = (mode !== 'format' && Array.isArray(this.quotedContexts))
        ? this.quotedContexts.map(function (c) {
            return { sourceName: String((c && c.sourceName) || ''), text: String((c && c.text) || '').trim() };
          }).filter(function (c) { return !!c.text; })
        : [];

      const historyQuotes = quotedSnapshot.slice();
      if (sel) {
        const normSel = sel.replace(/\s+/g, ' ').trim();
        const dupInQuotes = historyQuotes.some(function (c) {
          return String(c.text || '').replace(/\s+/g, ' ').trim() === normSel;
        });
        const embeddedInQ = (mode !== 'format') && q && q.indexOf(sel) !== -1;
        if (!dupInQuotes && !embeddedInQ) {
          historyQuotes.push({ sourceName: activeSourceName, text: sel });
        }
      }

      const isZhHist = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
      const historyQuestion = mode === 'format'
        ? (isZhHist ? '整理排版以下内容' : 'Format the quoted excerpt')
        : (q || (isZhHist ? '请解读以上引用内容' : 'Discuss the quoted excerpt'));

      const historyUserText = historyQuotes.length
        ? (historyQuotes.map(function (qt, idx) {
            const headLine = qt.sourceName
              ? ('> **' + (historyQuotes.length > 1 ? ('[' + (idx + 1) + '] ') : '') + qt.sourceName + '**\n')
              : '';
            const bodyLines = String(qt.text || '').split(/\r?\n/).map(function (ln) {
              return '> ' + ln;
            }).join('\n');
            return headLine + bodyLines;
          }).join('\n\n') + (historyQuestion ? ('\n\n' + historyQuestion) : ''))
        : (q || sel);

      const parts = [];
      if (this.activeItemType === 'read' && mode !== 'format') {
        const docCtx = this.buildReadingDocContext(activeRead, q || sel);
        if (docCtx) parts.push(docCtx);
      }
      if (sel && mode !== 'format') parts.push('[Selected Excerpt]\n' + sel);
      if (quotedSnapshot.length && mode !== 'format') {
        parts.push('[Quoted References]\n' + quotedSnapshot.map(function (c) {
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
        if (reqId !== this.floatingReqId) return;
        const cleanReply = String(reply || '').replace(/^```(?:markdown|md)?\s*/i, '').replace(/\s*```$/, '').trim();
        this.floatingPending = false;
        this.floatingReply = cleanReply;
        this.syncFloatingBubbleDom();
        if (mode !== 'format') {
          this.quotedContexts = [];
          this.syncQuoteBadge();
        }
        this.appendTurnToChatHistory(historyUserText, cleanReply, historyQuotes);
      } catch (e) {
        if (reqId !== this.floatingReqId) return;
        this.floatingPending = false;
        this.floatingReply = 'Request failed: ' + (e && e.message ? e.message : String(e));
        this.syncFloatingBubbleDom();
      } finally {
        if (reqId === this.floatingReqId) {
          this.floatingPending = false;
          if (typeof UI !== 'undefined' && typeof UI.renderStateUI === 'function') {
            UI.renderStateUI();
          }
        }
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
          const escAttr = (typeof UI !== 'undefined' && UI.escapeHtml) ? UI.escapeHtml.bind(UI) : function (v) { return String(v || ''); };
          const wMode = this.getReadWidthMode();
          const wrapElW = document.getElementById('rwStudioOverlay');
          if (wrapElW) wrapElW.setAttribute('data-read-width', wMode);
          const _wDict = {
            'zh-CN': { prefix: '页面宽度：', default: '默认', wide: '宽屏', full: '铺满', narrow: '窄栏', zOut: '缩小字号', zReset: '重置 100%', zIn: '放大字号', fsExit: '退出全屏 (Esc)', fsEnter: '全屏专注', exp: '导出 Markdown', sh: '分享文档', archMem: '存入记忆时间轴', insImg: '插入图片（或 Cmd/Ctrl+V 粘贴）', archDraft: '归档草稿（转为只读）', unarchDraft: '恢复为可编辑草稿' },
            'zh-TW': { prefix: '頁面寬度：', default: '預設', wide: '寬螢幕', full: '鋪滿', narrow: '窄欄', zOut: '縮小字號', zReset: '重設 100%', zIn: '放大字號', fsExit: '退出全螢幕 (Esc)', fsEnter: '全螢幕專注', exp: '匯出 Markdown', sh: '分享文件', archMem: '存入記憶時間軸', insImg: '插入圖片（或 Cmd/Ctrl+V 貼上）', archDraft: '歸檔草稿（轉為唯讀）', unarchDraft: '復原為可編輯草稿' },
            'en':    { prefix: 'Page Width: ', default: 'Default', wide: 'Wide', full: 'Full', narrow: 'Narrow', zOut: 'Zoom Out', zReset: 'Reset 100%', zIn: 'Zoom In', fsExit: 'Exit Fullscreen (Esc)', fsEnter: 'Fullscreen Focus', exp: 'Export Markdown', sh: 'Share Document', archMem: 'Save to Memory Timeline', insImg: 'Insert Image (or Cmd/Ctrl+V)', archDraft: 'Archive Draft (Read-only)', unarchDraft: 'Restore Editable Draft' },
            'ja':    { prefix: '表示幅：', default: '標準', wide: 'ワイド', full: 'フル幅', narrow: 'ナロー', zOut: '文字を縮小', zReset: '100% にリセット', zIn: '文字を拡大', fsExit: '全画面を終了 (Esc)', fsEnter: '全画面集中モード', exp: 'Markdown を出力', sh: '文書を共有', archMem: 'メモリに保存', insImg: '画像を挿入（Cmd/Ctrl+V 可）', archDraft: '下書きをアーカイブ（閲覧専用）', unarchDraft: '編集可能な下書きに戻す' },
            'ko':    { prefix: '페이지 너비: ', default: '기본', wide: '넓게', full: '전체', narrow: '좁게', zOut: '글자 축소', zReset: '100% 초기화', zIn: '글자 확대', fsExit: '전체 화면 종료 (Esc)', fsEnter: '전체 화면 집중', exp: 'Markdown 내보내기', sh: '문서 공유', archMem: '메모리 타임라인에 저장', insImg: '이미지 삽입 (Cmd/Ctrl+V 가능)', archDraft: '초안 보관 (읽기 전용)', unarchDraft: '편집 가능한 초안으로 복원' },
            'fr':    { prefix: 'Largeur : ', default: 'Standard', wide: 'Large', full: 'Plein', narrow: 'Étroit', zOut: 'Réduire', zReset: 'Réinitialiser 100%', zIn: 'Agrandir', fsExit: 'Quitter le plein écran (Échap)', fsEnter: 'Plein écran', exp: 'Exporter Markdown', sh: 'Partager le document', archMem: 'Enregistrer en Mémoire', insImg: 'Insérer une image (ou Cmd/Ctrl+V)', archDraft: 'Archiver le brouillon (Lecture seule)', unarchDraft: 'Restaurer le brouillon' },
            'es':    { prefix: 'Ancho: ', default: 'Estándar', wide: 'Ancho', full: 'Completo', narrow: 'Estrecho', zOut: 'Reducir texto', zReset: 'Restablecer 100%', zIn: 'Aumentar texto', fsExit: 'Salir de pantalla completa (Esc)', fsEnter: 'Pantalla completa', exp: 'Exportar Markdown', sh: 'Compartir documento', archMem: 'Guardar en Memoria', insImg: 'Insertar imagen (o Cmd/Ctrl+V)', archDraft: 'Archivar borrador (Solo lectura)', unarchDraft: 'Restaurar borrador editable' }
          }[_usLang7()] || {};
          const wTip = escAttr((_wDict.prefix || 'Page Width: ') + (_wDict[wMode] || _wDict.default || 'Default'));
          const isFsR = !!(wrapElW && wrapElW.classList.contains('is-reader-fullscreen'));
          const fsTip = escAttr(isFsR ? (_wDict.fsExit || 'Exit Fullscreen (Esc)') : (_wDict.fsEnter || 'Fullscreen Focus'));
          const expTip = escAttr(_wDict.exp || 'Export Markdown');
          const shTip = escAttr(_wDict.sh || 'Share Document');
          const archTip = escAttr(_wDict.archMem || 'Save to Memory Timeline');
          const insImgTip = escAttr(_wDict.insImg || 'Insert Image');
          const archDraftTip = escAttr(_wDict.archDraft || 'Archive Draft');
          const unarchDraftTip = escAttr(_wDict.unarchDraft || 'Restore Draft');

          const zoomHtml =
            '<div class="rw-zoom-cluster">' +
              '<button type="button" id="rwZoomOutBtn" class="rw-zoom-btn" data-tip="' + escAttr(_wDict.zOut || 'Zoom Out') + '" aria-label="Zoom Out">−</button>' +
              '<button type="button" id="rwZoomPctLabel" class="rw-zoom-pct" data-tip="' + escAttr(_wDict.zReset || 'Reset 100%') + '">' + this.scalePercent + '%</button>' +
              '<button type="button" id="rwZoomInBtn" class="rw-zoom-btn" data-tip="' + escAttr(_wDict.zIn || 'Zoom In') + '" aria-label="Zoom In">+</button>' +
            '</div>' +
            '<button type="button" id="rwWidthToggleBtn" class="os-icon-btn' + (wMode !== 'default' ? ' is-active' : '') + '" data-tip="' + wTip + '" aria-label="' + wTip + '">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 8 21 12 17 16"/><polyline points="7 8 3 12 7 16"/><line x1="3" y1="12" x2="21" y2="12"/></svg>' +
            '</button>';

          const writeActionIcons = activeWrite
            ? (isArchived
                ? ('<button type="button" id="usUnarchiveBtn" class="os-icon-btn" data-tip="' + unarchDraftTip + '" aria-label="' + unarchDraftTip + '">' +
                    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>' +
                  '</button>')
                : ('<button type="button" id="usInsertImgBtn" class="os-icon-btn" data-tip="' + insImgTip + '" aria-label="' + insImgTip + '">' +
                    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>' +
                  '</button>' +
                  '<button type="button" id="usArchiveBtn" class="os-icon-btn" data-tip="' + archDraftTip + '" aria-label="' + archDraftTip + '">' +
                    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/></svg>' +
                  '</button>'))
            : '';

          const isUploadedActiveDoc = !!(activeRead && activeRead.isUploaded !== false);
          const allowUploadShare = (typeof AyuniShareConfig !== 'undefined' && typeof AyuniShareConfig.canShareUploadedDocs === 'function')
            ? AyuniShareConfig.canShareUploadedDocs()
            : false;
          const canShareActiveDoc = !isUploadedActiveDoc || allowUploadShare;
          const readActionIcons =
            '<button type="button" id="usReadExportMdBtn" class="os-icon-btn" data-tip="' + expTip + '" aria-label="' + expTip + '">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
            '</button>' +
            (canShareActiveDoc
              ? ('<button type="button" id="usReadShareBtn" class="os-icon-btn" data-tip="' + shTip + '" aria-label="' + shTip + '">' +
                  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>' +
                '</button>')
              : '') +
            '<button type="button" id="usReadArchiveMemBtn" class="os-icon-btn" data-tip="' + archTip + '" aria-label="' + archTip + '">' +
              '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L2 7l10 5 10-5-10-5Z"/><path d="M2 12l10 5 10-5"/><path d="M2 17l10 5 10-5"/></svg>' +
            '</button>' +
            '<button type="button" id="rwFullscreenToggleBtn" class="os-icon-btn' + (isFsR ? ' is-active' : '') + '" data-tip="' + fsTip + '" data-tip-align="right" aria-label="' + fsTip + '">' +
              (isFsR
                ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
                : '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>') +
            '</button>';

          ctxActions.innerHTML = zoomHtml + writeActionIcons + readActionIcons;

          document.getElementById('rwZoomOutBtn').addEventListener('click', function () { self.scalePercent = Math.max(60, (self.scalePercent || 100) - 10); self.applyReadZoom(); });
          document.getElementById('rwZoomInBtn').addEventListener('click', function () { self.scalePercent = Math.min(200, (self.scalePercent || 100) + 10); self.applyReadZoom(); });
          const zReset = document.getElementById('rwZoomPctLabel');
          if (zReset) zReset.addEventListener('click', function () { self.scalePercent = 100; self.applyReadZoom(); });
          const widthBtn = document.getElementById('rwWidthToggleBtn');
          if (widthBtn) {
            widthBtn.addEventListener('click', function () {
              const order = ['default', 'wide', 'full', 'narrow'];
              const cur = self.getReadWidthMode();
              const next = order[(order.indexOf(cur) + 1) % order.length];
              self.readWidthMode = next;
              try { window.localStorage.setItem('ayn_reader_width_v2', next); } catch (_) {}
              self.applyReadWidth();
              self.updateHeaderMeta();
              if (typeof UI !== 'undefined' && UI.toast) {
                const tDict = {
                  'zh-CN': { p: '页面宽度：', default: '默认', wide: '宽屏', full: '铺满', narrow: '窄栏' },
                  'zh-TW': { p: '頁面寬度：', default: '預設', wide: '寬螢幕', full: '鋪滿', narrow: '窄欄' },
                  'en':    { p: 'Page Width: ', default: 'Default', wide: 'Wide', full: 'Full', narrow: 'Narrow' },
                  'ja':    { p: '表示幅：', default: '標準', wide: 'ワイド', full: 'フル幅', narrow: 'ナロー' },
                  'ko':    { p: '페이지 너비: ', default: '기본', wide: '넓게', full: '전체', narrow: '좁게' },
                  'fr':    { p: 'Largeur : ', default: 'Standard', wide: 'Large', full: 'Plein', narrow: 'Étroit' },
                  'es':    { p: 'Ancho: ', default: 'Estándar', wide: 'Ancho', full: 'Completo', narrow: 'Estrecho' }
                }[_usLang7()] || { p: 'Page Width: ', default: 'Default', wide: 'Wide', full: 'Full', narrow: 'Narrow' };
                UI.toast(tDict.p + (tDict[next] || next), 'info');
              }
            });
          }
          const fsToggleBtn = document.getElementById('rwFullscreenToggleBtn');
          if (fsToggleBtn) {
            fsToggleBtn.addEventListener('click', function () {
              const ov = document.getElementById('rwStudioOverlay');
              if (!ov) return;
              ov.classList.toggle('is-reader-fullscreen');
              self.updateHeaderMeta();
            });
          }
          const readExpBtn = document.getElementById('usReadExportMdBtn');
          if (readExpBtn) {
            readExpBtn.addEventListener('click', function () {
              if (activeWrite && activeWrite.status !== 'archived') self.syncLiveEditorToDraft();
              const doc = activeWrite || activeRead;
              if (!doc) return;
              const title = activeWrite ? (activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) : (activeRead.name || 'document');
              const content = activeWrite ? (activeWrite.content || '') : (activeRead.text || '');
              const md = '# ' + title + '\n\n' + content + '\n';
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = title.replace(/\.(md|markdown|txt|pdf|docx)$/i, '').replace(/[\\/:*?"<>|]+/g, '_') + '.md';
              a.click();
              setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (_) {} }, 1200);
              if (typeof UI !== 'undefined' && UI.toast) UI.toast(tr('usExportedMdToast', '已导出 Markdown'), 'success');
            });
          }
          const readShareBtn = document.getElementById('usReadShareBtn');
          if (readShareBtn) {
            readShareBtn.addEventListener('click', function () {
              if (activeWrite && activeWrite.status !== 'archived') self.syncLiveEditorToDraft();
              const doc = activeWrite || activeRead;
              if (!doc) return;
              const title = activeWrite ? (activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) : (activeRead.name || 'document');
              const content = activeWrite ? (activeWrite.content || '') : (activeRead.text || '');
              if (typeof AyuniSocialShare !== 'undefined' && AyuniSocialShare.open) {
                AyuniSocialShare.open({ title: title, markdown: content });
              }
            });
          }
          const readArchBtn = document.getElementById('usReadArchiveMemBtn');
          if (readArchBtn) {
            readArchBtn.addEventListener('click', function () {
              if (activeWrite && activeWrite.status !== 'archived') self.syncLiveEditorToDraft();
              const doc = activeWrite || activeRead;
              if (!doc || typeof AppState === 'undefined' || typeof Store === 'undefined') return;
              const title = activeWrite ? (activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) : (activeRead.name || 'document');
              const content = activeWrite ? (activeWrite.content || '') : (activeRead.text || '');
              const pts = String(content || '').split(/\n+/).map(function (s) { return s.replace(/^[-*•#\d.\s]+/, '').trim(); }).filter(Boolean).slice(0, 5);
              const isZhA = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
              const card = {
                id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                createdAt: Date.now(),
                title: title.replace(/\.(md|markdown|txt|pdf|docx)$/i, ''),
                topic: isZhA ? '阅读归档' : 'Reading Archive',
                points: pts.length ? pts : [isZhA ? '由阅读空间归档至记忆时间轴。' : 'Archived from Reading Space.'],
                todos: [],
                transcript: [{ role: 'assistant', text: content.slice(0, 12000), at: Date.now() }],
                archivedTasks: []
              };
              AppState.memories = Store.saveMemories([card].concat(AppState.memories || []));
              if (typeof UI !== 'undefined') {
                if (UI.renderVaultTab) UI.renderVaultTab();
                if (UI.toast) UI.toast(isZhA ? '已归档至记忆时间轴' : 'Archived to Memory Timeline', 'success');
              }
            });
          }

          const shareBtn = document.getElementById('usShareSocialBtn');
          if (shareBtn && activeWrite) {
            shareBtn.addEventListener('click', function () {
              if (activeWrite.status !== 'archived') self.syncLiveEditorToDraft();
              if (typeof AyuniSocialShare !== 'undefined' && AyuniSocialShare.open) {
                AyuniSocialShare.open({
                  title: activeWrite.title || tr('usUntitledDoc', 'Untitled Document'),
                  markdown: activeWrite.content || ''
                });
              }
            });
          }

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
            '<button type="button" class="rw-doc-del-btn" data-us-del-read="' + esc(doc.id) + '" data-tip="' + esc(tr('usRemoveDoc', 'Remove')) + '" data-tip-align="right" aria-label="' + esc(tr('usRemoveDoc', 'Remove')) + '"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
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
            '<button type="button" class="rw-doc-del-btn" data-us-del-write="' + esc(dr.id) + '" data-tip="' + esc(tr('usDeleteDraft', 'Delete article')) + '" data-tip-align="right" aria-label="' + esc(tr('usDeleteDraft', 'Delete article')) + '"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
          '</div>'
        );
      }).join('');

      const archivedListHtml = archivedDrafts.map(function (dr) {
        const isAct = self.activeItemType === 'write' && self.activeItemId === dr.id;
        return (
          '<div class="rw-doc-item ' + (isAct ? 'is-active opacity-100' : 'opacity-80') + '" data-us-open-write="' + esc(dr.id) + '">' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="rw-doc-item-name">✓ ' + esc(dr.title || tr('usUntitledDoc', 'Untitled Document')) + '</div>' +
              '<div class="rw-doc-item-meta">' + esc(tr('usCharsCount', '{n} chars', { n: dr.content ? dr.content.length : 0 })) + '</div>' +
            '</div>' +
            '<button type="button" class="rw-doc-del-btn" data-us-del-write="' + esc(dr.id) + '" data-tip="' + esc(tr('usDeleteDraft', 'Delete article')) + '" data-tip-align="right" aria-label="' + esc(tr('usDeleteDraft', 'Delete article')) + '"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' +
          '</div>'
        );
      }).join('');

      const archivedSectionHtml = archivedDrafts.length
        ? ('<button type="button" id="usToggleArchivedBtn" class="us-sidebar-sec-label w-full flex items-center justify-between bg-transparent border-0 px-1 py-1.5 cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)] text-left" aria-expanded="' + (!this.archiveCollapsed ? 'true' : 'false') + '">' +
            '<span>' + esc(tr('usSectionArchived', 'Archived')) + ' (' + archivedDrafts.length + ')</span>' +
            '<span class="text-[11px] opacity-80">' + (this.archiveCollapsed ? '▸' : '▾') + '</span>' +
          '</button>' +
          (this.archiveCollapsed ? '' : archivedListHtml))
        : '';

      const _writingOn = isWritingStudioEnabled();
      sidebarEl.innerHTML =
        briefingCardHtml +
        '<div class="us-sidebar-cta-stack">' +
          '<button type="button" id="rwSidebarAddDocBtn" class="btn-primary" style="width:100%;">' + esc(tr('usAddDoc', '+ Add Document')) + '</button>' +
          (_writingOn ? ('<button type="button" id="usSidebarNewDocBtn" class="btn-ghost" style="width:100%;">' + esc(tr('usNewDoc', '+ New Document')) + '</button>') : '') +
        '</div>' +
        '<div class="rw-read-doc-list">' +
          (_writingOn && draftListHtml ? ('<div class="us-sidebar-sec-label">' + esc(tr('usSectionDrafts', 'Drafts')) + '</div>' + draftListHtml) : '') +
          (readListHtml ? ('<div class="us-sidebar-sec-label">' + esc(tr('usSectionDocs', 'Documents')) + '</div>' + readListHtml) : '') +
          (_writingOn ? archivedSectionHtml : '') +
        '</div>';

      const sideAdd = document.getElementById('rwSidebarAddDocBtn');
      if (sideAdd) sideAdd.addEventListener('click', function (ev) { ev.stopPropagation(); self.openAddDocMenu(sideAdd); });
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
          if (self.renderReaderTabsDom) self.renderReaderTabsDom();
          self.renderMainPaneDom();
          self.syncSelectionPopoverDom();
        });
      });
      sidebarEl.querySelectorAll('[data-us-del-read]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.removeReadDoc(btn.dataset.usDelRead);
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
          if (self.renderReaderTabsDom) self.renderReaderTabsDom();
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
              '<div class="flex items-center mb-2.5">' +
                '<span class="inline-flex items-center px-2.5 py-[3px] rounded-full text-[11.5px] font-semibold text-[var(--text-secondary)] bg-[var(--control-bg)] border border-[var(--hairline)]">' + esc(tr('usArchivedBadge', 'Archived · Read-only')) + '</span>' +
              '</div>' +
              '<h1 class="m-0 mb-[18px] text-[28px] font-bold leading-[1.3] text-[var(--text-primary)]">' + esc(activeWrite.title || tr('usUntitledDoc', 'Untitled Document')) + '</h1>' +
              '<div id="usArchivedBody" class="us-live-md-editor md-content selectable">' + renderedArchivedHtml + '</div>' +
            '</div>' +
          '</div>';
        const archBody = document.getElementById('usArchivedBody');
        if (archBody) {
          archBody.querySelectorAll('img').forEach(function (img) {
            const rawAlt = String(img.getAttribute('alt') || '');
            if (/\|wide$/i.test(rawAlt)) {
              img.classList.add('us-archived-img-wide');
              img.setAttribute('alt', rawAlt.replace(/\|wide$/i, '').trim());
            }
          });
          archBody.addEventListener('click', function (ev) {
            const img = ev.target && ev.target.tagName === 'IMG' ? ev.target : null;
            if (img && img.getAttribute('src')) {
              self.openImageLightbox(img.getAttribute('src'), img.getAttribute('alt') || '');
            }
          });
        }
        this.applyReadZoom();
        this.restoreScrollState();
        this.syncFloatingBubbleDom();
        this.syncOutlineRailDom();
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
              '<div id="usLiveEditor" class="us-live-md-editor md-content selectable" contenteditable="true" data-placeholder="' + esc(tr('usEditorPlaceholder', 'Write naturally in plain text… Highlight any passage to Ask or Format, or press Cmd/Ctrl+/ to chat with Ayuni.')) + '">' + initialHtml + '</div>' +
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

          // Allow natural exit from <blockquote> via Enter on empty line, Cmd/Ctrl+Enter, or Backspace at start
          ed.addEventListener('keydown', function (ev) {
            if (!window.getSelection) return;
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0) return;
            const range = sel.getRangeAt(0);
            const bq = findAncestorTag(range.startContainer, ed, 'BLOCKQUOTE');
            if (!bq) return;

            if (ev.key === 'Backspace' && range.collapsed && isCaretAtStartOf(bq, range)) {
              ev.preventDefault();
              unwrapBlockToParagraph(bq, 'start');
              self.syncLiveEditorToDraft();
              return;
            }

            if (ev.key === 'Enter' && !ev.shiftKey) {
              if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(ev) : (ev.isComposing || ev.keyCode === 229 || ev.which === 229 || ev.key === 'Process'))) return;
              if (ev.metaKey || ev.ctrlKey) {
                ev.preventDefault();
                exitBlockquoteToNewParagraph(bq, null);
                self.syncLiveEditorToDraft();
                return;
              }
              if (range.collapsed) {
                const innerBlock = findAncestorTag(range.startContainer, bq, ['P', 'DIV']);
                const isInnerEmpty = innerBlock && !String(innerBlock.textContent || '').trim();
                const isBqEmpty = !String(bq.textContent || '').trim();

                // Detect pressing Enter right after a trailing <br> inside blockquote (double-Enter exit)
                let afterTrailingBr = false;
                if (range.startContainer === bq && range.startOffset > 0) {
                  const prevNode = bq.childNodes[range.startOffset - 1];
                  if (prevNode && prevNode.nodeName === 'BR') afterTrailingBr = true;
                } else if (range.startContainer.nodeType === 3) {
                  const txt = String(range.startContainer.nodeValue || '');
                  if (range.startOffset === txt.length && txt.endsWith('\n')) afterTrailingBr = true;
                }

                if (isInnerEmpty || isBqEmpty || afterTrailingBr) {
                  ev.preventDefault();
                  exitBlockquoteToNewParagraph(bq, isInnerEmpty ? innerBlock : null);
                  self.syncLiveEditorToDraft();
                  return;
                }
              }
            }
          });

          self.decorateWriteEditorImages(ed);

          // Image hover controls (resize / delete) & click-to-lightbox
          ed.addEventListener('click', function (ev) {
            const delBtn = ev.target && ev.target.closest ? ev.target.closest('.us-inline-img-del') : null;
            if (delBtn) {
              ev.preventDefault();
              ev.stopPropagation();
              const fig = delBtn.closest('.us-inline-img-figure');
              if (fig) fig.remove();
              self.syncLiveEditorToDraft();
              return;
            }
            const sizeBtn = ev.target && ev.target.closest ? ev.target.closest('.us-inline-img-size') : null;
            if (sizeBtn) {
              ev.preventDefault();
              ev.stopPropagation();
              const fig = sizeBtn.closest('.us-inline-img-figure');
              if (fig) {
                const nowWide = fig.classList.toggle('is-wide');
                sizeBtn.textContent = nowWide ? tr('usImgStandard', 'Fit') : tr('usImgWide', 'Full');
                sizeBtn.title = nowWide ? tr('usImgToStandardTitle', 'Standard width') : tr('usImgToWideTitle', 'Full width');
                self.syncLiveEditorToDraft();
              }
              return;
            }
            const clickedImg = ev.target && ev.target.tagName === 'IMG' ? ev.target : null;
            if (clickedImg && clickedImg.getAttribute('src')) {
              ev.preventDefault();
              ev.stopPropagation();
              self.openImageLightbox(clickedImg.getAttribute('src'), clickedImg.getAttribute('alt') || '');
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
            } else if (plain) {
              ev.preventDefault();
              try {
                document.execCommand('insertText', false, plain);
              } catch (_) {
                ed.appendChild(document.createTextNode(plain));
              }
              self.syncLiveEditorToDraft();
            }
          });

          ed.addEventListener('mouseup', function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover')) return;
            setTimeout(function () {
              const selObj = window.getSelection ? window.getSelection() : null;
              const txt = selObj ? String(selObj.toString() || '').trim() : '';
              if (txt.length >= 1 && selObj.rangeCount > 0 && ed.contains(selObj.anchorNode)) {
                const r = selObj.getRangeAt(0);
                const rects = r.getClientRects ? Array.from(r.getClientRects()).filter(function (rc) { return rc.width > 0 || rc.height > 0; }) : [];
                const lastR = rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
                const br = r.getBoundingClientRect();
                self.selectedPassage = txt.slice(0, 2000);
                self.savedSelectionRange = r.cloneRange();
                self.selectionRect = { left: br.left, right: br.right, endX: lastR.right, top: br.top, bottom: br.bottom };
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
        const _isMdDoc = activeRead.kind === 'md' || /\.(md|markdown)$/i.test(String(activeRead.name || ''));
        if (_isMdDoc) {
          activeRead.kind = 'md';
          if (activeRead.text && (!activeRead.html || !String(activeRead.html).trim())) {
            if (typeof UI !== 'undefined' && typeof UI.renderMarkdown === 'function') {
              activeRead.html = UI.renderMarkdown(activeRead.text);
            } else if (typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
              const _rawH = window.marked.parse(activeRead.text, { gfm: true, breaks: true });
              activeRead.html = (window.DOMPurify && window.DOMPurify.sanitize) ? window.DOMPurify.sanitize(_rawH) : _rawH;
            }
          }
        }
        const renderedBody = activeRead.isPdf
          ? '<div id="rwPdfPagesContainer" class="rw-pdf-pages-stack"></div>'
          : ((activeRead.kind === 'md' || activeRead.kind === 'html') && activeRead.html && String(activeRead.html).trim()
            ? '<div id="rwReadContentArea" class="rw-read-content selectable ' + (activeRead.kind === 'md' ? 'md-content' : 'doc-rich-block') + '">' + activeRead.html + '</div>'
            : '<div id="rwReadContentArea" class="rw-read-content selectable">' + esc(activeRead.text || '') + '</div>');

        const _remoteUrl = String(activeRead.sourceUrl || (activeRead.info && activeRead.info.sourceUrl) || '').trim();
        const _isZhUi = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
        const _remoteBarHtml = _remoteUrl
          ? ('<div class="rw-remote-source-bar">' +
              '<span class="ayn-upload-md-badge">REMOTE MD</span>' +
              '<a class="rw-remote-source-link" href="' + esc(_remoteUrl) + '" target="_blank" rel="noopener noreferrer" title="' + esc(_remoteUrl) + '">' + esc(_remoteUrl) + '</a>' +
              '<button type="button" id="rwRemoteRefreshBtn" class="rw-remote-refresh-btn">' + esc(_isZhUi ? '刷新' : 'Refresh') + '</button>' +
            '</div>')
          : '';

        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="rw-read-prose-wrap">' +
              '<div class="rw-read-doc-title">' + esc(activeRead.name) + '</div>' +
              _remoteBarHtml +
              renderedBody +
            '</div>' +
          '</div>';
        const _refBtn = document.getElementById('rwRemoteRefreshBtn');
        if (_refBtn) {
          _refBtn.addEventListener('click', function () {
            self.refreshRemoteMdDoc(activeRead.id);
          });
        }

        if (activeRead.isPdf) {
          this.renderPdfPagesInto(document.getElementById('rwPdfPagesContainer'), activeRead);
        } else {
          const _readArea = document.getElementById('rwReadContentArea');
          if (_readArea && typeof UI !== 'undefined' && UI.bindBubbleMediaEvents) {
            UI.bindBubbleMediaEvents(_readArea);
          }
          this.applyReadZoom();
          this.restoreScrollState();
        }
        this.syncOutlineRailDom();

        const scroller = document.getElementById('usMainScroll');
        if (scroller) {
          scroller.addEventListener('mouseup', function (ev) {
            if (ev.target && ev.target.closest && ev.target.closest('#rwSelectionPopover, #rwFloatingAnswerBubble, #rwReaderAskPopover')) return;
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
        const _wEmptyOn = isWritingStudioEnabled();
        host.innerHTML =
          '<div class="rw-read-scroll us-scroll-anchor" id="usMainScroll">' +
            '<div class="rw-read-prose-wrap" style="align-items:center;text-align:center;padding:72px 16px;">' +
              '<h3 style="font-size:20px;font-weight:700;color:var(--text-primary);">' + (_wEmptyOn ? 'Minimalist Reading & Writing Studio' : 'Minimalist Reading Studio') + '</h3>' +
              '<p style="font-size:14.5px;color:var(--text-secondary);max-width:46ch;">Distraction-free canvas. Press <strong>Cmd/Ctrl + /</strong> anytime to talk with Ayuni.</p>' +
              '<div style="display:flex;gap:10px;margin-top:10px;">' +
                '<button type="button" id="usEmptyAddDocBtn" class="btn-primary">+ Add Document</button>' +
                (_wEmptyOn ? '<button type="button" id="usEmptyNewDocBtn" class="btn-ghost">+ New Document</button>' : '') +
              '</div>' +
            '</div>' +
          '</div>';
        const eAdd = document.getElementById('usEmptyAddDocBtn');
        if (eAdd) eAdd.addEventListener('click', function (ev) { ev.stopPropagation(); self.openAddDocMenu(eAdd); });
        const eNew = document.getElementById('usEmptyNewDocBtn');
        if (eNew) eNew.addEventListener('click', function () { self.createNewWriteDoc(); });
      }
    },

    renderReaderTabsDom: function () {
      const self = this;
      const bar = document.getElementById('usReaderTabsBar');
      if (!bar) return;
      const esc = UI.escapeHtml.bind(UI);
      const items = (this.docs || []).slice(0, 8);
      if (!items.length) {
        bar.innerHTML = '<span style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">' + esc(tr('usStudioTitle', '阅读空间')) + '</span>';
        return;
      }
      bar.innerHTML = items.map(function (doc) {
        const isAct = self.activeItemType === 'read' && self.activeItemId === doc.id;
        return (
          '<div class="us-reader-tab' + (isAct ? ' is-active' : '') + '" data-us-tab-read="' + esc(doc.id) + '">' +
            '<span class="us-reader-tab-title">' + esc(doc.name) + '</span>' +
            (items.length > 1 ? '<button type="button" class="us-reader-tab-close" data-us-tab-close="' + esc(doc.id) + '" aria-label="Close"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>' : '') +
          '</div>'
        );
      }).join('');
      bar.querySelectorAll('[data-us-tab-read]').forEach(function (tab) {
        tab.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('[data-us-tab-close]')) return;
          const id = tab.getAttribute('data-us-tab-read');
          if (!id || (self.activeItemType === 'read' && self.activeItemId === id)) return;
          self.saveScrollState();
          self.activeItemType = 'read';
          self.activeItemId = id;
          self.selectedPassage = '';
          self.selectionRect = null;
          self.render();
        });
      });
      bar.querySelectorAll('[data-us-tab-close]').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          ev.stopPropagation();
          self.removeReadDoc(btn.getAttribute('data-us-tab-close'));
        });
      });
    },

    removeReadDoc: async function (id) {
      if (!id) return;
      const targetDoc = (this.docs || []).find(function (d) { return d && d.id === id; });
      const docName = (targetDoc && targetDoc.name) ? targetDoc.name : 'document';
      const isZhRm = /^zh/i.test(String((typeof getLangCode === 'function' ? getLangCode() : '') || 'zh'));
      const confirmTitle = isZhRm ? '移除文档' : 'Remove Document';
      const confirmMsg = isZhRm
        ? ('移除《' + docName + '》将删除当前会话对该文档的引用，并移入「记忆 → 文档归档」（如需彻底删除请前往归档列表操作）。确定继续吗？')
        : ('Removing "' + docName + '" removes its reference from the current session and moves it to Memory → Archived Docs. Continue?');
      let ok = true;
      if (typeof UI !== 'undefined' && typeof UI.confirm === 'function') {
        const cm = document.getElementById('confirmModal');
        if (cm) cm.style.zIndex = '2147483640';
        ok = await UI.confirm(confirmTitle, confirmMsg);
      } else if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        ok = window.confirm(confirmMsg);
      }
      if (!ok) return;
      // Archive doc first so leftover files remain accessible via Memory -> Archived Docs
      if (targetDoc && typeof ArchivedDocStore !== 'undefined' && ArchivedDocStore.archive) {
        ArchivedDocStore.archive(targetDoc);
      }
      this.docs = (this.docs || []).filter(function (d) { return d && d.id !== id; });
      if (typeof SessionDocStore !== 'undefined' && typeof SessionDocStore.remove === 'function') {
        SessionDocStore.remove(id);
      }
      if (typeof WorkModePdfReader !== 'undefined') {
        if (WorkModePdfReader.docsById && WorkModePdfReader.docsById[id]) {
          delete WorkModePdfReader.docsById[id];
        }
        if (WorkModePdfReader.currentDoc && WorkModePdfReader.currentDoc.id === id) {
          const remainIds = WorkModePdfReader.docsById ? Object.keys(WorkModePdfReader.docsById) : [];
          WorkModePdfReader.currentDoc = remainIds.length ? WorkModePdfReader.docsById[remainIds[remainIds.length - 1]] : null;
        }
      }
      if (typeof AppState !== 'undefined') {
        if (Array.isArray(AppState.stageDocs)) {
          AppState.stageDocs = AppState.stageDocs.filter(function (d) { return d && d.id !== id; });
        }
        if (AppState.stageActiveDoc && AppState.stageActiveDoc.id === id) {
          AppState.stageActiveDoc = (AppState.stageDocs && AppState.stageDocs.length) ? AppState.stageDocs[AppState.stageDocs.length - 1] : null;
        }
      }
      if (typeof UI !== 'undefined' && typeof UI.renderStageDocChip === 'function') {
        UI.renderStageDocChip();
      }
      if (this.activeItemId === id) {
        const _wOn = isWritingStudioEnabled();
        this.activeItemId = this.docs[0] ? this.docs[0].id : (_wOn && this.drafts[0] ? this.drafts[0].id : '');
        this.activeItemType = this.docs[0] ? 'read' : (_wOn && this.drafts[0] ? 'write' : 'read');
      }
      this.render();
      if (typeof UI !== 'undefined') {
        if (UI.activeOsSpace === 'memory' && typeof UI.renderOsMemorySpace === 'function') UI.renderOsMemorySpace();
        if (typeof UI.toast === 'function') {
          UI.toast(isZhRm ? '已移除会话引用并放入「记忆 → 文档归档」' : 'Removed from session & moved to Archived Docs', 'info');
        }
      }
    },

    render: function () {
      this.syncTaskIsland();
      this.updateHeaderMeta();
      this.renderReaderTabsDom();
      this.renderSidebarDom();
      this.renderMainPaneDom();
      this.syncSelectionPopoverDom();
      this.syncFloatingBubbleDom();
    }
  };

  globalScope.UnifiedStudio = UnifiedStudio;
  globalScope.ReadingWritingStudio = UnifiedStudio;
})(typeof window !== 'undefined' ? window : globalThis);
