/* ============================================================================
 * Ayuni Ollama Allowed Origins (OLLAMA_ORIGINS) In-App Setup Helper
 * - 仅在「工作台 → 模型与密钥」当前编辑/选中 Ollama 时展示（切到其他厂商立即隐藏）
 * - 固定输出正式站点来源（https://www.ayniw.io,https://ayniw.io）
 * - 自动识别当前系统（macOS / Windows / Linux），提供一键复制命令与浏览器提示
 * - 完整支持 7 语种切换
 * ============================================================================ */
(function initAyuniOllamaOriginsHelper(globalScope) {
  'use strict';

  const PROD_ORIGINS = 'https://www.ayniw.io,https://ayniw.io';

  function detectDefaultOs() {
    try {
      const ua = String(navigator.userAgent || '').toLowerCase();
      const pf = String(navigator.platform || '').toLowerCase();
      if (pf.indexOf('win') !== -1 || ua.indexOf('windows') !== -1) return 'windows';
      if (pf.indexOf('linux') !== -1 || (ua.indexOf('linux') !== -1 && ua.indexOf('android') === -1)) return 'linux';
      return 'macos';
    } catch (_) {
      return 'macos';
    }
  }

  function getLangBucket() {
    try {
      const raw = String(
        (typeof getLangCode === 'function' ? getLangCode() : '') ||
        (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) ||
        document.documentElement.lang ||
        navigator.language ||
        'zh-CN'
      ).toLowerCase();
      if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0) return 'zh-TW';
      if (raw.indexOf('zh') === 0) return 'zh-CN';
      if (raw.indexOf('ja') === 0) return 'ja';
      if (raw.indexOf('ko') === 0) return 'ko';
      if (raw.indexOf('fr') === 0) return 'fr';
      if (raw.indexOf('es') === 0) return 'es';
      return 'en';
    } catch (_) {
      return 'en';
    }
  }

  function getRecommendedOrigins() {
    return PROD_ORIGINS;
  }

  const COPY_MAP = {
    'zh-CN': {
      title: '访问本地 Ollama 必配：允许网页跨域来源（OLLAMA_ORIGINS）',
      badge: 'CORS 必配',
      lead: '浏览器安全策略要求本地 Ollama 显式放行网站域名。请在运行 Ollama 的电脑上配置环境变量后，彻底退出并重启 Ollama：',
      originsLabel: '推荐放行来源：',
      copyBtn: '复制命令',
      copiedBtn: '已复制',
      copyValBtn: '复制来源值',
      macosNote: '桌面端执行后，请从顶部菜单栏彻底退出 Ollama（Quit Ollama）再重新打开；若为终端手动启动，可直接运行：',
      windowsNote: '在 PowerShell 执行后，右键任务栏右下角 Ollama 图标退出并重新启动（也可在「系统环境变量」中手动新建用户变量 OLLAMA_ORIGINS）。',
      linuxNote: '执行 sudo systemctl edit ollama.service 添加以下内容，然后运行 sudo systemctl daemon-reload && sudo systemctl restart ollama：',
      browserTip: '浏览器提示：Chrome / Edge 支持从 HTTPS 网站直连 http://localhost:11434（首次若弹窗询问访问本地网络，点击允许即可）；Safari 会拦截 HTTPS 访问 HTTP localhost，建议使用 Chrome / Edge。'
    },
    'zh-TW': {
      title: '連線本機 Ollama 必設：允許網頁跨來源存取（OLLAMA_ORIGINS）',
      badge: 'CORS 必設',
      lead: '瀏覽器安全策略要求本機 Ollama 明確放行網站網域。請在執行 Ollama 的電腦上設定環境變數後，徹底結束並重新啟動 Ollama：',
      originsLabel: '建議放行來源：',
      copyBtn: '複製指令',
      copiedBtn: '已複製',
      copyValBtn: '複製來源值',
      macosNote: '桌面端執行後，請從上方選單列徹底結束 Ollama（Quit Ollama）再重新開啟；若為終端機手動啟動，可直接執行：',
      windowsNote: '在 PowerShell 執行後，右鍵系統匣 Ollama 圖示結束並重新啟動（也可於「系統環境變數」手動新增使用者變數 OLLAMA_ORIGINS）。',
      linuxNote: '執行 sudo systemctl edit ollama.service 加入以下內容，再執行 sudo systemctl daemon-reload && sudo systemctl restart ollama：',
      browserTip: '瀏覽器提示：Chrome / Edge 支援由 HTTPS 網站直連 http://localhost:11434（首次若跳出本機網路權限請點允許）；Safari 會攔截 HTTPS 連線 HTTP localhost，建議使用 Chrome / Edge。'
    },
    'en': {
      title: 'Required for Local Ollama: Configure Allowed Origins (OLLAMA_ORIGINS)',
      badge: 'CORS Setup',
      lead: 'Browsers block cross-origin requests to localhost:11434 unless Ollama explicitly allows this website origin. Set OLLAMA_ORIGINS on your machine, then fully quit and restart Ollama:',
      originsLabel: 'Recommended origins:',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      copyValBtn: 'Copy Origins',
      macosNote: 'After running this command, fully quit Ollama from the menu bar (Quit Ollama) and reopen it. For manual CLI startup, run:',
      windowsNote: 'Run in PowerShell, then right-click the Ollama tray icon to quit and restart it (or add User Environment Variable OLLAMA_ORIGINS in System Settings).',
      linuxNote: 'Run sudo systemctl edit ollama.service, paste the snippet below, then run sudo systemctl daemon-reload && sudo systemctl restart ollama:',
      browserTip: 'Browser note: Chrome & Edge allow HTTPS pages to reach http://localhost:11434 (click Allow if prompted for local network access). Safari blocks HTTPS-to-HTTP localhost requests.'
    },
    'ja': {
      title: 'ローカル Ollama 接続設定：許可オリジン（OLLAMA_ORIGINS）',
      badge: 'CORS 必須',
      lead: 'ブラウザから localhost:11434 へ接続するには、Ollama 側で当サイトのオリジンを許可する必要があります。設定後、Ollama を完全に終了して再起動してください：',
      originsLabel: '推奨オリジン値：',
      copyBtn: 'コピー',
      copiedBtn: 'コピー済',
      copyValBtn: '値をコピー',
      macosNote: '実行後、メニューバーから Ollama を完全に終了（Quit Ollama）して再起動してください。CLI で起動する場合：',
      windowsNote: 'PowerShell で実行後、タスクトレイの Ollama を終了して再起動してください（環境変数 OLLAMA_ORIGINS の手動設定も可）。',
      linuxNote: 'sudo systemctl edit ollama.service で以下を追加し、sudo systemctl daemon-reload && sudo systemctl restart ollama を実行：',
      browserTip: 'ブラウザ注意：Chrome / Edge は HTTPS から http://localhost:11434 への接続に対応しています。Safari は混在コンテンツとしてブロックするため Chrome / Edge を推奨します。'
    },
    'ko': {
      title: '로컬 Ollama 연결 필수 설정: 허용 출처(OLLAMA_ORIGINS)',
      badge: 'CORS 필수',
      lead: '브라우저에서 localhost:11434에 접근하려면 Ollama에서 현재 사이트 출처를 허용해야 합니다. 환경 변수를 설정한 뒤 Ollama를 완전히 종료하고 다시 시작하세요:',
      originsLabel: '권장 출처 값:',
      copyBtn: '복사',
      copiedBtn: '복사됨',
      copyValBtn: '출처 복사',
      macosNote: '명령 실행 후 상단 메뉴 막대에서 Ollama를 완전히 종료(Quit Ollama)하고 다시 실행하세요. 터미널 직접 실행 시:',
      windowsNote: 'PowerShell에서 실행한 뒤 작업 표시줄의 Ollama를 종료하고 재시작하세요(시스템 환경 변수 OLLAMA_ORIGINS 직접 추가 가능).',
      linuxNote: 'sudo systemctl edit ollama.service에 아래 내용을 추가한 뒤 sudo systemctl daemon-reload && sudo systemctl restart ollama 실행:',
      browserTip: '브라우저 안내: Chrome / Edge는 HTTPS에서 http://localhost:11434 직접 연결을 지원합니다. Safari는 혼합 콘텐츠를 차단하므로 Chrome / Edge 사용을 권장합니다.'
    },
    'fr': {
      title: 'Requis pour Ollama local : origines autorisées (OLLAMA_ORIGINS)',
      badge: 'CORS',
      lead: 'Les navigateurs bloquent les requêtes vers localhost:11434 si Ollama n’autorise pas explicitement ce site. Définissez OLLAMA_ORIGINS puis redémarrez complètement Ollama :',
      originsLabel: 'Origines recommandées :',
      copyBtn: 'Copier',
      copiedBtn: 'Copié',
      copyValBtn: 'Copier la valeur',
      macosNote: 'Après cette commande, quittez complètement Ollama depuis la barre des menus (Quit Ollama) puis relancez-le. En ligne de commande :',
      windowsNote: 'Exécutez dans PowerShell, puis quittez et relancez Ollama depuis la zone de notification (ou ajoutez la variable utilisateur OLLAMA_ORIGINS).',
      linuxNote: 'Exécutez sudo systemctl edit ollama.service, collez le bloc ci-dessous, puis sudo systemctl daemon-reload && sudo systemctl restart ollama :',
      browserTip: 'Navigateur : Chrome et Edge autorisent HTTPS vers http://localhost:11434. Safari bloque ces requêtes locales.'
    },
    'es': {
      title: 'Requerido para Ollama local: orígenes permitidos (OLLAMA_ORIGINS)',
      badge: 'CORS',
      lead: 'Los navegadores bloquean las peticiones a localhost:11434 salvo que Ollama permita este dominio. Configura OLLAMA_ORIGINS y reinicia Ollama por completo:',
      originsLabel: 'Orígenes recomendados:',
      copyBtn: 'Copiar',
      copiedBtn: 'Copiado',
      copyValBtn: 'Copiar valor',
      macosNote: 'Tras ejecutar el comando, cierra Ollama por completo desde la barra de menú (Quit Ollama) y vuelve a abrirlo. Desde terminal:',
      windowsNote: 'Ejecuta en PowerShell, luego cierra y reinicia Ollama desde la bandeja del sistema (o añade la variable de usuario OLLAMA_ORIGINS).',
      linuxNote: 'Ejecuta sudo systemctl edit ollama.service, añade lo siguiente y ejecuta sudo systemctl daemon-reload && sudo systemctl restart ollama:',
      browserTip: 'Navegador: Chrome y Edge permiten conectar desde HTTPS a http://localhost:11434. Safari bloquea estas conexiones locales.'
    }
  };

  function getCopy() {
    return COPY_MAP[getLangBucket()] || COPY_MAP['en'];
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    } catch (_) {}
  }

  function copyText(text, btnEl) {
    const c = getCopy();
    const origText = btnEl ? btnEl.textContent : '';
    const markDone = function () {
      if (!btnEl) return;
      btnEl.textContent = c.copiedBtn;
      btnEl.classList.add('is-copied');
      setTimeout(function () {
        btnEl.textContent = origText;
        btnEl.classList.remove('is-copied');
      }, 1600);
    };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(markDone).catch(function () {
        fallbackCopy(text);
        markDone();
      });
    } else {
      fallbackCopy(text);
      markDone();
    }
  }

  let selectedOs = detectDefaultOs();

  function buildCardInnerHtml(origins) {
    const c = getCopy();
    const cmdMacGui = 'launchctl setenv OLLAMA_ORIGINS "' + origins + '"';
    const cmdMacCli = 'OLLAMA_ORIGINS="' + origins + '" ollama serve';
    const cmdWin = '[System.Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "' + origins + '", "User")';
    const cmdLinux = '[Service]\nEnvironment="OLLAMA_ORIGINS=' + origins + '"';

    let bodyHtml = '';
    if (selectedOs === 'macos') {
      bodyHtml =
        '<div class="oo-cmd-row">' +
          '<code class="oo-code">' + escHtml(cmdMacGui) + '</code>' +
          '<button type="button" class="oo-copy-btn" data-oo-copy="' + escHtml(cmdMacGui) + '">' + escHtml(c.copyBtn) + '</button>' +
        '</div>' +
        '<p class="oo-note">' + escHtml(c.macosNote) + '</p>' +
        '<div class="oo-cmd-row">' +
          '<code class="oo-code">' + escHtml(cmdMacCli) + '</code>' +
          '<button type="button" class="oo-copy-btn" data-oo-copy="' + escHtml(cmdMacCli) + '">' + escHtml(c.copyBtn) + '</button>' +
        '</div>';
    } else if (selectedOs === 'windows') {
      bodyHtml =
        '<div class="oo-cmd-row">' +
          '<code class="oo-code">' + escHtml(cmdWin) + '</code>' +
          '<button type="button" class="oo-copy-btn" data-oo-copy="' + escHtml(cmdWin) + '">' + escHtml(c.copyBtn) + '</button>' +
        '</div>' +
        '<p class="oo-note">' + escHtml(c.windowsNote) + '</p>';
    } else {
      bodyHtml =
        '<p class="oo-note" style="margin-top:0;">' + escHtml(c.linuxNote) + '</p>' +
        '<div class="oo-cmd-row">' +
          '<pre class="oo-code oo-pre">' + escHtml(cmdLinux) + '</pre>' +
          '<button type="button" class="oo-copy-btn" data-oo-copy="' + escHtml(cmdLinux) + '">' + escHtml(c.copyBtn) + '</button>' +
        '</div>';
    }

    return (
      '<summary class="oo-summary">' +
        '<span class="oo-summary-left">' +
          '<span class="oo-badge">' + escHtml(c.badge) + '</span>' +
          '<span class="oo-title">' + escHtml(c.title) + '</span>' +
        '</span>' +
        '<svg class="oo-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
      '</summary>' +
      '<div class="oo-body">' +
        '<p class="oo-lead">' + escHtml(c.lead) + '</p>' +
        '<div class="oo-origins-bar">' +
          '<span class="oo-origins-label">' + escHtml(c.originsLabel) + '</span>' +
          '<code class="oo-origins-val">' + escHtml(origins) + '</code>' +
          '<button type="button" class="oo-copy-btn oo-copy-mini" data-oo-copy="' + escHtml(origins) + '">' + escHtml(c.copyValBtn) + '</button>' +
        '</div>' +
        '<div class="oo-os-tabs" role="tablist">' +
          '<button type="button" class="oo-os-tab ' + (selectedOs === 'macos' ? 'is-active' : '') + '" data-oo-os="macos">macOS</button>' +
          '<button type="button" class="oo-os-tab ' + (selectedOs === 'windows' ? 'is-active' : '') + '" data-oo-os="windows">Windows</button>' +
          '<button type="button" class="oo-os-tab ' + (selectedOs === 'linux' ? 'is-active' : '') + '" data-oo-os="linux">Linux</button>' +
        '</div>' +
        bodyHtml +
        '<div class="oo-browser-tip">' + escHtml(c.browserTip) + '</div>' +
      '</div>'
    );
  }

  function renderCardInto(cardEl) {
    if (!cardEl) return;
    const origins = getRecommendedOrigins();
    cardEl.innerHTML = buildCardInnerHtml(origins);

    cardEl.querySelectorAll('[data-oo-os]').forEach(function (tab) {
      tab.addEventListener('click', function () {
        selectedOs = tab.getAttribute('data-oo-os') || 'macos';
        renderCardInto(cardEl);
      });
    });

    cardEl.querySelectorAll('[data-oo-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const val = btn.getAttribute('data-oo-copy') || '';
        if (val) copyText(val, btn);
      });
    });
  }

  function getEditingProviderId() {
    const provSel = document.getElementById('msProviderSelect');
    if (provSel && provSel.value) return String(provSel.value);
    if (typeof UI !== 'undefined' && UI && UI._msEditingProviderId) return String(UI._msEditingProviderId);
    if (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.activeProvider) {
      return String(AppState.settings.activeProvider);
    }
    return '';
  }

  function syncWorkspaceOllamaCard() {
    const tabModel = document.getElementById('tab-model');
    if (!tabModel) return;
    const editingId = getEditingProviderId();
    const isOllama = editingId.toLowerCase() === 'ollama';

    let card = document.getElementById('msOllamaOriginsCard');
    if (!isOllama) {
      if (card) card.classList.add('hidden');
      return;
    }

    if (!card) {
      card = document.createElement('details');
      card.id = 'msOllamaOriginsCard';
      card.className = 'ollama-origins-card';
      card.open = true;
      const advEl = document.getElementById('msAdvancedDetails');
      if (advEl && advEl.parentNode) {
        advEl.parentNode.insertBefore(card, advEl);
      } else {
        const soft = tabModel.querySelector('.glass-soft');
        if (soft) soft.appendChild(card);
      }
    }
    card.classList.remove('hidden');
    renderCardInto(card);
  }

  function wrapUIHooks() {
    if (typeof UI === 'undefined' || !UI || UI.__ayuniOllamaOriginsPatched) return;
    if (typeof UI.renderModelTab === 'function') {
      const origModelTab = UI.renderModelTab;
      UI.renderModelTab = function () {
        const res = origModelTab.apply(this, arguments);
        syncWorkspaceOllamaCard();
        return res;
      };
    }
    UI.__ayuniOllamaOriginsPatched = true;
  }

  function boot() {
    wrapUIHooks();
    syncWorkspaceOllamaCard();

    ['topLangSelect', 'welcomeLangSelect', 'wsLangSelect'].forEach(function (id) {
      const sel = document.getElementById(id);
      if (sel) {
        sel.addEventListener('change', function () {
          setTimeout(syncWorkspaceOllamaCard, 60);
        });
      }
    });
  }

  wrapUIHooks();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})(window);
