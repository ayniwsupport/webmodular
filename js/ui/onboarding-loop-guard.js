/* ============================================================================
 * Ayuni 3-Step Onboarding with Mandatory Lock Screen Password & State Sync
 * - 第 1 步（0）：外观皮肤与语言
 * - 第 2 步（1）：AI 模型与 API Key（可暂跳过）
 * - 第 3 步（2）：强制设置本机锁屏密码（必填，不可跳过，未设置严禁通过引导）
 * - 兼容旧版 bootstrap.js（未设密码时自动落到第 3 步；设完密码后刷新进入正常锁屏，不再死循环）
 * - 同步修复冷启动时主舞台中央 #stateLabel 停留在 "Initializing..." 的问题
 * ============================================================================ */
(function initAyuniMandatoryLockOnboarding(globalScope) {
  'use strict';

  const TOTAL_STEPS = 3;
  const LOCK_STEP = 2;

  function isZhLang() {
    try {
      const lang = String(
        (typeof getLangCode === 'function' ? getLangCode() : '') ||
        (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) ||
        document.documentElement.lang ||
        'zh-CN'
      ).toLowerCase();
      return lang.indexOf('zh') === 0;
    } catch (_) {
      return true;
    }
  }

  function trSafe(key, vars, zhFallback, enFallback) {
    try {
      if (typeof t === 'function') {
        const res = t(key, vars);
        if (res && res !== key) return res;
      }
    } catch (_) {}
    let txt = isZhLang() ? zhFallback : enFallback;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        txt = txt.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return txt;
  }

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hasLockPassword() {
    return typeof LockScreen !== 'undefined' &&
      LockScreen &&
      typeof LockScreen.hasPasswordConfigured === 'function' &&
      LockScreen.hasPasswordConfigured();
  }

  function getMinPwdLen() {
    return (typeof LockScreen !== 'undefined' && LockScreen && Number(LockScreen.MIN_LEN)) || 4;
  }

  function refreshMainStageState() {
    if (typeof UI === 'undefined' || !UI) return;
    try { if (typeof UI.renderStateUI === 'function') UI.renderStateUI(); } catch (_) {}
    try { if (typeof UI.renderStatusPills === 'function') UI.renderStatusPills(); } catch (_) {}
  }

  function ensureMainOrbRunning() {
    if (typeof orb !== 'undefined' && orb) {
      try {
        if (typeof orb.resize === 'function') orb.resize();
        if (typeof orb.start === 'function') orb.start();
      } catch (_) {}
    }
  }

  function saveModelStepInputs() {
    if (typeof AppState === 'undefined' || typeof Store === 'undefined') return;
    const pId = AppState.onboardingProviderId || 'gemini';
    const keyEl = document.getElementById('obKeyInput');
    const modelEl = document.getElementById('obModelInput');
    const urlEl = document.getElementById('obBaseUrlInput');
    if (!keyEl) return;

    const meta = (typeof PROVIDERS_META !== 'undefined' && PROVIDERS_META[pId]) || {};
    const k = keyEl.value.trim();
    const m = (modelEl && modelEl.value.trim()) || meta.defaultModel || '';
    const u = urlEl ? urlEl.value.trim() : '';

    AppState.settings = Store.saveSettings({ activeProvider: pId });
    AppState.providers = Store.saveProviderConfig(pId, { apiKey: k, model: m, baseUrl: u });
    if (typeof Conversation !== 'undefined' && typeof Conversation.enforceApiKeyGate === 'function') {
      Conversation.enforceApiKeyGate();
    }
    if (typeof UI !== 'undefined' && UI) {
      if (typeof UI.renderStatusPills === 'function') UI.renderStatusPills();
      if (typeof UI.renderModelTab === 'function') UI.renderModelTab();
    }
  }

  function renderMandatoryLockStep() {
    const body = document.getElementById('onboardBody');
    const pageEl = document.getElementById('obPageIndicator');
    const prevBtn = document.getElementById('obPrevBtn');
    const skipBtn = document.getElementById('obSkipBtn');
    const nextBtn = document.getElementById('obNextBtn');
    if (!body) return;

    const minLen = getMinPwdLen();
    const alreadyOnboarded = !!(typeof AppState !== 'undefined' && AppState.settings && AppState.settings.onboarded);

    if (pageEl) pageEl.textContent = TOTAL_STEPS + ' / ' + TOTAL_STEPS;
    if (prevBtn) {
      prevBtn.textContent = trSafe('obPrevBtn', null, '上一步', 'Back');
      prevBtn.classList.toggle('hidden', alreadyOnboarded);
    }
    if (skipBtn) {
      // 强制密码步绝对不允许跳过
      skipBtn.classList.add('hidden');
    }
    if (nextBtn) {
      nextBtn.textContent = trSafe('obFinishBtn', null, '完成并开始', 'Finish & Start');
    }

    const title = trSafe('obStep5Title', null, '设置本机锁屏密码（必填）', 'Set Local Lock Password (Required)');
    const desc = trSafe(
      'obStep5Desc',
      null,
      '为保护你的本地隐私数据与 API Key，必须设置一个锁屏密码才能完成引导。密码仅以加盐 SHA-256 哈希保存在当前浏览器本地。',
      'To protect your local workspace data and API keys, a lock password is required to complete setup. It is stored locally as a salted SHA-256 hash only.'
    );
    const pwdLabel = trSafe('obStep5PwdLabel', { n: minLen }, '锁屏密码（至少 ' + minLen + ' 位）', 'Lock Password (min ' + minLen + ' characters)');
    const pwdPlaceholder = trSafe('obStep5PwdPlaceholder', null, '输入新密码…', 'Enter password…');
    const confirmLabel = trSafe('obStep5ConfirmLabel', null, '确认锁屏密码', 'Confirm Lock Password');
    const confirmPlaceholder = trSafe('obStep5ConfirmPlaceholder', null, '再次输入密码以确认…', 'Re-enter password…');
    const notice = trSafe(
      'obStep5LockNotice',
      null,
      '提示：Ayuni 不设云端账号，无法远程找回密码，请妥善记住该密码。',
      'Note: Ayuni has no cloud account and cannot recover forgotten passwords. Please remember it carefully.'
    );

    const draftPwd = (typeof LockScreen !== 'undefined' && LockScreen.draftPwd) ? String(LockScreen.draftPwd) : '';
    const draftConfirm = (typeof LockScreen !== 'undefined' && LockScreen.draftConfirm) ? String(LockScreen.draftConfirm) : '';

    body.innerHTML =
      '<div>' +
        '<h2 class="onboard-title">' + escHtml(title) + '</h2>' +
        '<p class="onboard-desc">' + escHtml(desc) + '</p>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        '<div>' +
          '<label for="obLockPwdInput" style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + escHtml(pwdLabel) + '</label>' +
          '<input id="obLockPwdInput" type="text" class="field-input masked-pwd-input" value="' + escHtml(draftPwd) + '" placeholder="' + escHtml(pwdPlaceholder) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
        '</div>' +
        '<div>' +
          '<label for="obLockPwdConfirmInput" style="font-size:12px;color:var(--text-secondary);display:block;margin-bottom:5px;">' + escHtml(confirmLabel) + '</label>' +
          '<input id="obLockPwdConfirmInput" type="text" class="field-input masked-pwd-input" value="' + escHtml(draftConfirm) + '" placeholder="' + escHtml(confirmPlaceholder) + '" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-lpignore="true" data-1p-ignore="true" />' +
        '</div>' +
        '<div id="obLockPwdErr" style="font-size:12px;color:var(--text-rose);min-height:18px;"></div>' +
      '</div>' +
      '<div class="lock-notice">' + escHtml(notice) + '</div>';

    const pEl = document.getElementById('obLockPwdInput');
    const cEl = document.getElementById('obLockPwdConfirmInput');
    const errEl = document.getElementById('obLockPwdErr');

    if (pEl) {
      pEl.addEventListener('input', function () {
        if (typeof LockScreen !== 'undefined') LockScreen.draftPwd = pEl.value;
        if (errEl) errEl.textContent = '';
      });
      pEl.addEventListener('keydown', function (e) {
        if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          if (cEl) cEl.focus();
        }
      });
      setTimeout(function () { try { pEl.focus(); } catch (_) {} }, 30);
    }
    if (cEl) {
      cEl.addEventListener('input', function () {
        if (typeof LockScreen !== 'undefined') LockScreen.draftConfirm = cEl.value;
        if (errEl) errEl.textContent = '';
      });
      cEl.addEventListener('keydown', function (e) {
        if ((window.AynImeGuard ? window.AynImeGuard.isComposingEvent(e) : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process'))) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          const nb = document.getElementById('obNextBtn');
          if (nb) nb.click();
        }
      });
    }
  }

  async function submitMandatoryLockStep() {
    const pEl = document.getElementById('obLockPwdInput');
    const cEl = document.getElementById('obLockPwdConfirmInput');
    const errEl = document.getElementById('obLockPwdErr');
    const minLen = getMinPwdLen();

    const pwd = pEl ? pEl.value : ((typeof LockScreen !== 'undefined' && LockScreen.draftPwd) || '');
    const conf = cEl ? cEl.value : ((typeof LockScreen !== 'undefined' && LockScreen.draftConfirm) || '');

    if (!pwd || pwd.length < minLen) {
      if (errEl) {
        errEl.textContent = trSafe(
          'obStep5ErrRequired',
          { n: minLen },
          '请先设置至少 ' + minLen + ' 位锁屏密码，未设置无法进入。',
          'Please set a lock password of at least ' + minLen + ' characters to continue.'
        );
      }
      if (pEl) pEl.focus();
      return false;
    }

    if (pwd !== conf) {
      if (errEl) {
        errEl.textContent = trSafe(
          'obStep5ErrMismatch',
          null,
          '两次输入的密码不一致，请重新确认。',
          'Passwords do not match. Please re-enter.'
        );
      }
      if (cEl) cEl.focus();
      return false;
    }

    if (typeof LockScreen === 'undefined' || typeof LockScreen.setMandatoryPassword !== 'function') {
      if (errEl) errEl.textContent = trSafe('obStep5ErrFailed', null, '锁屏模块未就绪，请刷新重试。', 'Lock module unavailable. Please reload.');
      return false;
    }

    const saved = await LockScreen.setMandatoryPassword(pwd);
    if (!saved || !saved.ok) {
      if (errEl) errEl.textContent = (saved && saved.error) || trSafe('obStep5ErrFailed', null, '密码保存失败，请重试。', 'Failed to save password.');
      return false;
    }

    return true;
  }

  if (typeof UI !== 'undefined' && UI && !UI.__ayuniMandatoryLockPatched) {
    const origOpenOnboarding = UI.openOnboarding;
    const origRenderOnboardingStep = UI.renderOnboardingStep;
    const origFinishOnboarding = UI.finishOnboarding;

    UI.openOnboarding = function (resetProgress) {
      const isAlreadyOnboarded = !!(typeof AppState !== 'undefined' && AppState.settings && AppState.settings.onboarded);
      // 已完成引导且已设置密码：不重复弹窗，直接保持主舞台就绪
      if (!resetProgress && isAlreadyOnboarded && hasLockPassword()) {
        const obEl = document.getElementById('onboardingModal');
        if (obEl) obEl.classList.add('hidden');
        refreshMainStageState();
        ensureMainOrbRunning();
        return;
      }
      // 已完成前两步但尚未设置密码：直接定位到第 3 步（强制设密码）
      if (!resetProgress && isAlreadyOnboarded && !hasLockPassword()) {
        AppState.onboardingStep = LOCK_STEP;
      }
      return origOpenOnboarding.apply(this, arguments);
    };

    UI.renderOnboardingStep = function () {
      const rawStep = Number(AppState && AppState.onboardingStep) || 0;
      const step = Math.max(0, Math.min(LOCK_STEP, rawStep));
      AppState.onboardingStep = step;

      if (step === LOCK_STEP) {
        renderMandatoryLockStep();
        return;
      }

      const res = origRenderOnboardingStep.apply(this, arguments);
      const pageEl = document.getElementById('obPageIndicator');
      const skipBtn = document.getElementById('obSkipBtn');
      const nextBtn = document.getElementById('obNextBtn');

      if (pageEl) pageEl.textContent = (step + 1) + ' / ' + TOTAL_STEPS;
      if (skipBtn) skipBtn.classList.toggle('hidden', step !== 1);
      if (nextBtn) nextBtn.textContent = trSafe('obNextBtn', null, '下一步', 'Next');
      return res;
    };

    UI.finishOnboarding = function () {
      // 硬性门禁：只要本机尚未设置锁屏密码，严禁通过引导！
      if (!hasLockPassword()) {
        AppState.onboardingStep = LOCK_STEP;
        const obEl = document.getElementById('onboardingModal');
        if (obEl) obEl.classList.remove('hidden');
        UI.renderOnboardingStep();
        return;
      }
      const res = origFinishOnboarding.apply(this, arguments);
      refreshMainStageState();
      ensureMainOrbRunning();
      return res;
    };

    UI.__ayuniMandatoryLockPatched = true;
  }

  function bindCaptureNavButtons() {
    const prevBtn = document.getElementById('obPrevBtn');
    const skipBtn = document.getElementById('obSkipBtn');
    const nextBtn = document.getElementById('obNextBtn');

    if (prevBtn && !prevBtn.__ayuniLockNavBound) {
      prevBtn.__ayuniLockNavBound = true;
      prevBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const step = Math.max(0, Math.min(LOCK_STEP, Number(AppState && AppState.onboardingStep) || 0));
        if (step === 1) {
          saveModelStepInputs();
          AppState.onboardingStep = 0;
          UI.renderOnboardingStep();
        } else if (step === LOCK_STEP) {
          const alreadyOnboarded = !!(typeof AppState !== 'undefined' && AppState.settings && AppState.settings.onboarded);
          if (!alreadyOnboarded) {
            AppState.onboardingStep = 1;
            UI.renderOnboardingStep();
          }
        }
      }, true);
    }

    if (skipBtn && !skipBtn.__ayuniLockNavBound) {
      skipBtn.__ayuniLockNavBound = true;
      skipBtn.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const step = Math.max(0, Math.min(LOCK_STEP, Number(AppState && AppState.onboardingStep) || 0));
        // 仅第 2 步（API Key）允许跳过，跳过后进入第 3 步强制设密码，绝不直接结束引导
        if (step === 1) {
          AppState.onboardingStep = LOCK_STEP;
          UI.renderOnboardingStep();
        }
      }, true);
    }

    if (nextBtn && !nextBtn.__ayuniLockNavBound) {
      nextBtn.__ayuniLockNavBound = true;
      nextBtn.addEventListener('click', async function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const step = Math.max(0, Math.min(LOCK_STEP, Number(AppState && AppState.onboardingStep) || 0));
        if (step === 0) {
          AppState.onboardingStep = 1;
          UI.renderOnboardingStep();
          return;
        }
        if (step === 1) {
          saveModelStepInputs();
          AppState.onboardingStep = LOCK_STEP;
          UI.renderOnboardingStep();
          return;
        }
        if (step === LOCK_STEP) {
          nextBtn.disabled = true;
          try {
            const ok = await submitMandatoryLockStep();
            if (ok) {
              UI.finishOnboarding();
            }
          } finally {
            nextBtn.disabled = false;
          }
        }
      }, true);
    }
  }

  function checkStaleInitializingLabel() {
    const labelEl = document.getElementById('stateLabel');
    if (!labelEl) return;
    const txt = String(labelEl.textContent || '').trim();
    if (txt === 'Initializing...' || txt === '初始化中…' || txt === '初始化中...') {
      refreshMainStageState();
    }
  }

  function onDomReady() {
    bindCaptureNavButtons();
    setTimeout(checkStaleInitializingLabel, 120);
    setTimeout(checkStaleInitializingLabel, 600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }
})(window);
