'use strict';

/* ============================================================================
 * RemoteMdService — 远程 Markdown (.md / .markdown) 拉取、校验、上传分支菜单与弹窗
 * - 严格仅支持 .md / .markdown 格式
 * - 自动将 GitHub blob 链接转换为 raw.githubusercontent.com 直链
 * - 优先浏览器直连 fetch；遇 CORS 受限时自动降级走同源 /api/fetch?mode=raw_md
 * ============================================================================ */
(function initRemoteMdService(globalScope) {
  const MAX_CHARS = 200000;
  const DIRECT_TIMEOUT_MS = 12000;
  const PROXY_TIMEOUT_MS = 14000;

  function langCode() {
    try {
      if (typeof getLangCode === 'function') return String(getLangCode() || 'zh-CN');
    } catch (_) {}
    try {
      if (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.lang) {
        return String(AppState.settings.lang);
      }
    } catch (_) {}
    return 'zh-CN';
  }

  function tr7(map) {
    if (typeof UI !== 'undefined' && typeof UI.tr5 === 'function') {
      return UI.tr5(map);
    }
    const lc = langCode();
    if (map[lc]) return map[lc];
    if (/^zh[-_]?(tw|hk|mo)/i.test(lc) && map['zh-TW']) return map['zh-TW'];
    if (/^zh/i.test(lc) && map['zh-CN']) return map['zh-CN'];
    if (/^ja/i.test(lc) && map.ja) return map.ja;
    if (/^ko/i.test(lc) && map.ko) return map.ko;
    if (/^fr/i.test(lc) && map.fr) return map.fr;
    if (/^es/i.test(lc) && map.es) return map.es;
    return map.en || map['zh-CN'] || '';
  }

  function escHtml(s) {
    if (typeof UI !== 'undefined' && typeof UI.escapeHtml === 'function') {
      return UI.escapeHtml(s);
    }
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) {
      throw new Error(tr7({
        'zh-CN': '请输入远程 Markdown 文档链接（.md）',
        'zh-TW': '請輸入遠端 Markdown 文件連結（.md）',
        'en': 'Please enter a remote Markdown document URL (.md).',
        'ja': 'リモート Markdown（.md）の URL を入力してください。',
        'ko': '원격 Markdown(.md) 문서 URL을 입력해 주세요.',
        'fr': 'Veuillez saisir l’URL d’un document Markdown (.md).',
        'es': 'Introduce la URL de un documento Markdown (.md).'
      }));
    }
    let u;
    try {
      u = new URL(trimmed);
    } catch (_) {
      throw new Error(tr7({
        'zh-CN': '链接格式无效，请输入完整的 http:// 或 https:// 地址',
        'zh-TW': '連結格式無效，請輸入完整的 http:// 或 https:// 位址',
        'en': 'Invalid URL. Please enter a full http:// or https:// address.',
        'ja': 'URL 形式が無効です。http:// または https:// から始まる URL を入力してください。',
        'ko': '유효하지 않은 URL입니다. http:// 또는 https:// 전체 주소를 입력하세요.',
        'fr': 'URL invalide. Veuillez saisir une adresse complète en http:// ou https://.',
        'es': 'URL no válida. Introduce una dirección completa con http:// o https://.'
      }));
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      throw new Error(tr7({
        'zh-CN': '仅支持 http 或 https 协议的远程链接',
        'zh-TW': '僅支援 http 或 https 協定的遠端連結',
        'en': 'Only http:// and https:// URLs are supported.',
        'ja': 'http:// または https:// のリンクのみ対応しています。',
        'ko': 'http:// 또는 https:// 링크만 지원합니다.',
        'fr': 'Seuls les liens http:// et https:// sont pris en charge.',
        'es': 'Solo se admiten enlaces http:// o https://.'
      }));
    }

    // 自动转换 GitHub blob 链接 -> raw.githubusercontent.com
    if (u.hostname.toLowerCase() === 'github.com') {
      const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/(.+)$/);
      if (m) {
        u = new URL('https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3]);
      }
    }

    if (!/\.(md|markdown)$/i.test(u.pathname)) {
      throw new Error(tr7({
        'zh-CN': '远程文档仅支持 .md / .markdown 格式',
        'zh-TW': '遠端文件僅支援 .md / .markdown 格式',
        'en': 'Remote documents only support .md / .markdown format.',
        'ja': 'リモートドキュメントは .md / .markdown 形式のみ対応しています。',
        'ko': '원격 문서는 .md / .markdown 형식만 지원합니다.',
        'fr': 'Les documents distants ne prennent en charge que le format .md / .markdown.',
        'es': 'Los documentos remotos solo admiten el formato .md / .markdown.'
      }));
    }

    return u;
  }

  function createCancelError() {
    const err = new Error('Cancelled');
    err.name = 'AbortError';
    err.userCancelled = true;
    return err;
  }

  function linkExternalSignal(controller, externalSignal) {
    if (!externalSignal) return function () {};
    if (externalSignal.aborted) {
      try { controller.abort(); } catch (_) {}
      return function () {};
    }
    const onAbort = function () {
      try { controller.abort(); } catch (_) {}
    };
    externalSignal.addEventListener('abort', onAbort, { once: true });
    return function () {
      try { externalSignal.removeEventListener('abort', onAbort); } catch (_) {}
    };
  }

  async function fetchDirectText(urlStr, externalSignal) {
    if (externalSignal && externalSignal.aborted) throw createCancelError();
    const controller = new AbortController();
    const unlink = linkExternalSignal(controller, externalSignal);
    const timer = setTimeout(function () { controller.abort(); }, DIRECT_TIMEOUT_MS);
    try {
      const res = await fetch(urlStr, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        headers: { 'Accept': 'text/markdown, text/plain;q=0.9, */*;q=0.5' },
        signal: controller.signal
      });
      if (!res.ok) {
        const httpErr = new Error('HTTP ' + res.status);
        httpErr.httpStatus = res.status;
        throw httpErr;
      }
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html') || ct.includes('application/pdf') || ct.startsWith('image/')) {
        const typeErr = new Error(tr7({
          'zh-CN': '目标链接返回的不是 Markdown 纯文本（Content-Type: ' + ct + '）',
          'zh-TW': '目標連結回傳的不是 Markdown 純文字（Content-Type: ' + ct + '）',
          'en': 'The URL did not return Markdown text (Content-Type: ' + ct + ').',
          'ja': 'リンク先が Markdown テキストではありません（Content-Type: ' + ct + '）。',
          'ko': '링크가 Markdown 텍스트를 반환하지 않았습니다 (Content-Type: ' + ct + ').',
          'fr': 'L’URL n’a pas renvoyé de texte Markdown (Content-Type : ' + ct + ').',
          'es': 'La URL no devolvió texto Markdown (Content-Type: ' + ct + ').'
        }));
        typeErr.nonRetryable = true;
        throw typeErr;
      }
      return await res.text();
    } catch (err) {
      if (externalSignal && externalSignal.aborted) throw createCancelError();
      throw err;
    } finally {
      clearTimeout(timer);
      unlink();
    }
  }

  async function fetchViaProxy(urlStr, externalSignal) {
    if (externalSignal && externalSignal.aborted) throw createCancelError();
    if (typeof window === 'undefined' || !window.location || !/^https?:$/i.test(window.location.protocol)) {
      return null;
    }
    const controller = new AbortController();
    const unlink = linkExternalSignal(controller, externalSignal);
    const timer = setTimeout(function () { controller.abort(); }, PROXY_TIMEOUT_MS);
    try {
      const proxyUrl = '/api/fetch?mode=raw_md&url=' + encodeURIComponent(urlStr);
      const res = await fetch(proxyUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
      const data = await res.json().catch(function () { return null; });
      if (!res.ok || !data || !data.ok || typeof data.text !== 'string') {
        const errMsg = (data && data.error) ? String(data.error) : ('HTTP ' + res.status);
        throw new Error(errMsg);
      }
      return data.text;
    } catch (err) {
      if (externalSignal && externalSignal.aborted) throw createCancelError();
      throw err;
    } finally {
      clearTimeout(timer);
      unlink();
    }
  }

  function renderMdSafe(text) {
    if (!text) return '';
    if (typeof UI !== 'undefined' && typeof UI.renderMarkdown === 'function') {
      return UI.renderMarkdown(text);
    }
    if (typeof window !== 'undefined' && window.marked && typeof window.marked.parse === 'function') {
      const rawHtml = window.marked.parse(text, { gfm: true, breaks: true });
      return (window.DOMPurify && typeof window.DOMPurify.sanitize === 'function')
        ? window.DOMPurify.sanitize(rawHtml)
        : rawHtml;
    }
    return '';
  }

  async function fetchMarkdown(rawUrl, opts) {
    const externalSignal = (opts && opts.signal) ? opts.signal : null;
    if (externalSignal && externalSignal.aborted) throw createCancelError();
    const t0 = Date.now();
    const urlObj = normalizeUrl(rawUrl);
    const targetUrl = urlObj.href;

    let rawText = '';
    let via = 'direct';
    let directErr = null;

    try {
      rawText = await fetchDirectText(targetUrl, externalSignal);
    } catch (err) {
      directErr = err;
      if ((err && err.userCancelled) || (externalSignal && externalSignal.aborted)) {
        throw createCancelError();
      }
      if (err && err.nonRetryable) {
        throw err;
      }
      // 遇 CORS 或直连失败时尝试同源 /api/fetch?mode=raw_md 降级
      try {
        const proxied = await fetchViaProxy(targetUrl, externalSignal);
        if (typeof proxied === 'string' && proxied.trim()) {
          rawText = proxied;
          via = 'proxy';
        } else {
          throw err;
        }
      } catch (proxyErr) {
        if ((proxyErr && proxyErr.userCancelled) || (externalSignal && externalSignal.aborted)) {
          throw createCancelError();
        }
        const reason = (directErr && directErr.name === 'AbortError')
          ? tr7({
              'zh-CN': '远程文档拉取超时，请检查网络或链接是否可访问',
              'zh-TW': '遠端文件擷取逾時，請檢查網路或連結是否可存取',
              'en': 'Request timed out. Please check your network or URL availability.',
              'ja': 'タイムアウトしました。ネットワークまたは URL を確認してください。',
              'ko': '요청 시간이 초과되었습니다. 네트워크나 URL을 확인해 주세요.',
              'fr': 'Délai dépassé. Vérifiez votre connexion ou l’URL.',
              'es': 'Tiempo de espera agotado. Comprueba la red o la URL.'
            })
          : tr7({
              'zh-CN': '无法读取该远程 Markdown 文档（可能是目标站点未开放跨域、链接失效或需要登录）',
              'zh-TW': '無法讀取該遠端 Markdown 文件（可能是目標站點未開放跨網域、連結失效或需要登入）',
              'en': 'Could not fetch this remote Markdown file (CORS blocked, broken link, or login required).',
              'ja': 'リモート Markdown を読み込めませんでした（CORS 制限、リンク切れ、またはログインが必要です）。',
              'ko': '원격 Markdown 문서를 불러올 수 없습니다(CORS 차단, 링크 오류 또는 로그인 필요).',
              'fr': 'Impossible de récupérer ce fichier Markdown distant (CORS bloqué, lien invalide ou connexion requise).',
              'es': 'No se pudo obtener este archivo Markdown remoto (CORS bloqueado, enlace roto o requiere inicio de sesión).'
            });
        throw new Error(reason);
      }
    }

    const cleanText = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!cleanText) {
      throw new Error(tr7({
        'zh-CN': '远程 Markdown 文档内容为空',
        'zh-TW': '遠端 Markdown 文件內容為空',
        'en': 'The remote Markdown document is empty.',
        'ja': 'リモート Markdown ドキュメントが空です。',
        'ko': '원격 Markdown 문서 내용이 비어 있습니다.',
        'fr': 'Le document Markdown distant est vide.',
        'es': 'El documento Markdown remoto está vacío.'
      }));
    }
    if (/^\s*<(?:!doctype\s+html|html\b)/i.test(cleanText)) {
      throw new Error(tr7({
        'zh-CN': '检测到返回内容为 HTML 网页，请提供 Markdown 原始直链（Raw URL）',
        'zh-TW': '偵測到回傳內容為 HTML 網頁，請提供 Markdown 原始直連（Raw URL）',
        'en': 'The URL returned an HTML webpage instead of raw Markdown. Please use a raw .md link.',
        'ja': 'HTML ページが返されました。Markdown の Raw URL を指定してください。',
        'ko': 'HTML 웹페이지가 반환되었습니다. Markdown 원본(Raw) URL을 입력해 주세요.',
        'fr': 'Une page HTML a été renvoyée. Veuillez fournir un lien Markdown brut (Raw URL).',
        'es': 'Se devolvió una página HTML. Proporciona un enlace directo (Raw URL) al archivo .md.'
      }));
    }

    const truncated = cleanText.length > MAX_CHARS;
    const text = truncated ? cleanText.slice(0, MAX_CHARS) : cleanText;
    let fileName = 'remote.md';
    try {
      fileName = decodeURIComponent(urlObj.pathname.split('/').pop() || 'remote.md');
    } catch (_) {}
    if (!/\.(md|markdown)$/i.test(fileName)) {
      fileName = fileName + '.md';
    }

    const mdHtml = renderMdSafe(text);

    return {
      fileName: fileName,
      sourceUrl: targetUrl,
      text: text,
      mdHtml: mdHtml,
      truncated: truncated,
      via: via,
      info: {
        isTxt: true,
        isMd: true,
        isRemote: true,
        sourceUrl: targetUrl,
        mdHtml: mdHtml,
        truncated: truncated,
        elapsedMs: Date.now() - t0
      }
    };
  }

  /* ==================== 1. 上传方式分支菜单（本地文档 / 远程 MD） ==================== */
  let _activePopover = null;
  let _activePopoverCleanup = null;

  function closeUploadChoicePopover() {
    if (_activePopoverCleanup) {
      try { _activePopoverCleanup(); } catch (_) {}
      _activePopoverCleanup = null;
    }
    if (_activePopover) {
      try { _activePopover.remove(); } catch (_) {}
      _activePopover = null;
    }
  }

  function openUploadChoicePopover(anchorEl, opts) {
    const options = opts || {};
    if (_activePopover && _activePopover._anchorEl === anchorEl) {
      closeUploadChoicePopover();
      return;
    }
    closeUploadChoicePopover();

    const pop = document.createElement('div');
    pop.id = 'aynUploadChoicePopover';
    pop.className = 'ayn-upload-choice-popover';
    pop.setAttribute('role', 'menu');
    pop._anchorEl = anchorEl;

    const localTitle = tr7({
      'zh-CN': '上传本地文档',
      'zh-TW': '上傳本機文件',
      'en': 'Upload Local File',
      'ja': 'ローカルファイルをアップロード',
      'ko': '로컬 문서 업로드',
      'fr': 'Importer un fichier local',
      'es': 'Subir documento local'
    });
    const localSub = 'PDF / MD / TXT / Word / Excel';
    const remoteTitle = tr7({
      'zh-CN': '导入远程文档',
      'zh-TW': '匯入遠端文件',
      'en': 'Import Remote Document',
      'ja': 'リモートドキュメントを読み込む',
      'ko': '원격 문서 불러오기',
      'fr': 'Importer un document distant',
      'es': 'Importar documento remoto'
    });
    const remoteSub = tr7({
      'zh-CN': '仅支持 .md / .markdown 链接',
      'zh-TW': '僅支援 .md / .markdown 連結',
      'en': 'Only .md / .markdown URLs',
      'ja': '.md / .markdown のみ対応',
      'ko': '.md / .markdown 링크만 지원',
      'fr': 'Uniquement .md / .markdown',
      'es': 'Solo enlaces .md / .markdown'
    });

    pop.innerHTML =
      '<button type="button" class="ayn-upload-choice-item" data-upload-choice="local" role="menuitem">' +
        '<span class="ayn-upload-choice-icon" aria-hidden="true">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>' +
        '</span>' +
        '<span class="ayn-upload-choice-text">' +
          '<span class="ayn-upload-choice-title">' + escHtml(localTitle) + '</span>' +
          '<span class="ayn-upload-choice-sub">' + escHtml(localSub) + '</span>' +
        '</span>' +
      '</button>' +
      '<button type="button" class="ayn-upload-choice-item" data-upload-choice="remote" role="menuitem">' +
        '<span class="ayn-upload-choice-icon" aria-hidden="true">' +
          '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>' +
        '</span>' +
        '<span class="ayn-upload-choice-text">' +
          '<span class="ayn-upload-choice-title">' + escHtml(remoteTitle) + ' <span class="ayn-upload-md-badge">MD</span></span>' +
          '<span class="ayn-upload-choice-sub">' + escHtml(remoteSub) + '</span>' +
        '</span>' +
      '</button>';

    document.body.appendChild(pop);
    _activePopover = pop;

    const rect = anchorEl && anchorEl.getBoundingClientRect ? anchorEl.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, bottom: window.innerHeight / 2, width: 0 };
    const popW = pop.offsetWidth || 242;
    const popH = pop.offsetHeight || 112;
    const margin = 10;

    let left = rect.left;
    if (left + popW > window.innerWidth - margin) {
      left = Math.max(margin, window.innerWidth - popW - margin);
    }
    if (left < margin) left = margin;

    let top = rect.top - popH - 8;
    if (top < margin) {
      top = Math.min(window.innerHeight - popH - margin, rect.bottom + 8);
    }
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';

    pop.querySelector('[data-upload-choice="local"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      closeUploadChoicePopover();
      if (typeof options.onLocal === 'function') options.onLocal();
    });
    pop.querySelector('[data-upload-choice="remote"]').addEventListener('click', function (ev) {
      ev.stopPropagation();
      closeUploadChoicePopover();
      if (typeof options.onRemote === 'function') options.onRemote();
    });

    const onOutside = function (ev) {
      if (pop.contains(ev.target)) return;
      if (anchorEl && anchorEl.contains && anchorEl.contains(ev.target)) return;
      closeUploadChoicePopover();
    };
    const onKey = function (ev) {
      if (ev.key === 'Escape') closeUploadChoicePopover();
    };
    setTimeout(function () {
      document.addEventListener('mousedown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', closeUploadChoicePopover, { once: true });
    }, 0);

    _activePopoverCleanup = function () {
      document.removeEventListener('mousedown', onOutside, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', closeUploadChoicePopover);
    };
  }

  /* ==================== 2. 远程 Markdown URL 输入弹窗 ==================== */
  let _modalEl = null;
  let _onLoadedCallback = null;
  let _activeReqId = 0;
  let _activeAbortCtrl = null;
  let _modalBusy = false;
  let _defaultSubmitLabel = '';

  function resetModalControls() {
    _modalBusy = false;
    if (!_modalEl) return;
    const inp = _modalEl.querySelector('#aynRemoteMdUrlInput');
    const btn = _modalEl.querySelector('#aynRemoteMdSubmitBtn');
    if (inp) inp.disabled = false;
    if (btn) {
      btn.disabled = false;
      if (_defaultSubmitLabel) btn.textContent = _defaultSubmitLabel;
    }
  }

  function abortInFlightModalRequest() {
    _activeReqId++;
    if (_activeAbortCtrl) {
      try { _activeAbortCtrl.abort(); } catch (_) {}
      _activeAbortCtrl = null;
    }
    resetModalControls();
  }

  function ensureModalDom() {
    if (_modalEl && document.body.contains(_modalEl)) return _modalEl;
    const el = document.createElement('div');
    el.id = 'aynRemoteMdModal';
    el.className = 'ayn-remote-md-backdrop hidden';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML =
      '<div class="ayn-remote-md-card">' +
        '<div class="ayn-remote-md-header">' +
          '<div class="ayn-remote-md-title-row">' +
            '<span class="ayn-upload-md-badge is-lg">MD</span>' +
            '<h3 id="aynRemoteMdTitle" class="ayn-remote-md-title"></h3>' +
          '</div>' +
          '<button type="button" id="aynRemoteMdCloseBtn" class="ayn-remote-md-close" aria-label="Close">×</button>' +
        '</div>' +
        '<p id="aynRemoteMdDesc" class="ayn-remote-md-desc"></p>' +
        '<div class="ayn-remote-md-field">' +
          '<input id="aynRemoteMdUrlInput" type="url" class="field-input ayn-remote-md-input" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />' +
        '</div>' +
        '<div id="aynRemoteMdError" class="ayn-remote-md-error hidden" role="alert"></div>' +
        '<div class="ayn-remote-md-footer">' +
          '<button type="button" id="aynRemoteMdCancelBtn" class="btn-ghost"></button>' +
          '<button type="button" id="aynRemoteMdSubmitBtn" class="btn-primary"></button>' +
        '</div>' +
      '</div>';

    document.body.appendChild(el);
    _modalEl = el;

    const closeModal = function () {
      abortInFlightModalRequest();
      el.classList.add('hidden');
      _onLoadedCallback = null;
    };

    el.addEventListener('click', function (ev) {
      if (ev.target === el) closeModal();
    });
    el.querySelector('#aynRemoteMdCloseBtn').addEventListener('click', closeModal);
    el.querySelector('#aynRemoteMdCancelBtn').addEventListener('click', closeModal);

    const urlInput = el.querySelector('#aynRemoteMdUrlInput');
    const errEl = el.querySelector('#aynRemoteMdError');
    const submitBtn = el.querySelector('#aynRemoteMdSubmitBtn');

    const doSubmit = async function () {
      if (_modalBusy) return;
      const rawUrl = String(urlInput.value || '').trim();
      errEl.textContent = '';
      errEl.classList.add('hidden');

      try {
        normalizeUrl(rawUrl);
      } catch (vErr) {
        errEl.textContent = vErr && vErr.message ? vErr.message : String(vErr);
        errEl.classList.remove('hidden');
        urlInput.focus();
        return;
      }

      const reqId = ++_activeReqId;
      const abortCtrl = new AbortController();
      _activeAbortCtrl = abortCtrl;
      _modalBusy = true;
      submitBtn.disabled = true;
      urlInput.disabled = true;
      submitBtn.textContent = tr7({
        'zh-CN': '正在加载…',
        'zh-TW': '正在載入…',
        'en': 'Loading…',
        'ja': '読み込み中…',
        'ko': '불러오는 중…',
        'fr': 'Chargement…',
        'es': 'Cargando…'
      });

      try {
        const docData = await fetchMarkdown(rawUrl, { signal: abortCtrl.signal });
        if (reqId !== _activeReqId || abortCtrl.signal.aborted) return;
        const cb = _onLoadedCallback;
        closeModal();
        if (typeof cb === 'function') {
          await cb(docData);
        }
      } catch (err) {
        if (reqId !== _activeReqId || (err && err.userCancelled) || abortCtrl.signal.aborted) return;
        errEl.textContent = err && err.message ? err.message : String(err);
        errEl.classList.remove('hidden');
      } finally {
        if (reqId === _activeReqId) {
          if (_activeAbortCtrl === abortCtrl) _activeAbortCtrl = null;
          resetModalControls();
        }
      }
    };

    submitBtn.addEventListener('click', doSubmit);
    urlInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        doSubmit();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeModal();
      }
    });
    urlInput.addEventListener('input', function () {
      if (!errEl.classList.contains('hidden')) {
        errEl.classList.add('hidden');
        errEl.textContent = '';
      }
    });

    return el;
  }

  function openImportModal(opts) {
    const options = opts || {};
    const el = ensureModalDom();
    abortInFlightModalRequest();
    _onLoadedCallback = typeof options.onLoaded === 'function' ? options.onLoaded : null;

    el.querySelector('#aynRemoteMdTitle').textContent = tr7({
      'zh-CN': '导入远程 Markdown 文档',
      'zh-TW': '匯入遠端 Markdown 文件',
      'en': 'Import Remote Markdown',
      'ja': 'リモート Markdown をインポート',
      'ko': '원격 Markdown 문서 불러오기',
      'fr': 'Importer un document Markdown distant',
      'es': 'Importar documento Markdown remoto'
    });
    el.querySelector('#aynRemoteMdDesc').textContent = tr7({
      'zh-CN': '仅支持 .md / .markdown 格式的远程链接（自动兼容 GitHub 文件链接与 Raw 直链）。',
      'zh-TW': '僅支援 .md / .markdown 格式的遠端連結（自動相容 GitHub 檔案連結與 Raw 直連）。',
      'en': 'Only .md / .markdown URLs are supported (GitHub file links and raw URLs work automatically).',
      'ja': '.md / .markdown 形式の URL のみ対応しています（GitHub のファイルリンクも自動変換されます）。',
      'ko': '.md / .markdown 형식의 URL만 지원합니다(GitHub 파일 링크 자동 변환 지원).',
      'fr': 'Seules les URL .md / .markdown sont prises en charge (les liens GitHub sont convertis automatiquement).',
      'es': 'Solo se admiten enlaces .md / .markdown (los enlaces de GitHub se convierten automáticamente).'
    });
    el.querySelector('#aynRemoteMdCancelBtn').textContent = tr7({
      'zh-CN': '取消', 'zh-TW': '取消', 'en': 'Cancel', 'ja': 'キャンセル', 'ko': '취소', 'fr': 'Annuler', 'es': 'Cancelar'
    });
    _defaultSubmitLabel = tr7({
      'zh-CN': '加载并导入', 'zh-TW': '載入並匯入', 'en': 'Load & Import', 'ja': '読み込んで追加', 'ko': '불러오기', 'fr': 'Charger et importer', 'es': 'Cargar e importar'
    });
    el.querySelector('#aynRemoteMdSubmitBtn').textContent = _defaultSubmitLabel;

    const inp = el.querySelector('#aynRemoteMdUrlInput');
    inp.placeholder = 'https://raw.githubusercontent.com/.../README.md';
    inp.value = String(options.initialUrl || '');
    const errEl = el.querySelector('#aynRemoteMdError');
    errEl.textContent = '';
    errEl.classList.add('hidden');

    el.classList.remove('hidden');
    setTimeout(function () {
      try { inp.focus(); } catch (_) {}
    }, 30);
  }

  globalScope.RemoteMdService = {
    normalizeUrl: normalizeUrl,
    fetchMarkdown: fetchMarkdown,
    openUploadChoicePopover: openUploadChoicePopover,
    closeUploadChoicePopover: closeUploadChoicePopover,
    openImportModal: openImportModal
  };
})(typeof window !== 'undefined' ? window : globalThis);
