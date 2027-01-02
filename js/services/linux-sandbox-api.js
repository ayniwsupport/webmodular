/* ============================================================================
 * Ayuni Linux Sandbox API Client + 7-Language Dismissible Input-Top Banner
 * - 仅 Linux 沙箱任务需要登录 + 注册专属 @username；普通网页查询任务零门禁
 * - 对话流中不再插入门禁卡片，改为 7 语种自然语言提示 + 输入框顶部可关闭 Banner
 * - Reads JWT exclusively from localStorage['site_auth_token']
 * ============================================================================ */
(function initLinuxSandboxAPI(globalScope) {
  'use strict';

  const TOKEN_KEY = 'site_auth_token';
  const OVERRIDE_BASE_KEY = 'ayn_sandbox_api_base';
  const BANNER_DISMISS_KEY = 'ayn_sandbox_banner_dismissed';
  let pendingTaskPayload = null;
  let authWatcherTimer = 0;
  let bannerSyncTimer = 0;

  const SB_I18N = {
    'zh-CN': {
      bannerNeedLogin: '注册用户名，解锁 Linux 沙箱任务',
      bannerNeedLoginCta: '登录 / 注册',
      bannerNeedUsername: '注册用户名，解锁 Linux 沙箱任务',
      bannerNeedUsernameCta: '注册用户名',
      bannerCloseAria: '关闭提示',
      gateNeedLogin: '请先登录并注册用户名，即可解锁 Linux 沙箱任务。',
      gateNeedUsername: '请先注册用户名，即可解锁 Linux 沙箱任务。',
      resumeToast: '已就绪（@{username}），继续执行沙箱任务：{title}',
      defaultTaskTitle: '沙箱任务',
      errAuthRequired: '请先登录并注册用户名，解锁 Linux 沙箱任务',
      errUsernameRequired: '请先注册用户名，解锁 Linux 沙箱任务',
      errSessionExpired: '登录已失效，请重新登录',
      errTimeout: '沙箱请求超时',
      errNetwork: '无法连接沙箱服务：{msg}'
    },
    'zh-TW': {
      bannerNeedLogin: '註冊用戶名，解鎖 Linux 沙箱任務',
      bannerNeedLoginCta: '登入 / 註冊',
      bannerNeedUsername: '註冊用戶名，解鎖 Linux 沙箱任務',
      bannerNeedUsernameCta: '註冊用戶名',
      bannerCloseAria: '關閉提示',
      gateNeedLogin: '請先登入並註冊用戶名，即可解鎖 Linux 沙箱任務。',
      gateNeedUsername: '請先註冊用戶名，即可解鎖 Linux 沙箱任務。',
      resumeToast: '已就緒（@{username}），繼續執行沙箱任務：{title}',
      defaultTaskTitle: '沙箱任務',
      errAuthRequired: '請先登入並註冊用戶名，解鎖 Linux 沙箱任務',
      errUsernameRequired: '請先註冊用戶名，解鎖 Linux 沙箱任務',
      errSessionExpired: '登入已失效，請重新登入',
      errTimeout: '沙箱請求逾時',
      errNetwork: '無法連線沙箱服務：{msg}'
    },
    'en': {
      bannerNeedLogin: 'Register a username to unlock Linux Sandbox tasks',
      bannerNeedLoginCta: 'Sign in',
      bannerNeedUsername: 'Register a username to unlock Linux Sandbox tasks',
      bannerNeedUsernameCta: 'Register',
      bannerCloseAria: 'Dismiss',
      gateNeedLogin: 'Sign in and register a username to unlock Linux Sandbox tasks.',
      gateNeedUsername: 'Register a username to unlock Linux Sandbox tasks.',
      resumeToast: 'Ready (@{username}). Resuming sandbox task: {title}',
      defaultTaskTitle: 'Sandbox task',
      errAuthRequired: 'Sign in and register a username to unlock Linux Sandbox tasks.',
      errUsernameRequired: 'Register a username to unlock Linux Sandbox tasks.',
      errSessionExpired: 'Session expired. Please sign in again.',
      errTimeout: 'Sandbox request timed out.',
      errNetwork: 'Unable to reach sandbox service: {msg}'
    },
    'ja': {
      bannerNeedLogin: 'ユーザー名を登録して Linux サンドボックスタスクを解放',
      bannerNeedLoginCta: 'ログイン / 登録',
      bannerNeedUsername: 'ユーザー名を登録して Linux サンドボックスタスクを解放',
      bannerNeedUsernameCta: 'ユーザー名登録',
      bannerCloseAria: '閉じる',
      gateNeedLogin: 'ログインしてユーザー名を登録すると、Linux サンドボックスタスクが利用できます。',
      gateNeedUsername: 'ユーザー名を登録すると、Linux サンドボックスタスクが利用できます。',
      resumeToast: '準備完了（@{username}）。タスクを再開します：{title}',
      defaultTaskTitle: 'サンドボックスタスク',
      errAuthRequired: 'ログインしてユーザー名を登録すると Linux サンドボックスが利用できます。',
      errUsernameRequired: 'ユーザー名を登録すると Linux サンドボックスが利用できます。',
      errSessionExpired: 'セッションの有効期限が切れました。再度ログインしてください。',
      errTimeout: 'サンドボックスのリクエストがタイムアウトしました。',
      errNetwork: 'サンドボックスサービスに接続できません：{msg}'
    },
    'ko': {
      bannerNeedLogin: '사용자 이름을 등록해 Linux 샌드박스 작업 잠금 해제',
      bannerNeedLoginCta: '로그인 / 등록',
      bannerNeedUsername: '사용자 이름을 등록해 Linux 샌드박스 작업 잠금 해제',
      bannerNeedUsernameCta: '사용자 이름 등록',
      bannerCloseAria: '닫기',
      gateNeedLogin: '로그인 후 사용자 이름을 등록하면 Linux 샌드박스 작업을 사용할 수 있습니다.',
      gateNeedUsername: '사용자 이름을 등록하면 Linux 샌드박스 작업을 사용할 수 있습니다.',
      resumeToast: '준비 완료(@{username}). 샌드박스 작업을 재개합니다: {title}',
      defaultTaskTitle: '샌드박스 작업',
      errAuthRequired: '로그인 후 사용자 이름을 등록하면 Linux 샌드박스를 사용할 수 있습니다.',
      errUsernameRequired: '사용자 이름을 등록하면 Linux 샌드박스를 사용할 수 있습니다.',
      errSessionExpired: '로그인이 만료되었습니다. 다시 로그인해 주세요.',
      errTimeout: '샌드박스 요청 시간이 초과되었습니다.',
      errNetwork: '샌드박스 서비스에 연결할 수 없습니다: {msg}'
    },
    'fr': {
      bannerNeedLogin: 'Enregistrez un nom d’utilisateur pour débloquer le Sandbox Linux',
      bannerNeedLoginCta: 'Se connecter',
      bannerNeedUsername: 'Enregistrez un nom d’utilisateur pour débloquer le Sandbox Linux',
      bannerNeedUsernameCta: 'S’inscrire',
      bannerCloseAria: 'Fermer',
      gateNeedLogin: 'Connectez-vous et enregistrez un nom d’utilisateur pour débloquer les tâches du Sandbox Linux.',
      gateNeedUsername: 'Enregistrez un nom d’utilisateur pour débloquer les tâches du Sandbox Linux.',
      resumeToast: 'Prêt (@{username}). Reprise de la tâche : {title}',
      defaultTaskTitle: 'Tâche sandbox',
      errAuthRequired: 'Connectez-vous et enregistrez un nom d’utilisateur pour utiliser le Sandbox Linux.',
      errUsernameRequired: 'Enregistrez un nom d’utilisateur pour utiliser le Sandbox Linux.',
      errSessionExpired: 'Session expirée. Veuillez vous reconnecter.',
      errTimeout: 'Délai d’attente du sandbox dépassé.',
      errNetwork: 'Impossible de joindre le service sandbox : {msg}'
    },
    'es': {
      bannerNeedLogin: 'Registra un nombre de usuario para desbloquear tareas de Linux Sandbox',
      bannerNeedLoginCta: 'Iniciar sesión',
      bannerNeedUsername: 'Registra un nombre de usuario para desbloquear tareas de Linux Sandbox',
      bannerNeedUsernameCta: 'Registrar',
      bannerCloseAria: 'Cerrar',
      gateNeedLogin: 'Inicia sesión y registra un nombre de usuario para desbloquear las tareas de Linux Sandbox.',
      gateNeedUsername: 'Registra un nombre de usuario para desbloquear las tareas de Linux Sandbox.',
      resumeToast: 'Listo (@{username}). Reanudando tarea: {title}',
      defaultTaskTitle: 'Tarea de sandbox',
      errAuthRequired: 'Inicia sesión y registra un nombre de usuario para usar Linux Sandbox.',
      errUsernameRequired: 'Registra un nombre de usuario para usar Linux Sandbox.',
      errSessionExpired: 'La sesión expiró. Vuelve a iniciar sesión.',
      errTimeout: 'Tiempo de espera agotado en el sandbox.',
      errNetwork: 'No se pudo conectar con el servicio sandbox: {msg}'
    }
  };

  function resolveLangBucket() {
    let raw = '';
    try {
      if (globalScope.UI && typeof globalScope.UI.getLangBucket5 === 'function') {
        const b = globalScope.UI.getLangBucket5();
        if (b && SB_I18N[b]) return b;
      }
      if (typeof globalScope.ayuniGetLangBucket === 'function') {
        const b2 = globalScope.ayuniGetLangBucket();
        if (b2 && SB_I18N[b2]) return b2;
      }
      if (typeof globalScope.getLangCode === 'function') {
        raw = globalScope.getLangCode();
      } else if (globalScope.AppState && globalScope.AppState.settings && (globalScope.AppState.settings.language || globalScope.AppState.settings.lang)) {
        raw = globalScope.AppState.settings.language || globalScope.AppState.settings.lang;
      } else if (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) {
        raw = document.documentElement.lang;
      } else if (typeof navigator !== 'undefined' && navigator.language) {
        raw = navigator.language;
      }
    } catch (_) {}
    const s = String(raw || '').toLowerCase();
    if (s.indexOf('zh-tw') === 0 || s.indexOf('zh-hk') === 0 || s.indexOf('zh-hant') === 0) return 'zh-TW';
    if (s.indexOf('zh') === 0) return 'zh-CN';
    if (s.indexOf('ja') === 0) return 'ja';
    if (s.indexOf('ko') === 0) return 'ko';
    if (s.indexOf('fr') === 0) return 'fr';
    if (s.indexOf('es') === 0) return 'es';
    return 'en';
  }

  function tr(key, vars) {
    const bucket = resolveLangBucket();
    const pack = SB_I18N[bucket] || SB_I18N.en;
    let out = (pack && pack[key] !== undefined) ? pack[key] : ((SB_I18N.en && SB_I18N.en[key]) || key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  function getConfig() {
    return globalScope.AYN_SANDBOX_CONFIG || {
      enabled: true,
      requireUsernameForSandbox: true,
      apiBase: 'https://sandbox.ayniw.io',
      defaultTimeoutMs: 60000
    };
  }

  function getBaseUrl() {
    try {
      const ov = (globalScope.localStorage && globalScope.localStorage.getItem(OVERRIDE_BASE_KEY)) || '';
      if (ov && /^https?:\/\//i.test(ov.trim())) {
        return ov.trim().replace(/\/+$/, '');
      }
    } catch (_) {}
    return String(getConfig().apiBase || '').trim().replace(/\/+$/, '');
  }

  function isConfigured() {
    const cfg = getConfig();
    return Boolean(cfg.enabled && /^https?:\/\//i.test(getBaseUrl()));
  }

  function requiresUsernameForSandbox() {
    const cfg = getConfig();
    return Boolean(cfg.requireUsernameForSandbox !== false);
  }

  function getToken() {
    try {
      if (globalScope.AuthSDK && typeof globalScope.AuthSDK.getToken === 'function') {
        const t = globalScope.AuthSDK.getToken();
        if (t) return String(t).trim();
      }
    } catch (_) {}
    try {
      const raw = globalScope.localStorage && globalScope.localStorage.getItem(TOKEN_KEY);
      return raw ? String(raw).trim() : '';
    } catch (_) {
      return '';
    }
  }

  function isAuthenticated() {
    try {
      if (globalScope.Alpine && typeof globalScope.Alpine.store === 'function') {
        const st = globalScope.Alpine.store('auth');
        if (st && typeof st.isAuthenticated === 'boolean') {
          return Boolean(st.isAuthenticated && getToken());
        }
      }
    } catch (_) {}
    return Boolean(getToken());
  }

  function getUsername() {
    try {
      if (globalScope.Alpine && typeof globalScope.Alpine.store === 'function') {
        const st = globalScope.Alpine.store('auth');
        if (st && st.user && st.user.username) {
          return String(st.user.username).trim();
        }
      }
    } catch (_) {}
    try {
      if (globalScope.AuthSDK && typeof globalScope.AuthSDK.getCachedUser === 'function') {
        const u = globalScope.AuthSDK.getCachedUser();
        if (u && u.username) return String(u.username).trim();
      }
    } catch (_) {}
    return '';
  }

  function hasUsername() {
    try {
      if (globalScope.Alpine && typeof globalScope.Alpine.store === 'function') {
        const st = globalScope.Alpine.store('auth');
        if (st && typeof st.hasUsername === 'boolean') {
          return Boolean(st.isAuthenticated && st.hasUsername);
        }
      }
    } catch (_) {}
    return Boolean(isAuthenticated() && getUsername());
  }

  // 'ready' | 'need_login' | 'need_username'
  function getSandboxAccessState() {
    if (!requiresUsernameForSandbox()) return 'ready';
    if (!isAuthenticated()) return 'need_login';
    if (!hasUsername()) return 'need_username';
    return 'ready';
  }

  function isSandboxReady() {
    return getSandboxAccessState() === 'ready';
  }

  function isSandboxTask(payload) {
    if (!payload || typeof payload !== 'object') return false;
    const cat = String(payload.category || '').trim().toLowerCase();
    if (cat === 'sandbox') return true;
    if (cat === 'news' || cat === 'image') return false;
    const text = (String(payload.title || '') + ' ' + String(payload.query || '')).toLowerCase();
    const sandboxRe = /\b(python|python3|pandas|numpy|matplotlib|openpyxl|pillow|pypdf|pandoc|ffmpeg|bash|shell|linux|sandbox|csv|xlsx|excel|docx|pdf|zip|png|qrcode|qr\s*code|script)\b|沙箱|运行代码|执行代码|写脚本|跑脚本|折线图|柱状图|饼图|散点图|走势图|趋势图|热力图|统计图|二维码|画图|绘图|导出\s*(png|csv|xlsx|excel|docx|word|pdf|zip|文件|表格)|生成\s*(csv|xlsx|excel|docx|word|pdf|zip|图表|表格|二维码|文件)|转成\s*(docx|word|pdf|csv|xlsx|markdown)|转换格式/i;
    return sandboxRe.test(text);
  }

  function makeGateError(code, msg) {
    const err = new Error(msg || tr('errAuthRequired'));
    err.code = code || 'AUTH_REQUIRED';
    return err;
  }

  async function request(path, opts) {
    const base = getBaseUrl();
    if (!base) {
      throw new Error('Linux Sandbox apiBase is not configured');
    }
    const o = opts || {};
    const method = o.method || 'POST';
    const needAuth = o.auth !== false;
    const headers = {};
    if (o.body !== undefined) headers['Content-Type'] = 'application/json';
    if (o.taskId) headers['X-Task-Id'] = String(o.taskId).trim().slice(0, 96);

    if (needAuth) {
      const token = getToken();
      if (!token) throw makeGateError('AUTH_REQUIRED', tr('errAuthRequired'));
      if (requiresUsernameForSandbox() && !hasUsername()) {
        throw makeGateError('USERNAME_REQUIRED', tr('errUsernameRequired'));
      }
      headers['Authorization'] = 'Bearer ' + token;
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutMs = Number(o.timeoutMs) || (getConfig().defaultTimeoutMs + 15000);
    const timer = controller ? setTimeout(function () { controller.abort(); }, timeoutMs) : null;

    let res;
    try {
      res = await fetch(base + path, {
        method: method,
        headers: headers,
        body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
        signal: controller ? controller.signal : undefined
      });
    } catch (e) {
      if (timer) clearTimeout(timer);
      throw new Error(e && e.name === 'AbortError' ? tr('errTimeout') : tr('errNetwork', { msg: (e && e.message) || 'Network error' }));
    }
    if (timer) clearTimeout(timer);

    const data = await res.json().catch(function () { return {}; });
    if (res.status === 401 || data.code === 'UNAUTHORIZED') {
      throw makeGateError('AUTH_REQUIRED', data.error || tr('errSessionExpired'));
    }
    if (res.status === 403 && data.code === 'USERNAME_REQUIRED') {
      throw makeGateError('USERNAME_REQUIRED', data.error || tr('errUsernameRequired'));
    }
    if (!res.ok || data.ok === false) {
      const err = new Error(data.error || ('Sandbox error (HTTP ' + res.status + ')'));
      err.code = data.code || 'SANDBOX_ERROR';
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function stashPendingTask(payload) {
    pendingTaskPayload = payload ? Object.assign({}, payload) : null;
  }

  function getPendingTask() {
    return pendingTaskPayload;
  }

  function clearPendingTask() {
    pendingTaskPayload = null;
    if (authWatcherTimer) {
      clearInterval(authWatcherTimer);
      authWatcherTimer = 0;
    }
  }

  function resumePendingTaskIfReady() {
    if (!pendingTaskPayload || !isSandboxReady()) return false;
    const payload = pendingTaskPayload;
    clearPendingTask();
    syncInputBanner();
    if (globalScope.TaskBrain && typeof globalScope.TaskBrain.enqueueOrAppend === 'function') {
      globalScope.TaskBrain.enqueueOrAppend(payload);
    }
    if (globalScope.UI && typeof globalScope.UI.toast === 'function') {
      globalScope.UI.toast(
        tr('resumeToast', { username: getUsername(), title: payload.title || tr('defaultTaskTitle') }),
        'success'
      );
    }
    return true;
  }

  function openLoginAndWatchResume() {
    try {
      globalScope.dispatchEvent(new CustomEvent('ayn-auth-open'));
    } catch (_) {}

    if (authWatcherTimer) clearInterval(authWatcherTimer);
    let ticks = 0;
    authWatcherTimer = setInterval(function () {
      ticks++;
      syncInputBanner();
      if (resumePendingTaskIfReady() || ticks > 240) {
        clearInterval(authWatcherTimer);
        authWatcherTimer = 0;
      }
    }, 1000);
  }

  // ==================== Dismissible Input-Top Banner ====================
  function isBannerDismissed() {
    try {
      return globalScope.sessionStorage && globalScope.sessionStorage.getItem(BANNER_DISMISS_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function setBannerDismissed(flag) {
    try {
      if (!globalScope.sessionStorage) return;
      if (flag) globalScope.sessionStorage.setItem(BANNER_DISMISS_KEY, '1');
      else globalScope.sessionStorage.removeItem(BANNER_DISMISS_KEY);
    } catch (_) {}
  }

  function ensureBannerStyles() {
    if (typeof document === 'undefined' || document.getElementById('aynSandboxBannerStyle')) return;
    const st = document.createElement('style');
    st.id = 'aynSandboxBannerStyle';
    st.textContent = [
      '.ayn-sb-input-banner{width:100%;max-width:760px;margin:0 auto 8px;padding:8px 12px;border-radius:var(--radius-surface,12px);border:1px solid var(--ayn-border,var(--glass-border,rgba(0,0,0,.10)));background:var(--ayn-surface-solid,var(--surface-card,#fff));display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13px;line-height:1.4;color:var(--text-secondary);box-sizing:border-box;}',
      '.ayn-sb-input-banner.hidden{display:none !important;}',
      '.ayn-sb-ib-left{display:flex;align-items:center;gap:8px;min-width:0;flex:1;}',
      '.ayn-sb-ib-text{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.ayn-sb-ib-actions{display:flex;align-items:center;gap:8px;flex-shrink:0;}',
      '.ayn-sb-ib-cta{height:28px;padding:0 12px;border-radius:var(--radius-control,8px);border:1px solid var(--ayn-border,var(--glass-border,rgba(0,0,0,.14)));background:var(--ayn-control,transparent);color:var(--text-primary);font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background-color var(--motion-fast,140ms ease-out),border-color var(--motion-fast,140ms ease-out);}',
      '.ayn-sb-ib-cta:hover{background:var(--ayn-control-hover,rgba(127,127,127,.10));border-color:var(--ayn-accent,currentColor);}',
      '.ayn-sb-ib-close{width:24px;height:24px;border-radius:var(--radius-control,8px);border:none;background:transparent;color:var(--text-muted,var(--text-secondary));cursor:pointer;display:inline-flex;align-items:center;justify-content:center;transition:background-color var(--motion-fast,140ms ease-out),color var(--motion-fast,140ms ease-out);}',
      '.ayn-sb-ib-close:hover{background:var(--ayn-control-hover,rgba(127,127,127,.10));color:var(--text-primary);}',
      '@media (max-width:640px){.ayn-sb-ib-text{white-space:normal;font-size:12px;}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function findInputMountAnchor() {
    if (typeof document === 'undefined') return null;
    const candidates = [
      document.querySelector('#textModeStageStack .stage-text-bar'),
      document.querySelector('#textModeStageStack .text-input-shell'),
      document.querySelector('#textModeStageStack form'),
      document.getElementById('textPromptInput') ? document.getElementById('textPromptInput').closest('div') : null,
      document.getElementById('textModeStageStack')
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (candidates[i] && candidates[i].parentNode) return candidates[i];
    }
    return null;
  }

  function syncInputBanner(opts) {
    if (typeof document === 'undefined') return false;
    const forceShow = Boolean(opts && opts.forceShow);
    if (forceShow) setBannerDismissed(false);

    const state = getSandboxAccessState();
    let banner = document.getElementById('aynSandboxInputBanner');

    if (!isConfigured() || state === 'ready' || isBannerDismissed()) {
      if (banner) banner.classList.add('hidden');
      return false;
    }

    ensureBannerStyles();
    const anchor = findInputMountAnchor();
    if (!anchor) return false;

    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'aynSandboxInputBanner';
      banner.className = 'ayn-sb-input-banner';
      banner.setAttribute('role', 'status');
      banner.innerHTML =
        '<div class="ayn-sb-ib-left">' +
          '<span class="ayn-sb-ib-text" data-sb-ib-text></span>' +
        '</div>' +
        '<div class="ayn-sb-ib-actions">' +
          '<button type="button" class="ayn-sb-ib-cta" data-sb-ib-act="login"></button>' +
          '<button type="button" class="ayn-sb-ib-close" data-sb-ib-act="close" aria-label="Close">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>' +
          '</button>' +
        '</div>';

      banner.addEventListener('click', function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest('[data-sb-ib-act]') : null;
        if (!btn) return;
        const act = btn.getAttribute('data-sb-ib-act');
        if (act === 'login') {
          openLoginAndWatchResume();
        } else if (act === 'close') {
          setBannerDismissed(true);
          banner.classList.add('hidden');
        }
      });

      if (anchor.id === 'textModeStageStack') {
        anchor.insertBefore(banner, anchor.firstChild);
      } else {
        anchor.parentNode.insertBefore(banner, anchor);
      }
    }

    const textEl = banner.querySelector('[data-sb-ib-text]');
    const ctaEl = banner.querySelector('[data-sb-ib-act="login"]');
    const closeEl = banner.querySelector('[data-sb-ib-act="close"]');
    if (closeEl) closeEl.setAttribute('aria-label', tr('bannerCloseAria'));

    if (state === 'need_username') {
      if (textEl) textEl.textContent = tr('bannerNeedUsername');
      if (ctaEl) ctaEl.textContent = tr('bannerNeedUsernameCta');
    } else {
      if (textEl) textEl.textContent = tr('bannerNeedLogin');
      if (ctaEl) ctaEl.textContent = tr('bannerNeedLoginCta');
    }

    banner.classList.remove('hidden');
    return true;
  }

  // 不再在对话流中插入门禁卡片，仅唤醒输入框顶部可关闭 Banner（对话内由自然语言提示）
  function mountGateCard(payload, opts) {
    syncInputBanner({ forceShow: true });
    return false;
  }

  function startBannerAutoSync() {
    if (typeof document === 'undefined' || bannerSyncTimer) return;
    const boot = function () {
      syncInputBanner();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      setTimeout(boot, 400);
    }
    bannerSyncTimer = setInterval(function () {
      if (isSandboxReady()) {
        const b = document.getElementById('aynSandboxInputBanner');
        if (b) b.classList.add('hidden');
      } else if (!isBannerDismissed()) {
        syncInputBanner();
      }
    }, 2000);
  }

  startBannerAutoSync();

  globalScope.LinuxSandboxAPI = {
    tr: tr,
    resolveLangBucket: resolveLangBucket,
    isConfigured: isConfigured,
    getBaseUrl: getBaseUrl,
    requiresUsernameForSandbox: requiresUsernameForSandbox,
    getToken: getToken,
    isAuthenticated: isAuthenticated,
    getUsername: getUsername,
    hasUsername: hasUsername,
    getSandboxAccessState: getSandboxAccessState,
    isSandboxReady: isSandboxReady,
    isSandboxTask: isSandboxTask,
    health: function () {
      return request('/health', { method: 'GET', auth: false, timeoutMs: 10000 });
    },
    exec: function (params) {
      const p = params || {};
      return request('/exec', {
        method: 'POST',
        taskId: p.taskId,
        body: {
          command: String(p.command || ''),
          cwd: p.cwd || '/workspace',
          timeoutMs: p.timeoutMs || getConfig().defaultTimeoutMs,
          maxOutputChars: p.maxOutputChars || 16000,
          taskId: p.taskId ? String(p.taskId) : undefined
        },
        timeoutMs: (Number(p.timeoutMs) || getConfig().defaultTimeoutMs) + 15000
      });
    },
    writeFile: function (params) {
      const p = params || {};
      return request('/fs/write', {
        method: 'POST',
        taskId: p.taskId,
        body: { path: String(p.path || ''), content: String(p.content ?? ''), taskId: p.taskId ? String(p.taskId) : undefined }
      });
    },
    readFile: function (params) {
      const p = params || {};
      return request('/fs/read', {
        method: 'POST',
        taskId: p.taskId,
        body: { path: String(p.path || ''), offset: Number(p.offset) || 0, maxChars: Number(p.maxChars) || 16000, taskId: p.taskId ? String(p.taskId) : undefined }
      });
    },
    listFiles: function (params) {
      const p = params || {};
      return request('/fs/list', {
        method: 'POST',
        taskId: p.taskId,
        body: { path: String(p.path || '/workspace'), taskId: p.taskId ? String(p.taskId) : undefined }
      });
    },
    exportFile: function (params) {
      const p = params || {};
      return request('/export', {
        method: 'POST',
        taskId: p.taskId,
        body: { path: String(p.path || ''), filename: p.filename ? String(p.filename) : undefined, taskId: p.taskId ? String(p.taskId) : undefined }
      });
    },
    reset: function () {
      return request('/reset', { method: 'POST', body: {} });
    },
    stashPendingTask: stashPendingTask,
    getPendingTask: getPendingTask,
    clearPendingTask: clearPendingTask,
    resumePendingTaskIfReady: resumePendingTaskIfReady,
    openLoginAndWatchResume: openLoginAndWatchResume,
    syncInputBanner: syncInputBanner,
    mountGateCard: mountGateCard
  };
})(window);
