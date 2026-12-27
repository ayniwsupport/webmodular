/* ============================================================================
 * Ayuni Identity Auth UI Controller (v5 — Aligned with api.md)
 * - Dynamic billing config (/api/billing/config), 8-digit UID, multi-provider checkout
 * - Non-mandatory username registration: Login -> Account Management
 * - Manual flow: Click Register -> English Disclaimer (dynamic price) -> Select Payment Method -> Checkout & Poll (?sync=1) -> Claim @username
 * - Standalone from ui-controller.js / LockScreen / AynIDB
 * ============================================================================ */
(function initAyuniAuthUI(globalScope) {
  'use strict';

  const AUTH_I18N = {
  "zh-CN": {
    "menuSignIn": "登录 / 身份",
    "menuAccountFallback": "已登录账号",
    "titleSignIn": "登录账号",
    "titleManage": "账号与身份管理",
    "titleDisclaimer": "免责声明与协议",
    "titlePayment": "选择付款方式",
    "titleUsername": "设置唯一用户名",
    "subSignIn": "可选登录，未登录不影响任何本地功能",
    "subManage": "管理已关联的登录方式、订单与可选唯一用户名",
    "subDisclaimer": "注册唯一用户名之前，请阅读并同意以下英文条款",
    "subPayment": "一次性支付 {price}，选择信用卡或加密货币完成付款",
    "subUsername": "资格已就绪，请设置你的全局唯一 @username",
    "isolationBadge": "凭证独立存放在 site_auth_token，与本机业务数据及导入导出完全隔离",
    "tabEmail": "邮箱登录",
    "tabWallet": "钱包登录",
    "emailLabel": "邮箱地址",
    "emailPlaceholder": "name@example.com",
    "codeLabel": "验证码",
    "codePlaceholder": "输入 6 位验证码",
    "sendCode": "发送验证码",
    "resendCode": "{s}s 后重发",
    "verifyLogin": "验证并登录",
    "verifying": "验证中…",
    "evmTitle": "EVM 钱包",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Solana 钱包",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "已检测到",
    "walletNotFound": "未安装",
    "walletHint": "仅通过签名验证地址所有权，不发起任何链上交易或消耗 Gas。",
    "loggedInNoHandle": "已验证登录（未注册用户名）",
    "loggedInBadge": "独立凭证",
    "logout": "退出登录",
    "optUsernameTitle": "注册唯一 @username（可选）",
    "optUsernameDesc": "不注册用户名也不影响正常登录和本地功能。如需全局唯一标识，可随时手动注册（{price} 一次性激活）。",
    "optUsernameCta": "注册唯一用户名 · {price}",
    "freeReadyTitle": "注册唯一 @username（可选）",
    "freeReadyDesc": "当前已解锁唯一用户名设置权限，点击下方按钮即可直接认领你的全局专属 @username。",
    "freeReadyCta": "立即设置唯一用户名",
    "backBtn": "返回",
    "disclaimerCheckbox": "我已阅读并同意上述英文免责声明及服务协议（理解数字/加密支付不可退款）",
    "disclaimerAgreeBtn": "同意并选择付款方式",
    "payFeeLabel": "唯一用户名一次性激活费",
    "payProviderBadge": "安全托管收银",
    "payMethodHeading": "选择付款方式",
    "payProviderDescCrypto": "支持 USDT / USDC / BTC / ETH / SOL 等 300+ 币种，在收银台自由选币",
    "payProviderDescGeneric": "安全跳转第三方托管收银台完成一次性支付",
    "payNoProviders": "当前暂无可用支付渠道，请稍后刷新重试",
    "payProceedBtn": "前往支付 {price}",
    "payCreating": "正在创建支付单…",
    "payWaitingTitle": "等待支付入账确认…",
    "payWaitingDesc": "已在新标签页打开收银台。系统正在自动同步订单状态，付款完成后将自动解锁用户名设置。",
    "payRefreshBtn": "我已完成支付 · 同步状态",
    "payReopenBtn": "重新打开收银台",
    "payChangeMethodBtn": "更换付款方式",
    "usernameLabel": "唯一用户名",
    "usernamePlaceholder": "例如：ayuni_dev",
    "usernameHint": "设置后作为你的全局唯一标识，可在账号管理中关联多种登录方式。",
    "confirmBind": "确认注册用户名",
    "identitiesHeading": "已关联的登录方式",
    "emailRowTitle": "电子邮箱",
    "evmRowTitle": "EVM 钱包",
    "solRowTitle": "Solana 钱包",
    "notLinked": "未绑定",
    "bindBtn": "绑定",
    "rebindBtn": "换绑",
    "unlinkBtn": "解绑",
    "keepOneHint": "至少需保留一种登录方式",
    "newEmailPlaceholder": "输入要绑定的邮箱地址…",
    "confirmLinkEmail": "确认绑定邮箱",
    "cancelBtn": "取消",
    "ordersToggle": "支付订单记录",
    "ordersEmpty": "暂无支付订单记录",
    "ordersRefresh": "刷新",
    "ordersSyncBtn": "同步状态",
    "orderStatusPaid": "已支付",
    "orderStatusPending": "待确认",
    "orderStatusFailed": "已失效",
    "dangerToggle": "注销账号…",
    "dangerTitle": "永久注销云端身份账号",
    "dangerDesc": "仅删除身份服务中的账号记录，不会清空你的本地对话、记忆库或草稿。",
    "deletePlaceholder": "输入当前用户名或 DELETE 确认",
    "deleteBtn": "确认注销",
    "errInvalidEmail": "请输入有效的邮箱地址",
    "errSendCode": "发送验证码失败",
    "errNeedEmailCode": "请输入邮箱与验证码",
    "errEmailLogin": "邮箱登录失败",
    "errWalletLogin": "钱包签名已取消或登录失败",
    "errAgreeTerms": "请先勾选同意免责声明与协议条款",
    "errNoProvider": "请先选择一种付款方式",
    "errCreatePay": "创建支付订单失败",
    "errNeedUsername": "请输入唯一用户名",
    "errBindUsername": "用户名设置失败",
    "errLink": "绑定失败",
    "errUnlink": "解绑失败",
    "errDeleteConfirm": "请输入确认文本",
    "errDeleteFail": "注销失败",
    "toastCodeSent": "验证码已发送至 {email}",
    "toastLoginOk": "登录成功",
    "toastWalletOk": "钱包登录成功",
    "toastPayOpened": "已打开支付收银台",
    "toastPayConfirmed": "支付已确认！现在可以设置唯一用户名",
    "toastPayPending": "暂未检测到入账，请稍候片刻再试",
    "toastPayFailed": "该订单已过期或取消，请重新发起支付",
    "toastUsernameOk": "已成功注册：@{name}",
    "toastLinkOk": "绑定成功",
    "toastEmailLinkOk": "邮箱绑定成功",
    "toastUnlinkOk": "已解绑 {provider}",
    "toastLogoutOk": "已退出登录（本地数据未受影响）",
    "toastDeleteOk": "账号已注销（本地数据未受影响）",
    "devBillingToggle": "DEV · 测试金额",
    "devBillingTitle": "开发环境 · 后台测试金额设置",
    "devBillingDesc": "仅本地开发 / 调试模式可见。提交后调用后台 POST /api/admin/billing/config 热更新实际下单金额。",
    "devAmountLabel": "测试金额 (USD)",
    "devSecretLabel": "后台 X-Admin-Secret（仅存当前标签页 sessionStorage）",
    "devSecretPlaceholder": "输入 ADMIN_SECRET…",
    "devPaywallLabel": "开启用户名收费开关 (usernamePaywallEnabled)",
    "devApplyBtn": "应用到后台",
    "devApplying": "更新中…",
    "devApplyOk": "后台测试金额已更新为 {price}",
    "devBadAmount": "请输入大于 0 的有效测试金额",
    "topBtnSignIn": "我的身份",
    "topBtnGuestTag": "登录",
    "payProviderDescCreem": "支持 Visa / Mastercard / Apple Pay / Google Pay · 信用卡直付",
    "payBadgeCard": "信用卡 / 法币",
    "payBadgeCrypto": "加密货币",
    "devProvidersLabel": "开放支付渠道 (enabledProviders)"
  },
  "zh-TW": {
    "menuSignIn": "登入 / 身分",
    "menuAccountFallback": "已登入帳號",
    "titleSignIn": "登入帳號",
    "titleManage": "帳號與身分管理",
    "titleDisclaimer": "免責聲明與協議",
    "titlePayment": "選擇付款方式",
    "titleUsername": "設定唯一使用者名稱",
    "subSignIn": "選填登入，未登入不影響任何本機功能",
    "subManage": "管理已關聯的登入方式、訂單與選填唯一使用者名稱",
    "subDisclaimer": "註冊唯一使用者名稱前，請閱讀並同意以下英文條款",
    "subPayment": "一次性支付 {price}，選擇信用卡或加密貨幣完成付款",
    "subUsername": "資格已就緒，請設定你的全域唯一 @username",
    "isolationBadge": "憑證獨立存放在 site_auth_token，與本機業務資料及匯入匯出完全隔離",
    "tabEmail": "郵箱登入",
    "tabWallet": "錢包登入",
    "emailLabel": "電子郵件",
    "emailPlaceholder": "name@example.com",
    "codeLabel": "驗證碼",
    "codePlaceholder": "輸入 6 位驗證碼",
    "sendCode": "傳送驗證碼",
    "resendCode": "{s}s 後重傳",
    "verifyLogin": "驗證並登入",
    "verifying": "驗證中…",
    "evmTitle": "EVM 錢包",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Solana 錢包",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "已偵測",
    "walletNotFound": "未安裝",
    "walletHint": "僅透過簽章驗證地址所有權，不發起任何鏈上交易或消耗 Gas。",
    "loggedInNoHandle": "已驗證登入（未註冊使用者名稱）",
    "loggedInBadge": "獨立憑證",
    "logout": "登出",
    "optUsernameTitle": "註冊唯一 @username（選填）",
    "optUsernameDesc": "不註冊使用者名稱也不影響正常登入與本機功能。如需全域唯一識別，可隨時手動註冊（{price} 一次性開通）。",
    "optUsernameCta": "註冊唯一使用者名稱 · {price}",
    "freeReadyTitle": "註冊唯一 @username（選填）",
    "freeReadyDesc": "目前已解鎖唯一使用者名稱設定權限，點擊下方按鈕即可直接認領專屬 @username。",
    "freeReadyCta": "立即設定唯一使用者名稱",
    "backBtn": "返回",
    "disclaimerCheckbox": "我已閱讀並同意上述英文免責聲明及服務協議（瞭解數位/加密付款不可退款）",
    "disclaimerAgreeBtn": "同意並選擇付款方式",
    "payFeeLabel": "唯一使用者名稱一次性開通費",
    "payProviderBadge": "安全託管收銀",
    "payMethodHeading": "選擇付款方式",
    "payProviderDescCrypto": "支援 USDT / USDC / BTC / ETH / SOL 等 300+ 幣種，於收銀台自由選幣",
    "payProviderDescGeneric": "安全跳轉第三方託管收銀台完成一次性付款",
    "payNoProviders": "目前暫無可用付款管道，請稍後重新整理",
    "payProceedBtn": "前往支付 {price}",
    "payCreating": "正在建立付款單…",
    "payWaitingTitle": "等待付款入帳確認…",
    "payWaitingDesc": "已於新分頁開啟收銀台。系統正自動同步訂單狀態，付款完成後將自動解鎖使用者名稱設定。",
    "payRefreshBtn": "我已完成付款 · 同步狀態",
    "payReopenBtn": "重新開啟收銀台",
    "payChangeMethodBtn": "更換付款方式",
    "usernameLabel": "唯一使用者名稱",
    "usernamePlaceholder": "例如：ayuni_dev",
    "usernameHint": "設定後作為你的全域唯一識別，可在帳號管理中關聯多種登入方式。",
    "confirmBind": "確認註冊使用者名稱",
    "identitiesHeading": "已關聯的登入方式",
    "emailRowTitle": "電子郵件",
    "evmRowTitle": "EVM 錢包",
    "solRowTitle": "Solana 錢包",
    "notLinked": "未綁定",
    "bindBtn": "綁定",
    "rebindBtn": "換綁",
    "unlinkBtn": "解綁",
    "keepOneHint": "至少需保留一種登入方式",
    "newEmailPlaceholder": "輸入要綁定的電子郵件…",
    "confirmLinkEmail": "確認綁定郵箱",
    "cancelBtn": "取消",
    "ordersToggle": "付款訂單記錄",
    "ordersEmpty": "暫無付款訂單記錄",
    "ordersRefresh": "重新整理",
    "ordersSyncBtn": "同步狀態",
    "orderStatusPaid": "已付款",
    "orderStatusPending": "待確認",
    "orderStatusFailed": "已失效",
    "dangerToggle": "註銷帳號…",
    "dangerTitle": "永久註銷雲端身分帳號",
    "dangerDesc": "僅刪除身分服務中的帳號記錄，不會清除你的本機對話、記憶庫或草稿。",
    "deletePlaceholder": "輸入目前使用者名稱或 DELETE 確認",
    "deleteBtn": "確認註銷",
    "errInvalidEmail": "請輸入有效的電子郵件地址",
    "errSendCode": "傳送驗證碼失敗",
    "errNeedEmailCode": "請輸入電子郵件與驗證碼",
    "errEmailLogin": "郵箱登入失敗",
    "errWalletLogin": "錢包簽章已取消或登入失敗",
    "errAgreeTerms": "請先勾選同意免責聲明與協議條款",
    "errNoProvider": "請先選擇一種付款方式",
    "errCreatePay": "建立付款訂單失敗",
    "errNeedUsername": "請輸入唯一使用者名稱",
    "errBindUsername": "使用者名稱設定失敗",
    "errLink": "綁定失敗",
    "errUnlink": "解綁失敗",
    "errDeleteConfirm": "請輸入確認文字",
    "errDeleteFail": "註銷失敗",
    "toastCodeSent": "驗證碼已傳送至 {email}",
    "toastLoginOk": "登入成功",
    "toastWalletOk": "錢包登入成功",
    "toastPayOpened": "已開啟付款收銀台",
    "toastPayConfirmed": "付款已確認！現在可以設定唯一使用者名稱",
    "toastPayPending": "尚未偵測到入帳，請稍候再試",
    "toastPayFailed": "該訂單已過期或取消，請重新發起付款",
    "toastUsernameOk": "已成功註冊：@{name}",
    "toastLinkOk": "綁定成功",
    "toastEmailLinkOk": "郵箱綁定成功",
    "toastUnlinkOk": "已解綁 {provider}",
    "toastLogoutOk": "已登出（本機資料未受影響）",
    "toastDeleteOk": "帳號已註銷（本機資料未受影響）",
    "devBillingToggle": "DEV · 測試金額",
    "devBillingTitle": "開發環境 · 後台測試金額設定",
    "devBillingDesc": "僅本機開發 / 除錯模式可見。提交後呼叫後台 POST /api/admin/billing/config 熱更新實際下單金額。",
    "devAmountLabel": "測試金額 (USD)",
    "devSecretLabel": "後台 X-Admin-Secret（僅存目前分頁 sessionStorage）",
    "devSecretPlaceholder": "輸入 ADMIN_SECRET…",
    "devPaywallLabel": "開啟使用者名稱收費開關 (usernamePaywallEnabled)",
    "devApplyBtn": "套用到後台",
    "devApplying": "更新中…",
    "devApplyOk": "後台測試金額已更新為 {price}",
    "devBadAmount": "請輸入大於 0 的有效測試金額",
    "topBtnSignIn": "我的身分",
    "topBtnGuestTag": "登入",
    "payProviderDescCreem": "支援 Visa / Mastercard / Apple Pay / Google Pay · 信用卡直付",
    "payBadgeCard": "信用卡 / 法幣",
    "payBadgeCrypto": "加密貨幣",
    "devProvidersLabel": "開放付款管道 (enabledProviders)"
  },
  "en": {
    "menuSignIn": "Sign In / Identity",
    "menuAccountFallback": "Signed-In Account",
    "titleSignIn": "Sign In",
    "titleManage": "Account & Identities",
    "titleDisclaimer": "Disclaimer & Agreement",
    "titlePayment": "Choose Payment Method",
    "titleUsername": "Register Unique Username",
    "subSignIn": "Optional sign-in. All local features work without an account.",
    "subManage": "Manage linked sign-in methods, orders, and optional unique handle",
    "subDisclaimer": "Please review and accept the English terms below before proceeding",
    "subPayment": "One-time {price} fee — pay with card or cryptocurrency",
    "subUsername": "Eligible. Claim your unique global @username below.",
    "isolationBadge": "Stored strictly in site_auth_token — isolated from local data & backups",
    "tabEmail": "Email",
    "tabWallet": "Wallet",
    "emailLabel": "Email Address",
    "emailPlaceholder": "name@example.com",
    "codeLabel": "Verification Code",
    "codePlaceholder": "Enter 6-digit code",
    "sendCode": "Send Code",
    "resendCode": "Resend ({s}s)",
    "verifyLogin": "Verify & Sign In",
    "verifying": "Verifying…",
    "evmTitle": "EVM Wallet",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Solana Wallet",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "Detected",
    "walletNotFound": "Not installed",
    "walletHint": "Signature only verifies ownership. No on-chain transaction or gas required.",
    "loggedInNoHandle": "Verified Account (No Username)",
    "loggedInBadge": "Isolated",
    "logout": "Sign Out",
    "optUsernameTitle": "Register Unique @username (Optional)",
    "optUsernameDesc": "Username registration is completely optional. You can use your account and all local features without paying, or claim a unique handle anytime ({price} one-time).",
    "optUsernameCta": "Register Unique Username · {price}",
    "freeReadyTitle": "Register Unique @username (Optional)",
    "freeReadyDesc": "Your account is eligible to set a unique handle. Claim your permanent @username anytime.",
    "freeReadyCta": "Set Unique Username",
    "backBtn": "Back",
    "disclaimerCheckbox": "I have read and agree to the Disclaimer and Terms of Agreement above (non-refundable payment).",
    "disclaimerAgreeBtn": "Agree & Choose Payment Method",
    "payFeeLabel": "One-Time Unique Username Fee",
    "payProviderBadge": "Hosted Checkout",
    "payMethodHeading": "Select Payment Method",
    "payProviderDescCrypto": "Supports 300+ coins (USDT, USDC, BTC, ETH, SOL) — pick coin at checkout",
    "payProviderDescGeneric": "Complete one-time payment securely via hosted checkout",
    "payNoProviders": "No payment methods are currently enabled. Please refresh later.",
    "payProceedBtn": "Continue to Pay {price}",
    "payCreating": "Creating checkout…",
    "payWaitingTitle": "Waiting for payment confirmation…",
    "payWaitingDesc": "Checkout opened in a new tab. We sync your order status automatically and unlock username registration upon confirmation.",
    "payRefreshBtn": "I Have Paid · Sync Status",
    "payReopenBtn": "Reopen Checkout",
    "payChangeMethodBtn": "Change Method",
    "usernameLabel": "Unique Username",
    "usernamePlaceholder": "e.g. ayuni_dev",
    "usernameHint": "Your global unique handle. You can link multiple sign-in methods anytime.",
    "confirmBind": "Claim Username",
    "identitiesHeading": "Linked Sign-In Methods",
    "emailRowTitle": "Email",
    "evmRowTitle": "EVM Wallet",
    "solRowTitle": "Solana Wallet",
    "notLinked": "Not linked",
    "bindBtn": "Link",
    "rebindBtn": "Change",
    "unlinkBtn": "Unlink",
    "keepOneHint": "Keep at least one sign-in method",
    "newEmailPlaceholder": "Enter email to link…",
    "confirmLinkEmail": "Confirm Email Link",
    "cancelBtn": "Cancel",
    "ordersToggle": "Payment Orders",
    "ordersEmpty": "No payment orders yet",
    "ordersRefresh": "Refresh",
    "ordersSyncBtn": "Sync",
    "orderStatusPaid": "Paid",
    "orderStatusPending": "Pending",
    "orderStatusFailed": "Closed",
    "dangerToggle": "Delete account…",
    "dangerTitle": "Permanently Delete Identity Account",
    "dangerDesc": "Removes only your cloud identity record. Local chats, memories, and drafts stay untouched.",
    "deletePlaceholder": "Type username or DELETE to confirm",
    "deleteBtn": "Delete",
    "errInvalidEmail": "Please enter a valid email address",
    "errSendCode": "Failed to send verification code",
    "errNeedEmailCode": "Please enter both email and code",
    "errEmailLogin": "Email sign-in failed",
    "errWalletLogin": "Wallet signature cancelled or failed",
    "errAgreeTerms": "Please agree to the Disclaimer & Terms before continuing",
    "errNoProvider": "Please select a payment method first",
    "errCreatePay": "Failed to create checkout order",
    "errNeedUsername": "Please enter a unique username",
    "errBindUsername": "Failed to register username",
    "errLink": "Failed to link identity",
    "errUnlink": "Failed to unlink identity",
    "errDeleteConfirm": "Please enter the confirmation text",
    "errDeleteFail": "Failed to delete account",
    "toastCodeSent": "Code sent to {email}",
    "toastLoginOk": "Signed in successfully",
    "toastWalletOk": "Wallet signed in successfully",
    "toastPayOpened": "Checkout page opened",
    "toastPayConfirmed": "Payment confirmed! You can now register your @username.",
    "toastPayPending": "Payment not confirmed yet. Please wait a moment and try again.",
    "toastPayFailed": "Order expired or cancelled. Please start a new payment.",
    "toastUsernameOk": "Registered @{name}",
    "toastLinkOk": "Linked successfully",
    "toastEmailLinkOk": "Email linked successfully",
    "toastUnlinkOk": "Unlinked {provider}",
    "toastLogoutOk": "Signed out (local data untouched)",
    "toastDeleteOk": "Account deleted (local data untouched)",
    "devBillingToggle": "DEV · Test Price",
    "devBillingTitle": "Dev Environment · Test Billing Amount",
    "devBillingDesc": "Visible only on localhost / DEBUG_MODE. Calls POST /api/admin/billing/config to hot-update the live checkout amount.",
    "devAmountLabel": "Test Amount (USD)",
    "devSecretLabel": "Backend X-Admin-Secret (stored in sessionStorage only)",
    "devSecretPlaceholder": "Enter ADMIN_SECRET…",
    "devPaywallLabel": "Enable username paywall (usernamePaywallEnabled)",
    "devApplyBtn": "Apply to Backend",
    "devApplying": "Updating…",
    "devApplyOk": "Backend test price updated to {price}",
    "devBadAmount": "Please enter a valid amount greater than 0",
    "topBtnSignIn": "My Identity",
    "topBtnGuestTag": "Sign In",
    "payProviderDescCreem": "Visa, Mastercard, Apple Pay & Google Pay — instant card checkout",
    "payBadgeCard": "Card / Fiat",
    "payBadgeCrypto": "Crypto",
    "devProvidersLabel": "Enabled Providers (enabledProviders)"
  },
  "ja": {
    "menuSignIn": "ログイン / ID",
    "menuAccountFallback": "ログイン済みアカウント",
    "titleSignIn": "ログイン",
    "titleManage": "アカウントと認証管理",
    "titleDisclaimer": "免責事項と利用規約",
    "titlePayment": "お支払い方法を選択",
    "titleUsername": "一意のユーザー名を登録",
    "subSignIn": "ログインは任意です。未ログインでも全ローカル機能を利用できます。",
    "subManage": "連携済みログイン方式・注文履歴・任意のユーザー名を管理",
    "subDisclaimer": "続行する前に以下の英語の免責事項と規約に同意してください",
    "subPayment": "1回限り {price} — クレジットカードまたは暗号資産でお支払い",
    "subUsername": "登録資格が有効です。固有の @username を設定してください。",
    "isolationBadge": "認証情報は site_auth_token に独立保存され、ローカルデータやバックアップと完全分離",
    "tabEmail": "メール",
    "tabWallet": "ウォレット",
    "emailLabel": "メールアドレス",
    "emailPlaceholder": "name@example.com",
    "codeLabel": "認証コード",
    "codePlaceholder": "6桁の認証コードを入力",
    "sendCode": "コード送信",
    "resendCode": "{s}秒後に再送",
    "verifyLogin": "認証してログイン",
    "verifying": "確認中…",
    "evmTitle": "EVM ウォレット",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Solana ウォレット",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "検出済み",
    "walletNotFound": "未インストール",
    "walletHint": "署名のみで所有権を確認します。オンチェーン取引やガス代は発生しません。",
    "loggedInNoHandle": "認証済みアカウント（ユーザー名未登録）",
    "loggedInBadge": "独立保存",
    "logout": "ログアウト",
    "optUsernameTitle": "一意の @username を登録（任意）",
    "optUsernameDesc": "ユーザー名の登録は任意です。未登録でも通常利用できます。必要な場合のみ {price} で登録可能です。",
    "optUsernameCta": "ユーザー名を登録 · {price}",
    "freeReadyTitle": "一意の @username を登録（任意）",
    "freeReadyDesc": "ユーザー名登録の資格が有効になっています。今すぐ固有の @username を設定できます。",
    "freeReadyCta": "ユーザー名を設定する",
    "backBtn": "戻る",
    "disclaimerCheckbox": "上記の英語免責事項および利用規約（返金不可を含む）に同意します",
    "disclaimerAgreeBtn": "同意して支払い方法を選択",
    "payFeeLabel": "一意ユーザー名 登録料（1回限り）",
    "payProviderBadge": "安全決済",
    "payMethodHeading": "お支払い方法を選択",
    "payProviderDescCrypto": "USDT / USDC / BTC / ETH / SOL など 300+ 通貨対応（決済画面で選択）",
    "payProviderDescGeneric": "外部の安全決済ページでお支払いを完了します",
    "payNoProviders": "現在利用可能な決済手段がありません。",
    "payProceedBtn": "{price} の支払いへ進む",
    "payCreating": "決済ページを作成中…",
    "payWaitingTitle": "お支払い確認を待機中…",
    "payWaitingDesc": "新しいタブで決済ページを開きました。自動で注文状態を同期し、確認後に登録が解放されます。",
    "payRefreshBtn": "支払い完了 · 状態を同期",
    "payReopenBtn": "決済ページを再度開く",
    "payChangeMethodBtn": "支払い方法を変更",
    "usernameLabel": "一意のユーザー名",
    "usernamePlaceholder": "例：ayuni_dev",
    "usernameHint": "グローバル識別子として使用されます。",
    "confirmBind": "ユーザー名を確定",
    "identitiesHeading": "連携済みのログイン方式",
    "emailRowTitle": "メール",
    "evmRowTitle": "EVM ウォレット",
    "solRowTitle": "Solana ウォレット",
    "notLinked": "未連携",
    "bindBtn": "連携",
    "rebindBtn": "変更",
    "unlinkBtn": "解除",
    "keepOneHint": "少なくとも1つのログイン方式が必要です",
    "newEmailPlaceholder": "連携するメールアドレスを入力…",
    "confirmLinkEmail": "メール連携を確定",
    "cancelBtn": "キャンセル",
    "ordersToggle": "支払い注文履歴",
    "ordersEmpty": "注文履歴はありません",
    "ordersRefresh": "更新",
    "ordersSyncBtn": "同期",
    "orderStatusPaid": "完了",
    "orderStatusPending": "確認待ち",
    "orderStatusFailed": "終了",
    "dangerToggle": "アカウントを削除…",
    "dangerTitle": "認証アカウントを完全削除",
    "dangerDesc": "クラウド上の認証記録のみ削除されます。ローカルの会話・メモリ・下書きは保持されます。",
    "deletePlaceholder": "ユーザー名または DELETE を入力",
    "deleteBtn": "削除する",
    "errInvalidEmail": "有効なメールアドレスを入力してください",
    "errSendCode": "認証コードの送信に失敗しました",
    "errNeedEmailCode": "メールアドレスと認証コードを入力してください",
    "errEmailLogin": "メールログインに失敗しました",
    "errWalletLogin": "ウォレット署名がキャンセルまたは失敗しました",
    "errAgreeTerms": "続行するには免責事項と規約に同意してください",
    "errNoProvider": "支払い方法を選択してください",
    "errCreatePay": "決済の作成に失敗しました",
    "errNeedUsername": "ユーザー名を入力してください",
    "errBindUsername": "ユーザー名の設定に失敗しました",
    "errLink": "連携に失敗しました",
    "errUnlink": "連携解除に失敗しました",
    "errDeleteConfirm": "確認テキストを入力してください",
    "errDeleteFail": "アカウント削除に失敗しました",
    "toastCodeSent": "{email} に認証コードを送信しました",
    "toastLoginOk": "ログインしました",
    "toastWalletOk": "ウォレットでログインしました",
    "toastPayOpened": "決済ページを開きました",
    "toastPayConfirmed": "お支払い確認済み！ユーザー名を設定してください",
    "toastPayPending": "まだ入金が確認されていません。しばらくしてから再度お試しください",
    "toastPayFailed": "注文が期限切れまたはキャンセルされました",
    "toastUsernameOk": "@{name} を登録しました",
    "toastLinkOk": "連携しました",
    "toastEmailLinkOk": "メールを連携しました",
    "toastUnlinkOk": "{provider} の連携を解除しました",
    "toastLogoutOk": "ログアウトしました（ローカルデータは保持）",
    "toastDeleteOk": "アカウントを削除しました（ローカルデータは保持）",
    "devBillingToggle": "DEV · テスト金額",
    "devBillingTitle": "開発環境 · テスト決済金額設定",
    "devBillingDesc": "localhost / DEBUG_MODE のみ表示。POST /api/admin/billing/config で実際の決済金額を即時更新します。",
    "devAmountLabel": "テスト金額 (USD)",
    "devSecretLabel": "X-Admin-Secret（sessionStorage のみ保持）",
    "devSecretPlaceholder": "ADMIN_SECRET を入力…",
    "devPaywallLabel": "有料ペイウォールを有効化 (usernamePaywallEnabled)",
    "devApplyBtn": "バックエンドへ反映",
    "devApplying": "更新中…",
    "devApplyOk": "テスト金額を {price} に更新しました",
    "devBadAmount": "0 より大きい金額を入力してください",
    "topBtnSignIn": "マイ ID",
    "topBtnGuestTag": "ログイン",
    "payProviderDescCreem": "Visa / Mastercard / Apple Pay / Google Pay 対応のカード決済",
    "payBadgeCard": "カード / 法定通貨",
    "payBadgeCrypto": "暗号資産",
    "devProvidersLabel": "有効な決済プロバイダー (enabledProviders)"
  },
  "ko": {
    "menuSignIn": "로그인 / ID",
    "menuAccountFallback": "로그인된 계정",
    "titleSignIn": "로그인",
    "titleManage": "계정 및 인증 관리",
    "titleDisclaimer": "면책 조항 및 약관",
    "titlePayment": "결제 수단 선택",
    "titleUsername": "고유 사용자 이름 등록",
    "subSignIn": "선택 사항입니다. 로그인 없이도 모든 로컬 기능을 사용할 수 있습니다.",
    "subManage": "연결된 로그인 수단, 주문 내역 및 선택적 사용자 이름 관리",
    "subDisclaimer": "진행하기 전에 아래 영문 면책 조항 및 약관에 동의해 주세요",
    "subPayment": "1회성 {price} 결제 — 카드 또는 암호화폐 결제 수단 선택",
    "subUsername": "등록 권한이 활성화되었습니다. 고유 @username을 설정하세요.",
    "isolationBadge": "토큰은 site_auth_token에 독립 저장되며 로컬 데이터·백업과 완전히 분리됩니다",
    "tabEmail": "이메일",
    "tabWallet": "지갑",
    "emailLabel": "이메일 주소",
    "emailPlaceholder": "name@example.com",
    "codeLabel": "인증 코드",
    "codePlaceholder": "6자리 코드 입력",
    "sendCode": "코드 전송",
    "resendCode": "{s}초 후 재전송",
    "verifyLogin": "인증 및 로그인",
    "verifying": "확인 중…",
    "evmTitle": "EVM 지갑",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Solana 지갑",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "감지됨",
    "walletNotFound": "미설치",
    "walletHint": "서명으로 소유권만 확인하며 온체인 트랜잭션이나 가스비가 발생하지 않습니다.",
    "loggedInNoHandle": "인증된 계정 (사용자 이름 미등록)",
    "loggedInBadge": "독립 저장",
    "logout": "로그아웃",
    "optUsernameTitle": "고유 @username 등록 (선택 사항)",
    "optUsernameDesc": "사용자 이름 등록은 필수가 아닙니다. 등록 없이도 계정과 모든 로컬 기능을 사용할 수 있으며, 원할 때 {price}로 등록할 수 있습니다.",
    "optUsernameCta": "고유 사용자 이름 등록 · {price}",
    "freeReadyTitle": "고유 @username 등록 (선택 사항)",
    "freeReadyDesc": "고유 사용자 이름 설정 권한이 활성화되어 있습니다. 지금 @username을 설정하세요.",
    "freeReadyCta": "사용자 이름 설정하기",
    "backBtn": "뒤로",
    "disclaimerCheckbox": "위 영문 면책 조항 및 서비스 약관(환불 불가 포함)에 동의합니다",
    "disclaimerAgreeBtn": "동의 및 결제 수단 선택",
    "payFeeLabel": "고유 사용자 이름 1회성 등록비",
    "payProviderBadge": "안전 결제",
    "payMethodHeading": "결제 수단 선택",
    "payProviderDescCrypto": "USDT / USDC / BTC / ETH / SOL 등 300+ 암호화폐 지원 (결제창에서 선택)",
    "payProviderDescGeneric": "안전한 호스팅 결제 페이지에서 1회성 결제를 진행합니다",
    "payNoProviders": "현재 활성화된 결제 수단이 없습니다.",
    "payProceedBtn": "{price} 결제하기",
    "payCreating": "결제창 생성 중…",
    "payWaitingTitle": "결제 확인 대기 중…",
    "payWaitingDesc": "새 탭에서 결제창이 열렸습니다. 자동으로 주문 상태를 동기화하며 확인 즉시 등록이 열립니다.",
    "payRefreshBtn": "결제 완료 · 상태 동기화",
    "payReopenBtn": "결제창 다시 열기",
    "payChangeMethodBtn": "결제 수단 변경",
    "usernameLabel": "고유 사용자 이름",
    "usernamePlaceholder": "예: ayuni_dev",
    "usernameHint": "전역 고유 식별자로 사용됩니다.",
    "confirmBind": "사용자 이름 등록",
    "identitiesHeading": "연결된 로그인 수단",
    "emailRowTitle": "이메일",
    "evmRowTitle": "EVM 지갑",
    "solRowTitle": "Solana 지갑",
    "notLinked": "미연결",
    "bindBtn": "연결",
    "rebindBtn": "변경",
    "unlinkBtn": "해제",
    "keepOneHint": "최소 1개의 로그인 수단을 유지해야 합니다",
    "newEmailPlaceholder": "연결할 이메일 주소 입력…",
    "confirmLinkEmail": "이메일 연결 확인",
    "cancelBtn": "취소",
    "ordersToggle": "결제 주문 내역",
    "ordersEmpty": "결제 주문 내역이 없습니다",
    "ordersRefresh": "새로고침",
    "ordersSyncBtn": "동기화",
    "orderStatusPaid": "결제 완료",
    "orderStatusPending": "대기 중",
    "orderStatusFailed": "만료됨",
    "dangerToggle": "계정 삭제…",
    "dangerTitle": "인증 계정 영구 삭제",
    "dangerDesc": "클라우드 인증 정보만 삭제되며 로컬 대화·메모리·초안에는 영향을 주지 않습니다.",
    "deletePlaceholder": "사용자 이름 또는 DELETE 입력",
    "deleteBtn": "삭제 확인",
    "errInvalidEmail": "유효한 이메일 주소를 입력하세요",
    "errSendCode": "인증 코드 전송에 실패했습니다",
    "errNeedEmailCode": "이메일과 인증 코드를 모두 입력하세요",
    "errEmailLogin": "이메일 로그인에 실패했습니다",
    "errWalletLogin": "지갑 서명이 취소되었거나 실패했습니다",
    "errAgreeTerms": "계속하려면 면책 조항 및 약관에 동의해 주세요",
    "errNoProvider": "결제 수단을 먼저 선택하세요",
    "errCreatePay": "결제 생성에 실패했습니다",
    "errNeedUsername": "고유 사용자 이름을 입력하세요",
    "errBindUsername": "사용자 이름 설정에 실패했습니다",
    "errLink": "연결에 실패했습니다",
    "errUnlink": "연결 해제에 실패했습니다",
    "errDeleteConfirm": "확인 문구를 입력하세요",
    "errDeleteFail": "계정 삭제에 실패했습니다",
    "toastCodeSent": "{email}(으)로 인증 코드를 보냈습니다",
    "toastLoginOk": "로그인되었습니다",
    "toastWalletOk": "지갑 로그인 완료",
    "toastPayOpened": "결제창을 열었습니다",
    "toastPayConfirmed": "결제가 확인되었습니다! 사용자 이름을 설정하세요",
    "toastPayPending": "아직 입금이 확인되지 않았습니다. 잠시 후 다시 시도하세요",
    "toastPayFailed": "주문이 만료되었거나 취소되었습니다",
    "toastUsernameOk": "@{name} 등록 완료",
    "toastLinkOk": "연결되었습니다",
    "toastEmailLinkOk": "이메일이 연결되었습니다",
    "toastUnlinkOk": "{provider} 연결이 해제되었습니다",
    "toastLogoutOk": "로그아웃되었습니다 (로컬 데이터 유지)",
    "toastDeleteOk": "계정이 삭제되었습니다 (로컬 데이터 유지)",
    "devBillingToggle": "DEV · 테스트 금액",
    "devBillingTitle": "개발 환경 · 테스트 결제 금액 설정",
    "devBillingDesc": "localhost / DEBUG_MODE에서만 표시됩니다. POST /api/admin/billing/config로 실제 결제 금액을 즉시 변경합니다.",
    "devAmountLabel": "테스트 금액 (USD)",
    "devSecretLabel": "X-Admin-Secret (sessionStorage에만 임시 저장)",
    "devSecretPlaceholder": "ADMIN_SECRET 입력…",
    "devPaywallLabel": "사용자 이름 유료 결제 활성화 (usernamePaywallEnabled)",
    "devApplyBtn": "백엔드에 적용",
    "devApplying": "적용 중…",
    "devApplyOk": "백엔드 테스트 금액이 {price}(으)로 변경되었습니다",
    "devBadAmount": "0보다 큰 유효한 금액을 입력하세요",
    "topBtnSignIn": "내 신원",
    "topBtnGuestTag": "로그인",
    "payProviderDescCreem": "Visa / Mastercard / Apple Pay / Google Pay 즉시 카드 결제",
    "payBadgeCard": "카드 / 법정화폐",
    "payBadgeCrypto": "암호화폐",
    "devProvidersLabel": "활성 결제 채널 (enabledProviders)"
  },
  "fr": {
    "menuSignIn": "Connexion / ID",
    "menuAccountFallback": "Compte connecté",
    "titleSignIn": "Connexion",
    "titleManage": "Compte et identités",
    "titleDisclaimer": "Avertissement et conditions",
    "titlePayment": "Choisir le mode de paiement",
    "titleUsername": "Enregistrer un pseudo unique",
    "subSignIn": "Connexion facultative. Toutes les fonctions locales restent disponibles.",
    "subManage": "Gérer vos connexions, commandes et pseudo optionnel",
    "subDisclaimer": "Veuillez lire et accepter les conditions en anglais ci-dessous",
    "subPayment": "Frais uniques de {price} — payez par carte ou cryptomonnaie",
    "subUsername": "Accès débloqué. Choisissez votre @username unique.",
    "isolationBadge": "Stocké dans site_auth_token — totalement isolé des données locales et sauvegardes",
    "tabEmail": "E-mail",
    "tabWallet": "Portefeuille",
    "emailLabel": "Adresse e-mail",
    "emailPlaceholder": "nom@exemple.com",
    "codeLabel": "Code de vérification",
    "codePlaceholder": "Code à 6 chiffres",
    "sendCode": "Envoyer",
    "resendCode": "Renvoyer ({s}s)",
    "verifyLogin": "Vérifier et se connecter",
    "verifying": "Vérification…",
    "evmTitle": "Portefeuille EVM",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Portefeuille Solana",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "Détecté",
    "walletNotFound": "Non installé",
    "walletHint": "La signature vérifie uniquement la propriété. Aucune transaction ni frais de gaz.",
    "loggedInNoHandle": "Compte vérifié (sans pseudo)",
    "loggedInBadge": "Isolé",
    "logout": "Déconnexion",
    "optUsernameTitle": "Enregistrer un @username unique (optionnel)",
    "optUsernameDesc": "Le pseudo est facultatif. Vous pouvez utiliser votre compte gratuitement ou réserver un identifiant unique ({price}, paiement unique).",
    "optUsernameCta": "Enregistrer un pseudo · {price}",
    "freeReadyTitle": "Enregistrer un @username unique (optionnel)",
    "freeReadyDesc": "Votre compte est prêt à définir un pseudo unique. Choisissez votre @username.",
    "freeReadyCta": "Définir le pseudo unique",
    "backBtn": "Retour",
    "disclaimerCheckbox": "J’ai lu et j’accepte l’avertissement et les conditions en anglais ci-dessus (paiement non remboursable).",
    "disclaimerAgreeBtn": "Accepter et choisir le paiement",
    "payFeeLabel": "Frais uniques de pseudo unique",
    "payProviderBadge": "Paiement sécurisé",
    "payMethodHeading": "Choisir un mode de paiement",
    "payProviderDescCrypto": "300+ cryptos (USDT, USDC, BTC, ETH, SOL) — choix sur la page de paiement",
    "payProviderDescGeneric": "Paiement unique sécurisé via la page hébergée",
    "payNoProviders": "Aucun mode de paiement disponible pour le moment.",
    "payProceedBtn": "Payer {price}",
    "payCreating": "Création de la commande…",
    "payWaitingTitle": "En attente de confirmation…",
    "payWaitingDesc": "Page de paiement ouverte dans un nouvel onglet. Synchronisation automatique du statut en cours.",
    "payRefreshBtn": "J’ai payé · Synchroniser",
    "payReopenBtn": "Rouvrir le paiement",
    "payChangeMethodBtn": "Changer de méthode",
    "usernameLabel": "Pseudo unique",
    "usernamePlaceholder": "ex. ayuni_dev",
    "usernameHint": "Votre identifiant global unique.",
    "confirmBind": "Confirmer le pseudo",
    "identitiesHeading": "Méthodes de connexion associées",
    "emailRowTitle": "E-mail",
    "evmRowTitle": "Portefeuille EVM",
    "solRowTitle": "Portefeuille Solana",
    "notLinked": "Non lié",
    "bindBtn": "Lier",
    "rebindBtn": "Modifier",
    "unlinkBtn": "Délier",
    "keepOneHint": "Conservez au moins une méthode de connexion",
    "newEmailPlaceholder": "Saisir l’e-mail à associer…",
    "confirmLinkEmail": "Confirmer l’association",
    "cancelBtn": "Annuler",
    "ordersToggle": "Historique des commandes",
    "ordersEmpty": "Aucune commande pour le moment",
    "ordersRefresh": "Actualiser",
    "ordersSyncBtn": "Synchroniser",
    "orderStatusPaid": "Payé",
    "orderStatusPending": "En attente",
    "orderStatusFailed": "Expiré",
    "dangerToggle": "Supprimer le compte…",
    "dangerTitle": "Supprimer définitivement le compte",
    "dangerDesc": "Supprime uniquement l’identité cloud. Vos discussions et brouillons locaux restent intacts.",
    "deletePlaceholder": "Saisissez pseudo ou DELETE",
    "deleteBtn": "Supprimer",
    "errInvalidEmail": "Veuillez saisir une adresse e-mail valide",
    "errSendCode": "Échec de l’envoi du code",
    "errNeedEmailCode": "Veuillez saisir l’e-mail et le code",
    "errEmailLogin": "Échec de la connexion par e-mail",
    "errWalletLogin": "Signature annulée ou échouée",
    "errAgreeTerms": "Veuillez accepter les conditions avant de continuer",
    "errNoProvider": "Veuillez choisir un mode de paiement",
    "errCreatePay": "Échec de la création du paiement",
    "errNeedUsername": "Veuillez saisir un pseudo unique",
    "errBindUsername": "Échec de l’enregistrement du pseudo",
    "errLink": "Échec de l’association",
    "errUnlink": "Échec de la dissociation",
    "errDeleteConfirm": "Veuillez saisir le texte de confirmation",
    "errDeleteFail": "Échec de la suppression du compte",
    "toastCodeSent": "Code envoyé à {email}",
    "toastLoginOk": "Connecté avec succès",
    "toastWalletOk": "Portefeuille connecté",
    "toastPayOpened": "Page de paiement ouverte",
    "toastPayConfirmed": "Paiement confirmé ! Définissez votre @username.",
    "toastPayPending": "Paiement pas encore confirmé. Réessayez dans un instant.",
    "toastPayFailed": "Commande expirée ou annulée.",
    "toastUsernameOk": "@{name} enregistré",
    "toastLinkOk": "Association réussie",
    "toastEmailLinkOk": "E-mail associé avec succès",
    "toastUnlinkOk": "{provider} dissocié",
    "toastLogoutOk": "Déconnecté (données locales préservées)",
    "toastDeleteOk": "Compte supprimé (données locales préservées)",
    "devBillingToggle": "DEV · Prix test",
    "devBillingTitle": "Environnement Dev · Montant de test",
    "devBillingDesc": "Visible uniquement en localhost / DEBUG_MODE. Appelle POST /api/admin/billing/config pour mettre à jour le montant.",
    "devAmountLabel": "Montant de test (USD)",
    "devSecretLabel": "X-Admin-Secret (sessionStorage uniquement)",
    "devSecretPlaceholder": "Saisir ADMIN_SECRET…",
    "devPaywallLabel": "Activer le paywall pseudo (usernamePaywallEnabled)",
    "devApplyBtn": "Appliquer au backend",
    "devApplying": "Mise à jour…",
    "devApplyOk": "Montant de test mis à jour : {price}",
    "devBadAmount": "Veuillez saisir un montant supérieur à 0",
    "topBtnSignIn": "Mon ID",
    "topBtnGuestTag": "Connexion",
    "payProviderDescCreem": "Visa, Mastercard, Apple Pay et Google Pay — paiement par carte",
    "payBadgeCard": "Carte / Fiat",
    "payBadgeCrypto": "Crypto",
    "devProvidersLabel": "Passerelles activées (enabledProviders)"
  },
  "es": {
    "menuSignIn": "Iniciar sesión / ID",
    "menuAccountFallback": "Cuenta conectada",
    "titleSignIn": "Iniciar sesión",
    "titleManage": "Cuenta e identidades",
    "titleDisclaimer": "Descargo de responsabilidad y acuerdo",
    "titlePayment": "Elegir método de pago",
    "titleUsername": "Registrar usuario único",
    "subSignIn": "Opcional. Todas las funciones locales funcionan sin iniciar sesión.",
    "subManage": "Administra tus accesos, pedidos y usuario único opcional",
    "subDisclaimer": "Lee y acepta los términos en inglés antes de continuar",
    "subPayment": "Pago único de {price} — paga con tarjeta o criptomonedas",
    "subUsername": "Habilitado. Elige tu @username único global.",
    "isolationBadge": "Guardado en site_auth_token — aislado de datos locales y copias de seguridad",
    "tabEmail": "Correo",
    "tabWallet": "Billetera",
    "emailLabel": "Correo electrónico",
    "emailPlaceholder": "nombre@ejemplo.com",
    "codeLabel": "Código de verificación",
    "codePlaceholder": "Código de 6 dígitos",
    "sendCode": "Enviar código",
    "resendCode": "Reenviar ({s}s)",
    "verifyLogin": "Verificar e iniciar sesión",
    "verifying": "Verificando…",
    "evmTitle": "Billetera EVM",
    "evmSub": "MetaMask · OKX · Rabby",
    "solTitle": "Billetera Solana",
    "solSub": "Phantom · OKX · Backpack",
    "walletDetected": "Detectada",
    "walletNotFound": "No instalada",
    "walletHint": "La firma solo verifica propiedad. Sin transacciones on-chain ni gas.",
    "loggedInNoHandle": "Cuenta verificada (sin usuario)",
    "loggedInBadge": "Aislado",
    "logout": "Cerrar sesión",
    "optUsernameTitle": "Registrar @username único (opcional)",
    "optUsernameDesc": "El registro de usuario es opcional. Puedes usar tu cuenta y funciones locales gratis, o registrar un identificador único ({price} pago único).",
    "optUsernameCta": "Registrar usuario único · {price}",
    "freeReadyTitle": "Registrar @username único (opcional)",
    "freeReadyDesc": "Tu cuenta está habilitada para elegir un usuario único. Configura tu @username ahora.",
    "freeReadyCta": "Configurar usuario único",
    "backBtn": "Volver",
    "disclaimerCheckbox": "He leído y acepto el descargo de responsabilidad y acuerdo en inglés anterior (pago no reembolsable).",
    "disclaimerAgreeBtn": "Aceptar y elegir pago",
    "payFeeLabel": "Tarifa única de usuario único",
    "payProviderBadge": "Pago seguro",
    "payMethodHeading": "Selecciona método de pago",
    "payProviderDescCrypto": "Más de 300 criptomonedas (USDT, USDC, BTC, ETH, SOL) — elige al pagar",
    "payProviderDescGeneric": "Completa el pago único de forma segura en la pasarela alojada",
    "payNoProviders": "No hay métodos de pago activos en este momento.",
    "payProceedBtn": "Continuar a pagar {price}",
    "payCreating": "Creando orden…",
    "payWaitingTitle": "Esperando confirmación de pago…",
    "payWaitingDesc": "La pasarela se abrió en una pestaña nueva. Sincronizamos el estado automáticamente.",
    "payRefreshBtn": "Ya pagué · Sincronizar",
    "payReopenBtn": "Reabrir pasarela",
    "payChangeMethodBtn": "Cambiar método",
    "usernameLabel": "Usuario único",
    "usernamePlaceholder": "ej. ayuni_dev",
    "usernameHint": "Tu identificador global único.",
    "confirmBind": "Confirmar usuario",
    "identitiesHeading": "Métodos de acceso vinculados",
    "emailRowTitle": "Correo",
    "evmRowTitle": "Billetera EVM",
    "solRowTitle": "Billetera Solana",
    "notLinked": "Sin vincular",
    "bindBtn": "Vincular",
    "rebindBtn": "Cambiar",
    "unlinkBtn": "Desvincular",
    "keepOneHint": "Mantén al menos un método de acceso",
    "newEmailPlaceholder": "Ingresa el correo a vincular…",
    "confirmLinkEmail": "Confirmar correo",
    "cancelBtn": "Cancelar",
    "ordersToggle": "Historial de pedidos",
    "ordersEmpty": "Aún no hay pedidos de pago",
    "ordersRefresh": "Actualizar",
    "ordersSyncBtn": "Sincronizar",
    "orderStatusPaid": "Pagado",
    "orderStatusPending": "Pendiente",
    "orderStatusFailed": "Cerrado",
    "dangerToggle": "Eliminar cuenta…",
    "dangerTitle": "Eliminar cuenta de identidad",
    "dangerDesc": "Solo borra tu identidad en la nube. Tus chats, memorias y borradores locales permanecen intactos.",
    "deletePlaceholder": "Escribe tu usuario o DELETE",
    "deleteBtn": "Eliminar",
    "errInvalidEmail": "Ingresa un correo electrónico válido",
    "errSendCode": "No se pudo enviar el código",
    "errNeedEmailCode": "Ingresa el correo y el código",
    "errEmailLogin": "Error al iniciar sesión con correo",
    "errWalletLogin": "Firma de billetera cancelada o fallida",
    "errAgreeTerms": "Acepta los términos y el descargo antes de continuar",
    "errNoProvider": "Selecciona primero un método de pago",
    "errCreatePay": "Error al crear la orden de pago",
    "errNeedUsername": "Ingresa un nombre de usuario único",
    "errBindUsername": "No se pudo guardar el usuario",
    "errLink": "Error al vincular identidad",
    "errUnlink": "Error al desvincular",
    "errDeleteConfirm": "Ingresa el texto de confirmación",
    "errDeleteFail": "Error al eliminar la cuenta",
    "toastCodeSent": "Código enviado a {email}",
    "toastLoginOk": "Sesión iniciada",
    "toastWalletOk": "Billetera conectada",
    "toastPayOpened": "Pasarela de pago abierta",
    "toastPayConfirmed": "¡Pago confirmado! Ya puedes registrar tu @username.",
    "toastPayPending": "Aún no se confirma el pago. Intenta en unos segundos.",
    "toastPayFailed": "El pedido expiró o fue cancelado.",
    "toastUsernameOk": "Usuario @{name} registrado",
    "toastLinkOk": "Vinculado correctamente",
    "toastEmailLinkOk": "Correo vinculado correctamente",
    "toastUnlinkOk": "{provider} desvinculado",
    "toastLogoutOk": "Sesión cerrada (datos locales intactos)",
    "toastDeleteOk": "Cuenta eliminada (datos locales intactos)",
    "devBillingToggle": "DEV · Precio test",
    "devBillingTitle": "Entorno Dev · Importe de prueba",
    "devBillingDesc": "Solo visible en localhost / DEBUG_MODE. Llama a POST /api/admin/billing/config para actualizar el monto real.",
    "devAmountLabel": "Importe de prueba (USD)",
    "devSecretLabel": "X-Admin-Secret (solo en sessionStorage)",
    "devSecretPlaceholder": "Ingresa ADMIN_SECRET…",
    "devPaywallLabel": "Activar pago de usuario (usernamePaywallEnabled)",
    "devApplyBtn": "Aplicar al backend",
    "devApplying": "Actualizando…",
    "devApplyOk": "Importe de prueba actualizado a {price}",
    "devBadAmount": "Ingresa un importe válido mayor que 0",
    "topBtnSignIn": "Mi ID",
    "topBtnGuestTag": "Acceder",
    "payProviderDescCreem": "Visa, Mastercard, Apple Pay y Google Pay — pago rápido con tarjeta",
    "payBadgeCard": "Tarjeta / Fiat",
    "payBadgeCrypto": "Cripto",
    "devProvidersLabel": "Pasarelas activas (enabledProviders)"
  }
};

  function resolveAuthLang() {
    const raw = String(
      (typeof globalScope.getLangCode === 'function' ? globalScope.getLangCode() : '') ||
      (typeof document !== 'undefined' && document.documentElement && document.documentElement.lang) ||
      (typeof navigator !== 'undefined' && navigator.language) ||
      'zh-CN'
    ).toLowerCase();
    if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0 || raw.indexOf('zh-hant') === 0) return 'zh-TW';
    if (raw.indexOf('zh') === 0) return 'zh-CN';
    if (raw.indexOf('ja') === 0) return 'ja';
    if (raw.indexOf('ko') === 0) return 'ko';
    if (raw.indexOf('fr') === 0) return 'fr';
    if (raw.indexOf('es') === 0) return 'es';
    return 'en';
  }

  function authTr(key, vars, langOverride) {
    const bucket = langOverride || resolveAuthLang();
    const dict = AUTH_I18N[bucket] || AUTH_I18N.en;
    let out = (dict && dict[key]) || AUTH_I18N.en[key] || key;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  function shortLabel(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    if (s.indexOf('@') > 0) {
      return s.length > 26 ? (s.slice(0, 12) + '…' + s.slice(s.indexOf('@'))) : s;
    }
    return s.length > 16 ? (s.slice(0, 7) + '…' + s.slice(-5)) : s;
  }

  function formatBillingPrice(billing) {
    const rawAmt = billing ? (billing.priceAmount !== undefined ? billing.priceAmount : billing.amount) : undefined;
    const parsed = (rawAmt !== undefined && rawAmt !== null && rawAmt !== '') ? Number(rawAmt) : NaN;
    const amount = (Number.isFinite(parsed) && parsed > 0) ? parsed : 5;
    const cur = String((billing && (billing.priceCurrency || billing.currency)) || 'usd').toUpperCase();
    const numStr = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
    // Insert U+2060 (Word Joiner) so legacy DOM price-scrubbers cannot overwrite $5 USD to $0 USD
    return cur === 'USD' ? ('$\u2060' + numStr + '\u2060 USD') : (numStr + '\u2060 ' + cur);
  }

  function getPrimaryIdentityLabel(user, fallback) {
    if (!user) return fallback || '';
    if (user.username) return '@' + user.username;
    const ids = user.identities || {};
    const first = ids.email || ids.evm || ids.solana || '';
    return first ? shortLabel(first) : (user.uid ? ('UID ' + user.uid) : (fallback || ''));
  }

  function registerAuthI18nStore(Alpine) {
    if (!Alpine) return;
    if (!Alpine.store('authI18n')) {
      Alpine.store('authI18n', {
        lang: resolveAuthLang(),
        t: function (key, vars) {
          return authTr(key, vars, this.lang);
        },
        menuAccountLabel: function (user) {
          return getPrimaryIdentityLabel(user, authTr('menuAccountFallback', null, this.lang));
        },
        avatarLetter: function (user) {
          const raw = (user && user.username)
            || (user && user.identities && (user.identities.email || user.identities.evm || user.identities.solana))
            || (user && user.uid)
            || 'A';
          const clean = String(raw).replace(/^0x/i, '').trim();
          return (clean.charAt(0) || 'A').toUpperCase();
        },
        sync: function () {
          const next = resolveAuthLang();
          if (this.lang !== next) this.lang = next;
        }
      });
    }
    const store = Alpine.store('authI18n');
    store.sync();
    if (!globalScope.__aynAuthLangObserver && typeof MutationObserver !== 'undefined' && document.documentElement) {
      globalScope.__aynAuthLangObserver = new MutationObserver(function () {
        store.sync();
      });
      globalScope.__aynAuthLangObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['lang']
      });
    }
  }

  document.addEventListener('alpine:init', function () {
    registerAuthI18nStore(globalScope.Alpine);
  });
  if (globalScope.Alpine && globalScope.Alpine.store) {
    registerAuthI18nStore(globalScope.Alpine);
  }

  const DEV_ADMIN_SECRET_KEY = 'site_auth_dev_admin_secret';

  function isDevEnv() {
    try {
      const h = String(globalScope.location && globalScope.location.hostname || '').toLowerCase();
      if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h.endsWith('.local')) return true;
      if (globalScope.location && globalScope.location.protocol === 'file:') return true;
    } catch (_) {}
    try {
      if (typeof DEBUG_MODE !== 'undefined' && DEBUG_MODE) return true;
    } catch (_) {}
    return false;
  }

  function loadDevAdminSecret() {
    try { return sessionStorage.getItem(DEV_ADMIN_SECRET_KEY) || ''; } catch (_) { return ''; }
  }

  function saveDevAdminSecret(val) {
    try {
      if (val) sessionStorage.setItem(DEV_ADMIN_SECRET_KEY, String(val));
      else sessionStorage.removeItem(DEV_ADMIN_SECRET_KEY);
    } catch (_) {}
  }

  function getAuthCfg() {
    const c = globalScope.AYN_AUTH_CONFIG || {};
    return {
      enabled: c.enabled !== false,
      apiBase: String(c.apiBase || 'https://auth.ayniw.io').trim()
    };
  }

  function showToast(msg, type) {
    if (typeof globalScope.UI !== 'undefined' && typeof globalScope.UI.toast === 'function') {
      globalScope.UI.toast(msg, type || 'info');
    }
  }

  function closeTopMorePopover() {
    const pop = document.getElementById('topMorePopover');
    if (pop) pop.classList.add('hidden');
    const btn = document.getElementById('topMoreBtn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  globalScope.aynAuthModal = function aynAuthModal() {
    return {
      open: false,
      view: 'main', // 'main' | 'disclaimer' | 'payment' | 'bind_username'
      tab: 'email',
      busy: false,
      errMsg: '',

      // Email / OTP
      email: '',
      code: '',
      countdown: 0,
      _timer: null,

      // Optional paid username flow
      disclaimerAgreed: false,
      selectedProvider: '',
      pendingCheckoutUrl: '',
      pendingOrderId: '',
      _pollingActive: false,

      // Username input
      usernameInput: '',

      // Account management sub-panels
      linkingEmail: false,
      showOrdersBox: false,
      ordersLoading: false,
      orders: [],
      showDeleteBox: false,
      deleteConfirm: '',

      // Dev-only billing test panel (hidden in production)
      isDev: isDevEnv(),
      showDevBilling: false,
      devPriceAmount: '',
      devPaywallEnabled: true,
      devProviders: ['creem', 'nowpayments'],
      devAdminSecret: loadDevAdminSecret(),

      init() {
        const self = this;
        globalScope.addEventListener('ayn-auth-open', function (ev) {
          const detail = (ev && ev.detail) || {};
          self.openModal(detail.view || 'main', detail.orderId || '');
        });
      },

      t(key, vars) {
        if (this.$store && this.$store.authI18n) {
          return this.$store.authI18n.t(key, vars);
        }
        return authTr(key, vars);
      },

      priceText() {
        return formatBillingPrice(this.$store && this.$store.auth && this.$store.auth.billing);
      },

      priceAmountDisplay() {
        const b = this.$store && this.$store.auth && this.$store.auth.billing;
        const rawAmt = b ? (b.priceAmount !== undefined ? b.priceAmount : b.amount) : undefined;
        const parsed = (rawAmt !== undefined && rawAmt !== null && rawAmt !== '') ? Number(rawAmt) : NaN;
        const amt = (Number.isFinite(parsed) && parsed > 0) ? parsed : 5;
        return amt.toFixed(2);
      },

      priceCurrencyDisplay() {
        const b = this.$store && this.$store.auth && this.$store.auth.billing;
        return String((b && b.priceCurrency) || 'usd').toUpperCase();
      },

      _getFrontendProviderRule(providerId) {
        const cfg = globalScope.AYN_AUTH_CONFIG || {};
        const map = cfg.paymentProviders;
        if (!map || typeof map !== 'object') return { hasRule: false, enabled: true, kind: '' };
        const id = String(providerId || '').trim().toLowerCase();
        const keys = Object.keys(map);
        for (let i = 0; i < keys.length; i++) {
          if (keys[i].toLowerCase() === id) {
            const raw = map[keys[i]];
            if (typeof raw === 'boolean') return { hasRule: true, enabled: raw, kind: '', order: i };
            if (raw && typeof raw === 'object') {
              return {
                hasRule: true,
                enabled: raw.enabled !== false,
                kind: String(raw.kind || '').toLowerCase(),
                order: i
              };
            }
          }
        }
        return {
          hasRule: false,
          enabled: cfg.allowUnknownProviders === true,
          kind: '',
          order: 9999
        };
      },

      providersList() {
        const b = this.$store && this.$store.auth && this.$store.auth.billing;
        const rawList = Array.isArray(b && b.providers) ? b.providers : [];
        const self = this;
        return rawList
          .filter(function (p) {
            if (!p || !p.id) return false;
            return self._getFrontendProviderRule(p.id).enabled;
          })
          .sort(function (a, bItem) {
            return self._getFrontendProviderRule(a.id).order - self._getFrontendProviderRule(bItem.id).order;
          });
      },

      devKnownProviders() {
        const cfg = globalScope.AYN_AUTH_CONFIG || {};
        const map = (cfg.paymentProviders && typeof cfg.paymentProviders === 'object') ? cfg.paymentProviders : {};
        const b = this.$store && this.$store.auth && this.$store.auth.billing;
        const rawList = Array.isArray(b && b.providers) ? b.providers : [];
        const seen = [];
        Object.keys(map).forEach(function (k) {
          const id = String(k || '').trim();
          if (id && seen.indexOf(id) === -1) seen.push(id);
        });
        rawList.forEach(function (p) {
          const id = String((p && p.id) || '').trim();
          if (id && seen.indexOf(id) === -1) seen.push(id);
        });
        if (!seen.length) return ['creem', 'nowpayments'];
        return seen;
      },

      providerKind(provider) {
        const id = String((provider && provider.id) || '').toLowerCase();
        const rule = this._getFrontendProviderRule(id);
        if (rule.kind === 'card' || rule.kind === 'crypto' || rule.kind === 'generic') {
          return rule.kind;
        }
        if (id.indexOf('creem') !== -1 || id.indexOf('stripe') !== -1 || id.indexOf('paypal') !== -1 || id.indexOf('card') !== -1) {
          return 'card';
        }
        if (id.indexOf('nowpayments') !== -1 || id.indexOf('crypto') !== -1 || id.indexOf('coinbase') !== -1) {
          return 'crypto';
        }
        return 'generic';
      },

      providerBadge(provider) {
        const kind = this.providerKind(provider);
        if (kind === 'card') return this.t('payBadgeCard');
        if (kind === 'crypto') return this.t('payBadgeCrypto');
        return '';
      },

      providerLogoSvg(provider) {
        const id = String((provider && provider.id) || '').toLowerCase();
        // Creem official warm peach-coral rounded badge + scoop/C emblem
        if (id.indexOf('creem') !== -1) {
          return '<svg width="22" height="22" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<defs><linearGradient id="aynCreemG" x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#FFA585"/><stop offset="100%" stop-color="#FF6B4A"/>' +
            '</linearGradient></defs>' +
            '<rect x="2" y="2" width="28" height="28" rx="8.5" fill="url(#aynCreemG)"/>' +
            '<path d="M21.4 11.7C20.2 10.2 18.4 9.3 16.3 9.3C12.5 9.3 9.5 12.3 9.5 16C9.5 19.7 12.5 22.7 16.3 22.7C18.5 22.7 20.4 21.7 21.6 20.1" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>' +
            '<circle cx="17.2" cy="16" r="2.3" fill="#FFFFFF"/>' +
            '</svg>';
        }
        // NOWPayments official vibrant sky-blue rounded badge + stylized N-ribbon emblem
        if (id.indexOf('nowpayments') !== -1) {
          return '<svg width="22" height="22" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<defs><linearGradient id="aynNowpG" x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">' +
            '<stop offset="0%" stop-color="#00C6FF"/><stop offset="100%" stop-color="#0072FF"/>' +
            '</linearGradient></defs>' +
            '<rect x="2" y="2" width="28" height="28" rx="8.5" fill="url(#aynNowpG)"/>' +
            '<path d="M10.2 21.8V10.6C10.2 9.8 11.1 9.4 11.7 9.9L20.3 18.5V10.2" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>' +
            '<path d="M21.8 10.2V21.4C21.8 22.2 20.9 22.6 20.3 22.1L11.7 13.5V21.8" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92"/>' +
            '</svg>';
        }
        // Stripe (future-ready)
        if (id.indexOf('stripe') !== -1) {
          return '<svg width="22" height="22" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<rect x="2" y="2" width="28" height="28" rx="8.5" fill="#635BFF"/>' +
            '<path d="M15.1 13.2C15.1 12.4 15.8 12.0 16.9 12.0C18.3 12.0 19.9 12.4 21.2 13.1V9.3C19.8 8.7 18.4 8.5 16.9 8.5C13.3 8.5 10.9 10.4 10.9 13.5C10.9 18.3 17.5 17.5 17.5 19.6C17.5 20.5 16.7 20.9 15.5 20.9C13.8 20.9 11.9 20.2 10.4 19.3V23.2C12.0 23.9 13.7 24.3 15.5 24.3C19.2 24.3 21.8 22.5 21.8 19.3C21.7 14.1 15.1 15.0 15.1 13.2Z" fill="#FFFFFF"/>' +
            '</svg>';
        }
        // Generic crypto or card fallback
        if (this.providerKind(provider) === 'crypto') {
          return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
            '<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5h3.5a2 2 0 0 1 0 4h-3.5m0-4v7m0-3h4a2 2 0 0 1 0 4H9.5"/><line x1="11.5" y1="6.5" x2="11.5" y2="8.5"/><line x1="11.5" y1="15.5" x2="11.5" y2="17.5"/></svg>';
        }
        return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
          '<rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/><line x1="6" y1="15" x2="10" y2="15"/></svg>';
      },

      providerDesc(provider) {
        const kind = this.providerKind(provider);
        if (kind === 'card') return this.t('payProviderDescCreem');
        if (kind === 'crypto') return this.t('payProviderDescCrypto');
        return this.t('payProviderDescGeneric');
      },

      modalTitle() {
        if (!this.$store.auth.isAuthenticated) return this.t('titleSignIn');
        if (this.view === 'disclaimer') return this.t('titleDisclaimer');
        if (this.view === 'payment') return this.t('titlePayment');
        if (this.view === 'bind_username') return this.t('titleUsername');
        return this.t('titleManage');
      },

      modalSub() {
        if (!this.$store.auth.isAuthenticated) return this.t('subSignIn');
        if (this.view === 'disclaimer') return this.t('subDisclaimer');
        if (this.view === 'payment') return this.t('subPayment', { price: this.priceText() });
        if (this.view === 'bind_username') return this.t('subUsername');
        return this.t('subManage');
      },

      primaryLabel() {
        return getPrimaryIdentityLabel(this.$store.auth && this.$store.auth.user, this.t('loggedInNoHandle'));
      },

      ensureDefaultProvider() {
        const list = this.providersList();
        if (!list.length) {
          this.selectedProvider = '';
          return;
        }
        const exists = list.some((p) => p && p.id === this.selectedProvider);
        if (!exists) this.selectedProvider = list[0].id;
      },

      openModal(targetView, resumeOrderId) {
        closeTopMorePopover();
        if (this.$store && this.$store.authI18n) this.$store.authI18n.sync();
        this.errMsg = '';
        this.linkingEmail = false;
        this.showDeleteBox = false;
        this.deleteConfirm = '';
        this.view = targetView || 'main';
        if (this.$store.auth && this.$store.auth.refreshWallets) {
          this.$store.auth.refreshWallets();
        }
        if (this.$store.auth && this.$store.auth.refreshBilling) {
          this.$store.auth.refreshBilling().then(() => this.ensureDefaultProvider()).catch(() => {});
        }
        this.ensureDefaultProvider();
        this.syncDevBillingFields();
        this.open = true;

        const pendingId = resumeOrderId || (this.$store.auth.getPendingOrderId ? this.$store.auth.getPendingOrderId() : '');
        if (this.view === 'payment' && pendingId) {
          this.pendingOrderId = pendingId;
          this.beginOrderPolling(pendingId);
        }
      },

      closeModal() {
        if (this.busy) return;
        this._pollingActive = false;
        this.open = false;
        this.errMsg = '';
        this.view = 'main';
      },

      goMain() {
        this._pollingActive = false;
        this.errMsg = '';
        this.view = 'main';
      },

      async startRegisterFlow() {
        this.errMsg = '';
        this.busy = true;
        try {
          await this.$store.auth.refreshBilling().catch(() => {});
          await this.$store.auth.refreshMe().catch(() => {});
        } finally {
          this.busy = false;
        }
        if (this.$store.auth.canSetUsername) {
          this.view = 'bind_username';
          return;
        }
        this.ensureDefaultProvider();
        this.disclaimerAgreed = false;
        this.view = 'disclaimer';
      },

      proceedToPaymentSelection() {
        this.errMsg = '';
        if (!this.disclaimerAgreed) {
          this.errMsg = this.t('errAgreeTerms');
          return;
        }
        this.ensureDefaultProvider();
        this.view = 'payment';
      },

      startCountdown(sec) {
        if (this._timer) clearInterval(this._timer);
        this.countdown = sec || 60;
        this._timer = setInterval(() => {
          this.countdown -= 1;
          if (this.countdown <= 0) {
            clearInterval(this._timer);
            this._timer = null;
            this.countdown = 0;
          }
        }, 1000);
      },

      async beginOrderPolling(orderId) {
        if (!orderId || this._pollingActive) return;
        this._pollingActive = true;
        try {
          const res = await this.$store.auth.pollOrder(orderId, {
            intervalMs: 4500,
            timeoutMs: 180000,
            shouldStop: () => !this._pollingActive || !this.open || this.view !== 'payment'
          });
          if (!this._pollingActive) return;
          if (res && res.settled) {
            this.pendingOrderId = '';
            this.pendingCheckoutUrl = '';
            showToast(this.t('toastPayConfirmed'), 'success');
            this.view = this.$store.auth.hasUsername ? 'main' : 'bind_username';
          } else if (res && res.failed) {
            this.pendingOrderId = '';
            this.pendingCheckoutUrl = '';
            this.errMsg = this.t('toastPayFailed');
          }
        } catch (_) {
          // Timeout: user can still click manual sync button
        } finally {
          this._pollingActive = false;
        }
      },

      shortAddr(val) {
        return shortLabel(val);
      },

      avatarLetter() {
        const u = this.$store.auth && this.$store.auth.user;
        const raw = (u && u.username) || (u && u.identities && (u.identities.email || u.identities.evm || u.identities.solana)) || 'A';
        return (String(raw).trim().charAt(0) || 'A').toUpperCase();
      },

      orderStatusText(status) {
        const st = String(status || '').toLowerCase();
        if (st === 'paid' || st === 'finished' || st === 'completed' || st === 'succeeded') return this.t('orderStatusPaid');
        if (st === 'failed' || st === 'expired' || st === 'cancelled' || st === 'refunded') return this.t('orderStatusFailed');
        return this.t('orderStatusPending');
      },

      isOrderPending(status) {
        const st = String(status || '').toLowerCase();
        return !(st === 'paid' || st === 'finished' || st === 'completed' || st === 'succeeded' || st === 'failed' || st === 'expired' || st === 'cancelled' || st === 'refunded');
      },

      syncDevBillingFields() {
        if (!this.isDev) return;
        const b = this.$store && this.$store.auth && this.$store.auth.billing;
        const cfg = globalScope.AYN_AUTH_CONFIG || {};
        if (b && b.priceAmount !== undefined && b.priceAmount !== null) {
          this.devPriceAmount = String(b.priceAmount);
        } else if (!this.devPriceAmount) {
          this.devPriceAmount = String(cfg.devDefaultTestAmount !== undefined ? cfg.devDefaultTestAmount : 0.1);
        }
        this.devPaywallEnabled = b ? Boolean(b.usernamePaywallEnabled) : true;
        if (b && Array.isArray(b.providers) && b.providers.length) {
          this.devProviders = b.providers.map((p) => String(p.id || '')).filter(Boolean);
        }
        if (!this.devAdminSecret) this.devAdminSecret = loadDevAdminSecret();
      },

      toggleDevProvider(pid) {
        const idx = this.devProviders.indexOf(pid);
        if (idx >= 0) this.devProviders.splice(idx, 1);
        else this.devProviders.push(pid);
      },

      toggleDevBilling() {
        if (!this.isDev) return;
        this.showDevBilling = !this.showDevBilling;
        if (this.showDevBilling) this.syncDevBillingFields();
      },

      setQuickDevAmount(val) {
        this.devPriceAmount = String(val);
      },

      async handleApplyDevBilling() {
        if (!this.isDev) return;
        this.errMsg = '';
        const amt = Number(this.devPriceAmount);
        if (!Number.isFinite(amt) || amt <= 0) {
          this.errMsg = this.t('devBadAmount');
          return;
        }
        const secret = String(this.devAdminSecret || '').trim();
        saveDevAdminSecret(secret);
        this.busy = true;
        try {
          const patch = {
            usernamePaywallEnabled: Boolean(this.devPaywallEnabled),
            priceAmount: amt,
            priceCurrency: 'usd'
          };
          if (Array.isArray(this.devProviders) && this.devProviders.length > 0) {
            patch.enabledProviders = this.devProviders.slice();
          }
          await this.$store.auth.updateAdminBillingConfig(secret, patch);
          this.syncDevBillingFields();
          showToast(this.t('devApplyOk', { price: this.priceText() }), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errCreatePay');
        } finally {
          this.busy = false;
        }
      },

      async toggleOrdersBox() {
        this.showOrdersBox = !this.showOrdersBox;
        if (this.showOrdersBox) {
          await this.loadOrders();
        }
      },

      async loadOrders() {
        this.ordersLoading = true;
        try {
          this.orders = await this.$store.auth.getOrders();
        } catch (_) {
          this.orders = [];
        } finally {
          this.ordersLoading = false;
        }
      },

      async syncSingleOrder(orderId) {
        if (!orderId) return;
        this.busy = true;
        this.errMsg = '';
        try {
          await this.$store.auth.getOrder(orderId, true);
          await this.loadOrders();
          if (this.$store.auth.canSetUsername) {
            showToast(this.t('toastPayConfirmed'), 'success');
            this.view = 'bind_username';
          } else {
            showToast(this.t('toastPayPending'), 'info');
          }
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errCreatePay');
        } finally {
          this.busy = false;
        }
      },

      async handleSendCode() {
        this.errMsg = '';
        const target = this.email.trim();
        if (!target || target.indexOf('@') < 1) {
          this.errMsg = this.t('errInvalidEmail');
          return;
        }
        this.busy = true;
        try {
          await this.$store.auth.sendCode('email', target);
          this.startCountdown(60);
          showToast(this.t('toastCodeSent', { email: target }), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errSendCode');
        } finally {
          this.busy = false;
        }
      },

      async handleEmailLogin() {
        this.errMsg = '';
        const email = this.email.trim();
        const code = this.code.trim();
        if (!email || !code) {
          this.errMsg = this.t('errNeedEmailCode');
          return;
        }
        this.busy = true;
        try {
          await this.$store.auth.login('email', { email, code });
          this.code = '';
          this.view = 'main';
          this.ensureDefaultProvider();
          showToast(this.t('toastLoginOk'), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errEmailLogin');
        } finally {
          this.busy = false;
        }
      },

      async handleWalletLogin(chain) {
        this.errMsg = '';
        this.busy = true;
        try {
          await this.$store.auth.login(chain);
          this.view = 'main';
          this.ensureDefaultProvider();
          showToast(this.t('toastWalletOk'), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errWalletLogin');
        } finally {
          this.busy = false;
        }
      },

      async handleCheckout() {
        this.errMsg = '';
        this.ensureDefaultProvider();
        if (!this.selectedProvider) {
          this.errMsg = this.t('errNoProvider');
          return;
        }
        this.busy = true;
        try {
          const res = await this.$store.auth.checkout(this.selectedProvider, {
            sku: 'username_unlock'
          });
          this.pendingOrderId = res.orderId;
          this.pendingCheckoutUrl = res.checkoutUrl;
          if (res.checkoutUrl) {
            try { window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer'); } catch (_) {}
          }
          showToast(this.t('toastPayOpened'), 'info');
          if (res.orderId) {
            this.beginOrderPolling(res.orderId);
          }
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errCreatePay');
        } finally {
          this.busy = false;
        }
      },

      reopenCheckout() {
        if (this.pendingCheckoutUrl) {
          try { window.open(this.pendingCheckoutUrl, '_blank', 'noopener,noreferrer'); } catch (_) {}
        }
      },

      resetPaymentMethod() {
        this._pollingActive = false;
        this.pendingCheckoutUrl = '';
        this.pendingOrderId = '';
        if (this.$store.auth.clearPendingOrderId) this.$store.auth.clearPendingOrderId();
        this.errMsg = '';
      },

      async handleSyncOrderStatus() {
        this.errMsg = '';
        this.busy = true;
        try {
          if (this.pendingOrderId) {
            await this.$store.auth.getOrder(this.pendingOrderId, true);
          } else {
            await this.$store.auth.refreshMe();
          }
          if (this.$store.auth.canSetUsername || this.$store.auth.hasUsername) {
            this._pollingActive = false;
            this.pendingOrderId = '';
            this.pendingCheckoutUrl = '';
            showToast(this.t('toastPayConfirmed'), 'success');
            this.view = this.$store.auth.hasUsername ? 'main' : 'bind_username';
          } else {
            showToast(this.t('toastPayPending'), 'info');
          }
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errCreatePay');
        } finally {
          this.busy = false;
        }
      },

      async handleBindUsername() {
        this.errMsg = '';
        const name = this.usernameInput.trim();
        if (!name) {
          this.errMsg = this.t('errNeedUsername');
          return;
        }
        this.busy = true;
        try {
          const next = await this.$store.auth.bindUsername(name);
          this.usernameInput = '';
          this.view = 'main';
          showToast(this.t('toastUsernameOk', { name: (next.user && next.user.username) || name }), 'success');
        } catch (err) {
          if (err && (err.status === 403 || err.status === 402 || err.code === 'PAYMENT_REQUIRED')) {
            this.disclaimerAgreed = false;
            this.view = 'disclaimer';
          }
          this.errMsg = (err && err.message) ? err.message : this.t('errBindUsername');
        } finally {
          this.busy = false;
        }
      },

      async handleLinkWallet(chain) {
        this.errMsg = '';
        this.busy = true;
        try {
          await this.$store.auth.link(chain);
          showToast(this.t('toastLinkOk'), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errLink');
        } finally {
          this.busy = false;
        }
      },

      async handleLinkEmail() {
        this.errMsg = '';
        const email = this.email.trim();
        const code = this.code.trim();
        if (!email || !code) {
          this.errMsg = this.t('errNeedEmailCode');
          return;
        }
        this.busy = true;
        try {
          await this.$store.auth.link('email', { email, code });
          this.linkingEmail = false;
          this.code = '';
          showToast(this.t('toastEmailLinkOk'), 'success');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errLink');
        } finally {
          this.busy = false;
        }
      },

      async handleUnlink(provider) {
        this.errMsg = '';
        this.busy = true;
        try {
          await this.$store.auth.unlink(provider);
          showToast(this.t('toastUnlinkOk', { provider: String(provider || '').toUpperCase() }), 'info');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errUnlink');
        } finally {
          this.busy = false;
        }
      },

      handleLogout() {
        this._pollingActive = false;
        this.pendingCheckoutUrl = '';
        this.pendingOrderId = '';
        this.orders = [];
        this.showOrdersBox = false;
        this.$store.auth.logout();
        this.view = 'main';
        this.open = false;
        showToast(this.t('toastLogoutOk'), 'info');
      },

      async handleDeleteAccount() {
        this.errMsg = '';
        const confirm = this.deleteConfirm.trim();
        if (!confirm) {
          this.errMsg = this.t('errDeleteConfirm');
          return;
        }
        this.busy = true;
        try {
          this._pollingActive = false;
          await this.$store.auth.deleteAccount(confirm);
          this.deleteConfirm = '';
          this.showDeleteBox = false;
          this.orders = [];
          this.showOrdersBox = false;
          this.view = 'main';
          this.open = false;
          showToast(this.t('toastDeleteOk'), 'info');
        } catch (err) {
          this.errMsg = (err && err.message) ? err.message : this.t('errDeleteFail');
        } finally {
          this.busy = false;
        }
      }
    };
  };

  // Non-blocking silent init + checkout return detection (?auth_pay=success / pending orderId)
  document.addEventListener('alpine:initialized', function () {
    const cfg = getAuthCfg();
    if (!cfg.enabled || !globalScope.AuthSDK) return;
    if (globalScope.Alpine && globalScope.Alpine.store('authI18n')) {
      globalScope.Alpine.store('authI18n').sync();
    }
    let payReturn = '';
    const pendingId = globalScope.AuthSDK.getPendingOrderId ? globalScope.AuthSDK.getPendingOrderId() : '';
    try {
      const url = new URL(globalScope.location.href);
      payReturn = url.searchParams.get('auth_pay') || '';
      const hasCreemReturn = url.searchParams.has('checkout_id');
      if (!payReturn && hasCreemReturn && pendingId) {
        payReturn = 'success';
      }
      const cleanupKeys = [
        'auth_pay', 'orderId', 'order_id', 'NP_id',
        'checkout_id', 'customer_id', 'product_id', 'request_id', 'signature'
      ];
      let touched = false;
      cleanupKeys.forEach(function (k) {
        if (url.searchParams.has(k)) {
          url.searchParams.delete(k);
          touched = true;
        }
      });
      if (touched) {
        globalScope.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch (_) {}

    globalScope.AuthSDK.init({ apiBase: cfg.apiBase })
      .then(async function () {
        if (!globalScope.Alpine || !globalScope.Alpine.store('auth')) return;
        const st = globalScope.Alpine.store('auth');
        if (payReturn === 'success' && st.isAuthenticated && !st.hasUsername) {
          if (pendingId) {
            await st.getOrder(pendingId, true).catch(function () {});
          }
          const targetView = st.canSetUsername ? 'bind_username' : 'payment';
          globalScope.dispatchEvent(new CustomEvent('ayn-auth-open', {
            detail: { view: targetView, orderId: pendingId }
          }));
        }
      })
      .catch(function () {});
  });
})(window);
