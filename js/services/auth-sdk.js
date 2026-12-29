/*!
 * AuthSDK (Headless Alpine.js / Native Fetch Edition)
 * Zero external dependencies (native fetch), auto-registers Alpine.js store ($store.auth)
 * Aligned with api.md:
 *   - Dynamic /api/billing/config (paywall toggle, dynamic price, multi-provider list)
 *   - EVM + Solana + Email | 8-digit UID | Optional Paid Unique Username | Link/Unlink | Delete
 *   - Unified Checkout (/api/payments/checkout) + Order Sync (/api/payments/orders/:id?sync=1)
 * Storage Isolation:
 *   - JWT exclusively in localStorage['site_auth_token']
 *   - Pending orderId exclusively in sessionStorage['site_auth_pending_order_id']
 *   - Never touches ayn_* keys or IndexedDB
 */
window.AuthSDK = (function () {
  const TOKEN_KEY = 'site_auth_token';
  const PENDING_ORDER_KEY = 'site_auth_pending_order_id';
  let cfg = { apiBase: '', onStateChange: () => {} };
  let state = { status: 'UNAUTHENTICATED', user: null, token: null, billing: null };
  let alpineStore = null;

  const SDK_ERR = {
    'zh-CN': {
      net: '网络请求失败，请检查网络连接或 CORS 配置',
      reqFail: '请求失败 ({status})',
      noEvm: '未检测到 EVM 钱包插件（如 MetaMask / OKX）',
      noSol: '未检测到 Solana 钱包插件（如 Phantom / OKX）',
      badProvider: '暂不支持该验证方式',
      badLogin: '不支持的登录方式',
      badLink: '不支持的绑定方式',
      payReq: '注册唯一用户名需先完成付费解锁',
      checkoutFail: '创建支付订单失败，请稍后重试',
      adminSecretReq: '请输入后台 ADMIN_SECRET',
      pollTimeout: '暂未检测到支付入账，请稍后点击刷新状态',
      badEmail: '请输入有效的邮箱地址',
      badCode: '请输入 6 位数字验证码',
      badHandle: '用户名需以字母开头，仅限小写字母、数字和下划线（3-20位，不含 .）',
      reservedHandle: '该用户名为系统保留词，请换一个'
    },
    'zh-TW': {
      net: '網路請求失敗，請檢查網路連線或 CORS 設定',
      reqFail: '請求失敗 ({status})',
      noEvm: '未偵測到 EVM 錢包擴充功能（如 MetaMask / OKX）',
      noSol: '未偵測到 Solana 錢包擴充功能（如 Phantom / OKX）',
      badProvider: '暫不支援此驗證方式',
      badLogin: '不支援的登入方式',
      badLink: '不支援的綁定方式',
      payReq: '註冊唯一使用者名稱需先完成付費解鎖',
      checkoutFail: '建立付款訂單失敗，請稍後重試',
      adminSecretReq: '請輸入後台 ADMIN_SECRET',
      pollTimeout: '尚未偵測到付款入帳，請稍後點擊重新整理狀態',
      badEmail: '請輸入有效的電子郵件地址',
      badCode: '請輸入 6 位數字驗證碼',
      badHandle: '使用者名稱需以字母開頭，僅限小寫字母、數字與底線（3-20位，不含 .）',
      reservedHandle: '該使用者名稱為系統保留詞，請換一個'
    },
    'en': {
      net: 'Network request failed. Please check your connection or CORS settings.',
      reqFail: 'Request failed ({status})',
      noEvm: 'No EVM wallet extension detected (e.g. MetaMask / OKX)',
      noSol: 'No Solana wallet extension detected (e.g. Phantom / OKX)',
      badProvider: 'Unsupported verification method',
      badLogin: 'Unsupported sign-in method',
      badLink: 'Unsupported link method',
      payReq: 'Payment is required before registering a unique username.',
      checkoutFail: 'Failed to create checkout order. Please try again.',
      adminSecretReq: 'Please enter ADMIN_SECRET',
      pollTimeout: 'Payment confirmation timed out. Click refresh to check again.',
      badEmail: 'Please enter a valid email address.',
      badCode: 'Please enter the 6-digit verification code.',
      badHandle: 'Username must start with a letter and use only lowercase letters, numbers, or underscores (3-20 chars, no dot).',
      reservedHandle: 'This username is reserved. Please choose another.'
    },
    'ja': {
      net: 'ネットワークエラーが発生しました。接続または CORS 設定をご確認ください。',
      reqFail: 'リクエスト失敗 ({status})',
      noEvm: 'EVM ウォレット拡張機能（MetaMask / OKX 等）が見つかりません',
      noSol: 'Solana ウォレット拡張機能（Phantom / OKX 等）が見つかりません',
      badProvider: 'この認証方法はサポートされていません',
      badLogin: 'このログイン方法はサポートされていません',
      badLink: 'この連携方法はサポートされていません',
      payReq: '一意のユーザー名を登録するには事前のお支払いが必要です。',
      checkoutFail: '決済注文の作成に失敗しました。再度お試しください。',
      adminSecretReq: 'ADMIN_SECRET を入力してください',
      pollTimeout: '入金確認がタイムアウトしました。状態更新をお試しください。',
      badEmail: '有効なメールアドレスを入力してください。',
      badCode: '6桁の認証コードを入力してください。',
      badHandle: 'ユーザー名は英小文字で始まり、英小文字・数字・アンダースコアのみ（3〜20文字、ドット不可）にしてください。',
      reservedHandle: 'このユーザー名は予約語のため使用できません。'
    },
    'ko': {
      net: '네트워크 요청에 실패했습니다. 연결 또는 CORS 설정을 확인하세요.',
      reqFail: '요청 실패 ({status})',
      noEvm: 'EVM 지갑 확장 프로그램(MetaMask / OKX 등)이 감지되지 않았습니다',
      noSol: 'Solana 지갑 확장 프로그램(Phantom / OKX 등)이 감지되지 않았습니다',
      badProvider: '지원되지 않는 인증 방식입니다',
      badLogin: '지원되지 않는 로그인 방식입니다',
      badLink: '지원되지 않는 연결 방식입니다',
      payReq: '고유 사용자 이름을 등록하려면 먼저 결제가 필요합니다.',
      checkoutFail: '결제 주문 생성에 실패했습니다. 잠시 후 다시 시도하세요.',
      adminSecretReq: 'ADMIN_SECRET를 입력하세요',
      pollTimeout: '결제 확인 시간이 초과되었습니다. 상태 새로고침을 눌러주세요.',
      badEmail: '유효한 이메일 주소를 입력하세요.',
      badCode: '6자리 숫자 인증 코드를 입력하세요.',
      badHandle: '사용자 이름은 영문 소문자로 시작하며 소문자·숫자·밑줄만 사용(3~20자, 마침표 제외)할 수 있습니다.',
      reservedHandle: '이 사용자 이름은 예약어이므로 사용할 수 없습니다.'
    },
    'fr': {
      net: 'Échec de la requête réseau. Vérifiez votre connexion ou CORS.',
      reqFail: 'Échec de la requête ({status})',
      noEvm: 'Aucune extension de portefeuille EVM détectée (MetaMask / OKX)',
      noSol: 'Aucune extension de portefeuille Solana détectée (Phantom / OKX)',
      badProvider: 'Méthode de vérification non prise en charge',
      badLogin: 'Méthode de connexion non prise en charge',
      badLink: 'Méthode de liaison non prise en charge',
      payReq: 'Un paiement est requis pour enregistrer un pseudo unique.',
      checkoutFail: 'Impossible de créer la commande. Veuillez réessayer.',
      adminSecretReq: 'Veuillez saisir ADMIN_SECRET',
      pollTimeout: 'Délai de confirmation expiré. Actualisez le statut.',
      badEmail: 'Veuillez saisir une adresse e-mail valide.',
      badCode: 'Veuillez saisir le code de vérification à 6 chiffres.',
      badHandle: 'Le pseudo doit commencer par une lettre et contenir uniquement des lettres minuscules, chiffres ou tirets bas (3-20 caractères, sans point).',
      reservedHandle: 'Ce pseudo est réservé. Veuillez en choisir un autre.'
    },
    'es': {
      net: 'Error de red. Revisa tu conexión o la configuración CORS.',
      reqFail: 'Error en la solicitud ({status})',
      noEvm: 'No se detectó billetera EVM (ej. MetaMask / OKX)',
      noSol: 'No se detectó billetera Solana (ej. Phantom / OKX)',
      badProvider: 'Método de verificación no compatible',
      badLogin: 'Método de inicio de sesión no compatible',
      badLink: 'Método de vinculación no compatible',
      payReq: 'Se requiere pago para registrar un nombre de usuario único.',
      checkoutFail: 'No se pudo crear la orden de pago. Inténtalo de nuevo.',
      adminSecretReq: 'Ingresa ADMIN_SECRET',
      pollTimeout: 'Tiempo de espera agotado. Pulsa actualizar para reintentar.',
      badEmail: 'Ingresa un correo electrónico válido.',
      badCode: 'Ingresa el código de verificación de 6 dígitos.',
      badHandle: 'El usuario debe empezar con letra y usar solo minúsculas, números o guion bajo (3-20 caracteres, sin punto).',
      reservedHandle: 'Este nombre de usuario está reservado. Elige otro.'
    }
  };

  function getLangBucket() {
    const raw = String(
      (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) ||
      (typeof navigator !== 'undefined' && navigator.language) ||
      'en'
    ).toLowerCase();
    if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) return 'zh-TW';
    if (raw.startsWith('zh')) return 'zh-CN';
    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('ko')) return 'ko';
    if (raw.startsWith('fr')) return 'fr';
    if (raw.startsWith('es')) return 'es';
    return 'en';
  }

  function sdkMsg(key, vars) {
    const dict = SDK_ERR[getLangBucket()] || SDK_ERR.en;
    let out = dict[key] || SDK_ERR.en[key] || key;
    if (vars) {
      Object.keys(vars).forEach((k) => {
        out = out.replace('{' + k + '}', String(vars[k]));
      });
    }
    return out;
  }

  const bytesToHex = (bytes) =>
    Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

  const HANDLE_RE = /^[a-z][a-z0-9_]{2,19}$/;
  const RESERVED_HANDLES = new Set([
    'admin', 'support', 'system', 'ayuni', 'ayn', 'root', 'official', 'api', 'help'
  ]);
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function normalizeEmail(raw) {
    return String(raw || '').trim().toLowerCase();
  }

  function normalizeCode(raw, len = 6) {
    return String(raw || '').replace(/\D+/g, '').slice(0, len);
  }

  function validationError(key, code) {
    const err = new Error(sdkMsg(key));
    err.code = code;
    return err;
  }

  function validateHandle(raw) {
    const value = String(raw || '').trim().toLowerCase();
    if (!HANDLE_RE.test(value)) {
      throw validationError('badHandle', 'HANDLE_FORMAT');
    }
    if (RESERVED_HANDLES.has(value)) {
      throw validationError('reservedHandle', 'HANDLE_RESERVED');
    }
    return value;
  }

  function buildUrl(path) {
    let base = String(cfg.apiBase || '').trim().replace(/\/+$/, '');
    if (base.endsWith('/api') && path.startsWith('/api/')) {
      base = base.slice(0, -4);
    }
    return base + path;
  }

  function detectWallets() {
    return {
      evm: Boolean(window.ethereum),
      solana: Boolean(window.phantom?.solana || window.solana?.signMessage)
    };
  }

  function isOrderSettled(order) {
    const st = String((order && order.status) || '').toLowerCase();
    return st === 'paid' || st === 'finished' || st === 'completed' || st === 'succeeded';
  }

  function savePendingOrderId(orderId) {
    try {
      if (orderId) sessionStorage.setItem(PENDING_ORDER_KEY, String(orderId));
      else sessionStorage.removeItem(PENDING_ORDER_KEY);
    } catch (_) {}
  }

  function getPendingOrderId() {
    // Prioritize our own pending orderId stored before redirecting to checkout
    // (prevents third-party gateways like Creem from overriding with their own ?order_id=)
    try {
      const stored = (sessionStorage.getItem(PENDING_ORDER_KEY) || '').trim();
      if (stored) return stored;
    } catch (_) {}
    try {
      const url = new URL(window.location.href);
      const fromUrl = url.searchParams.get('orderId') || '';
      if (fromUrl) return fromUrl.trim();
    } catch (_) {}
    return '';
  }

  function syncAlpineStore() {
    if (!alpineStore) return;
    alpineStore.status = state.status;
    alpineStore.user = state.user;
    alpineStore.token = state.token;
    alpineStore.billing = state.billing;
    alpineStore.wallets = detectWallets();
  }

  function setState(user, token, billing) {
    if (token !== undefined) {
      token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);
    }
    const nextBilling = billing !== undefined ? billing : state.billing;
    const curToken = localStorage.getItem(TOKEN_KEY);
    state =
      !curToken || !user
        ? { status: 'UNAUTHENTICATED', user: null, token: null, billing: nextBilling }
        : { status: 'READY', user, token: curToken, billing: nextBilling };

    syncAlpineStore();
    cfg.onStateChange({ ...state });
    try {
      window.dispatchEvent(new CustomEvent('ayn-auth-changed', { detail: { ...state } }));
    } catch (_) {}
    return { ...state };
  }

  async function req(path, method = 'GET', data = null) {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers = {};
    if (data !== null) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = 'Bearer ' + token;

    let res;
    try {
      res = await fetch(buildUrl(path), {
        method,
        headers,
        body: data !== null ? JSON.stringify(data) : undefined
      });
    } catch {
      throw new Error(sdkMsg('net'));
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && path === '/api/me') setState(null, null);
      const err = new Error(json.error || json.message || sdkMsg('reqFail', { status: res.status }));
      err.status = res.status;
      err.code = json.code || json.error || '';
      throw err;
    }
    return json;
  }

  const WALLETS = {
    evm: async () => {
      if (!window.ethereum) throw new Error(sdkMsg('noEvm'));
      const [address] = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const { nonce } = await req(
        `/api/auth/wallet/nonce?chain=evm&address=${encodeURIComponent(address)}`
      );
      const signature = await window.ethereum.request({
        method: 'personal_sign',
        params: [nonce, address]
      });
      return { chain: 'evm', address, signature };
    },
    solana: async () => {
      const provider = window.phantom?.solana || window.solana;
      if (!provider?.signMessage) throw new Error(sdkMsg('noSol'));
      const resp = await provider.connect();
      const address = resp.publicKey.toString();
      const { nonce } = await req(
        `/api/auth/wallet/nonce?chain=solana&address=${encodeURIComponent(address)}`
      );
      const signed = await provider.signMessage(new TextEncoder().encode(nonce), 'utf8');
      return { chain: 'solana', address, signature: bytesToHex(signed.signature) };
    }
  };

  const sdk = {
    async init(opts = {}) {
      cfg = { ...cfg, ...opts };
      await sdk.refreshBilling().catch(() => null);
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return setState(null, null);
      try {
        const res = await req('/api/me');
        return setState(res.user, token, res.billing !== undefined ? res.billing : state.billing);
      } catch {
        // Keep local token on offline/5xx (401 already cleared inside req)
        return setState(null);
      }
    },

    async refreshBilling() {
      const billing = await req('/api/billing/config');
      state = { ...state, billing };
      syncAlpineStore();
      return billing;
    },

    async updateAdminBillingConfig(adminSecret, patch = {}) {
      const secret = String(adminSecret || '').trim();
      if (!secret) throw new Error(sdkMsg('adminSecretReq'));
      let res;
      try {
        res = await fetch(buildUrl('/api/admin/billing/config'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Secret': secret
          },
          body: JSON.stringify(patch)
        });
      } catch {
        throw new Error(sdkMsg('net'));
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || sdkMsg('reqFail', { status: res.status }));
      }
      await sdk.refreshBilling().catch(() => {});
      return json;
    },

    async refreshMe() {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return setState(null, null);
      const res = await req('/api/me');
      return setState(res.user, token, res.billing !== undefined ? res.billing : state.billing);
    },

    detectWallets,

    refreshWallets() {
      syncAlpineStore();
      return detectWallets();
    },

    sendCode(provider, target) {
      if (provider !== 'email') return Promise.reject(new Error(sdkMsg('badProvider')));
      const email = normalizeEmail(target);
      if (!EMAIL_RE.test(email)) return Promise.reject(validationError('badEmail', 'INVALID_EMAIL'));
      return req('/api/auth/email/send', 'POST', { email });
    },

    async login(provider, payload) {
      let res;
      if (provider === 'email') {
        const email = normalizeEmail(payload && payload.email);
        const code = normalizeCode(payload && payload.code, 6);
        if (!EMAIL_RE.test(email)) throw validationError('badEmail', 'INVALID_EMAIL');
        if (code.length !== 6) throw validationError('badCode', 'INVALID_CODE');
        res = await req('/api/auth/email/verify', 'POST', { ...payload, email, code });
      } else if (WALLETS[provider]) {
        const proof = await WALLETS[provider]();
        res = await req('/api/auth/wallet/verify', 'POST', proof);
      } else {
        throw new Error(sdkMsg('badLogin'));
      }
      return setState(res.user, res.token, res.billing !== undefined ? res.billing : state.billing);
    },

    async bindUsername(username) {
      const cleanUsername = validateHandle(username);
      try {
        const res = await req('/api/username/bind', 'POST', { username: cleanUsername });
        return setState(res.user, undefined, res.billing !== undefined ? res.billing : state.billing);
      } catch (err) {
        if (err && (err.status === 403 || err.status === 402 || err.code === 'PAYMENT_REQUIRED')) {
          await sdk.refreshMe().catch(() => {});
          const payErr = new Error(sdkMsg('payReq'));
          payErr.status = err.status || 403;
          payErr.code = 'PAYMENT_REQUIRED';
          throw payErr;
        }
        throw err;
      }
    },

    async link(provider, payload) {
      let body;
      if (provider === 'email') {
        const email = normalizeEmail(payload && payload.email);
        const code = normalizeCode(payload && payload.code, 6);
        if (!EMAIL_RE.test(email)) throw validationError('badEmail', 'INVALID_EMAIL');
        if (code.length !== 6) throw validationError('badCode', 'INVALID_CODE');
        body = { provider: 'email', ...payload, email, code };
      } else if (WALLETS[provider]) {
        const proof = await WALLETS[provider]();
        body = { provider, ...proof };
      } else {
        throw new Error(sdkMsg('badLink'));
      }
      const { user } = await req('/api/identities/link', 'POST', body);
      return setState(user);
    },

    async unlink(provider) {
      const { user } = await req('/api/identities/unlink', 'POST', { provider });
      return setState(user);
    },

    async deleteAccount(confirm) {
      await req('/api/account/delete', 'POST', { confirm });
      savePendingOrderId('');
      return setState(null, null);
    },

    async checkout(provider, opts = {}) {
      const originUrl = (typeof window !== 'undefined' && window.location)
        ? (window.location.origin + window.location.pathname)
        : '';
      const body = {
        provider: String(provider || '').trim(),
        sku: opts.sku || 'username_unlock'
      };
      if (opts.successUrl) body.successUrl = opts.successUrl;
      else if (originUrl) body.successUrl = originUrl + '?auth_pay=success';
      if (opts.cancelUrl) body.cancelUrl = opts.cancelUrl;
      else if (originUrl) body.cancelUrl = originUrl + '?auth_pay=cancel';

      const res = await req('/api/payments/checkout', 'POST', body);
      const orderId = res && (res.orderId || res.order_id) ? String(res.orderId || res.order_id) : '';
      const checkoutUrl = res && (res.checkoutUrl || res.checkout_url || res.invoiceUrl || res.invoice_url)
        ? String(res.checkoutUrl || res.checkout_url || res.invoiceUrl || res.invoice_url)
        : '';

      if (!checkoutUrl) {
        throw new Error(sdkMsg('checkoutFail'));
      }
      if (orderId) savePendingOrderId(orderId);
      return {
        orderId,
        checkoutUrl,
        amount: res.amount,
        currency: res.currency
      };
    },

    async getOrder(orderId, sync = false) {
      const qs = sync ? '?sync=1' : '';
      const res = await req(`/api/payments/orders/${encodeURIComponent(orderId)}${qs}`);
      if (res && res.user) {
        setState(res.user);
      }
      if (res && isOrderSettled(res.order)) {
        if (getPendingOrderId() === String(orderId)) savePendingOrderId('');
      }
      return res;
    },

    async getOrders() {
      const res = await req('/api/payments/orders');
      return Array.isArray(res && res.orders) ? res.orders : [];
    },

    getPendingOrderId,
    clearPendingOrderId: () => savePendingOrderId(''),

    async pollOrder(orderId, opts = {}) {
      const intervalMs = Number(opts.intervalMs) > 500 ? Number(opts.intervalMs) : 4500;
      const timeoutMs = Number(opts.timeoutMs) > 1000 ? Number(opts.timeoutMs) : 180000;
      const deadline = Date.now() + timeoutMs;

      while (Date.now() < deadline) {
        if (typeof opts.shouldStop === 'function' && opts.shouldStop()) {
          return { stopped: true };
        }
        try {
          const res = await sdk.getOrder(orderId, true);
          const unlocked = Boolean(res && res.user && res.user.entitlements && res.user.entitlements.canSetUsername);
          if (isOrderSettled(res && res.order) || unlocked) {
            savePendingOrderId('');
            return { settled: true, order: res.order, user: res.user };
          }
          const st = String((res && res.order && res.order.status) || '').toLowerCase();
          if (st === 'failed' || st === 'expired' || st === 'cancelled' || st === 'refunded') {
            savePendingOrderId('');
            return { failed: true, order: res.order };
          }
        } catch (_) {}

        await new Promise((r) => setTimeout(r, intervalMs));
      }
      throw new Error(sdkMsg('pollTimeout'));
    },

    logout() {
      savePendingOrderId('');
      setState(null, null);
    },

    getState: () => ({ ...state }),
    getToken: () => state.token,

    async fetch(url, opts = {}) {
      const headers = new Headers(opts.headers || {});
      if (state.token && !headers.has('Authorization')) {
        headers.set('Authorization', 'Bearer ' + state.token);
      }
      const res = await fetch(url, { ...opts, headers });
      if (res.status === 401) setState(null, null);
      return res;
    }
  };

  function registerAlpineStore(Alpine) {
    if (!Alpine || alpineStore) return;
    Alpine.store('auth', {
      status: state.status,
      user: state.user,
      token: state.token,
      billing: state.billing,
      wallets: detectWallets(),
      get isAuthenticated() {
        return this.status === 'READY' && Boolean(this.user);
      },
      get isReady() {
        return this.status === 'READY';
      },
      get hasUsername() {
        return Boolean(this.user && this.user.username);
      },
      get canUnlink() {
        return Object.keys(this.user?.identities || {}).length > 1;
      },
      get needsPaymentForUsername() {
        return Boolean(
          this.isAuthenticated &&
          !this.user?.username &&
          this.billing?.usernamePaywallEnabled &&
          !this.user?.entitlements?.canSetUsername
        );
      },
      get canSetUsername() {
        return Boolean(
          this.isAuthenticated &&
          !this.user?.username &&
          (!this.billing?.usernamePaywallEnabled || Boolean(this.user?.entitlements?.canSetUsername))
        );
      },
      init: (opts) => sdk.init(opts),
      refreshBilling: () => sdk.refreshBilling(),
      updateAdminBillingConfig: (adminSecret, patch) => sdk.updateAdminBillingConfig(adminSecret, patch),
      refreshMe: () => sdk.refreshMe(),
      refreshWallets: () => sdk.refreshWallets(),
      sendCode: (provider, target) => sdk.sendCode(provider, target),
      login: (provider, payload) => sdk.login(provider, payload),
      bindUsername: (username) => sdk.bindUsername(username),
      link: (provider, payload) => sdk.link(provider, payload),
      unlink: (provider) => sdk.unlink(provider),
      deleteAccount: (confirm) => sdk.deleteAccount(confirm),
      checkout: (provider, opts) => sdk.checkout(provider, opts),
      getOrder: (orderId, sync) => sdk.getOrder(orderId, sync),
      getOrders: () => sdk.getOrders(),
      getPendingOrderId: () => sdk.getPendingOrderId(),
      clearPendingOrderId: () => sdk.clearPendingOrderId(),
      pollOrder: (orderId, opts) => sdk.pollOrder(orderId, opts),
      logout: () => sdk.logout(),
      fetch: (url, opts) => sdk.fetch(url, opts)
    });
    alpineStore = Alpine.store('auth');
    syncAlpineStore();
  }


  const PAID_PERK_I18N = {
    'zh-CN': '现在付费注册用户名，即可永久获得专属流金机器人标志',
    'zh-TW': '現在付費註冊使用者名稱，即可永久獲得專屬流金機器人標誌',
    en: 'Register a paid username now to permanently unlock your exclusive gold bot badge.',
    ja: '今すぐ有料ユーザー名を登録すると、専用のゴールドボットバッジを永久獲得できます。',
    ko: '지금 유료 사용자 이름을 등록하면 전용 골드 봇 배지를 영구 획득할 수 있습니다.',
    fr: 'Enregistrez un pseudo payant dès maintenant pour obtenir définitivement votre badge bot doré exclusif.',
    es: 'Registra un usuario de pago ahora para obtener permanentemente tu insignia dorada exclusiva.'
  };
  window.aynPaidPerkText = function () {
    let lang = 'en';
    if (window.UI && typeof window.UI.getLangBucket5 === 'function') {
      lang = window.UI.getLangBucket5();
    } else {
      const raw = String((document.documentElement && document.documentElement.lang) || 'en').toLowerCase();
      if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) lang = 'zh-TW';
      else if (raw.startsWith('zh')) lang = 'zh-CN';
      else if (raw.startsWith('ja')) lang = 'ja';
      else if (raw.startsWith('ko')) lang = 'ko';
      else if (raw.startsWith('fr')) lang = 'fr';
      else if (raw.startsWith('es')) lang = 'es';
    }
    return PAID_PERK_I18N[lang] || PAID_PERK_I18N.en;
  };

  document.addEventListener('alpine:init', () => registerAlpineStore(window.Alpine));
  if (window.Alpine?.store) registerAlpineStore(window.Alpine);

  return sdk;
})();
