'use strict';

/* ============================================================================
 * Ayuni Preset Interactive Blocks Engine (js/ui/ayuni-blocks.js)
 * - Zero build, zero eval / new Function, XSS-safe DOM rendering
 * - 13 active preset blocks + 1 sandbox block gated OFF by default
 * - Local persistence (localStorage['ayn_blocks_state_v1'])
 * - Wide-view modal, iOS 3-dot typing placeholder, Markdown & Voice fallbacks
 * ============================================================================ */
(function initAyuniBlocks(globalScope) {
  const STORAGE_KEY = 'ayn_blocks_state_v1';
  const MAX_PERSISTED_ENTRIES = 120;

  /* -------------------- I18N (5 languages aligned with Ayuni) -------------------- */
  function getLangBucket() {
    try {
      if (typeof UI !== 'undefined' && typeof UI.getLangBucket5 === 'function') {
        return UI.getLangBucket5();
      }
      const raw = String(
        (typeof getLangCode === 'function' ? getLangCode() : '') ||
        (typeof AppState !== 'undefined' && AppState.settings && AppState.settings.language) ||
        (typeof document !== 'undefined' && document.documentElement.lang) ||
        'zh-CN'
      ).toLowerCase();
      if (raw.indexOf('zh-tw') === 0 || raw.indexOf('zh-hk') === 0 || raw.indexOf('zh-hant') === 0) return 'zh-TW';
      if (raw.indexOf('zh') === 0) return 'zh-CN';
      if (raw.indexOf('ja') === 0) return 'ja';
      if (raw.indexOf('ko') === 0) return 'ko';
      return 'en';
    } catch (_) {
      return 'zh-CN';
    }
  }

  const I18N = {
    'zh-CN': {
      submit: '提交', submitted: '已提交', cancel: '取消', confirm: '确认执行',
      confirmed: '已确认', cancelled: '已取消', customPh: '其他想法（可选）',
      searchPh: '筛选表格…', wideTip: '宽屏查看', copyTip: '复制内容',
      toSchedTip: '转入日程', toMemTip: '存入记忆', followup: '按当前参数继续聊',
      close: '关闭', doneCount: '已完成', acceptDiff: '采纳替换', copyNew: '复制修改稿',
      dismiss: '忽略', accepted: '已采纳', tapFlip: '点击翻转查看答案',
      front: '正面', back: '背面', reviewAgain: '再复习', mastered: '已掌握',
      prev: '上一张', next: '下一张', nextQ: '下一题', finishQuiz: '查看结果',
      restart: '重新测试', scoreLbl: '得分', rightAns: '回答正确', wrongAns: '回答有误',
      sandboxOffTitle: '自定义沙箱视图已暂缓启用',
      sandboxOffDesc: '当前版本已暂时关闭沙箱执行权限，仅保留安全预览。',
      viewRaw: '查看原始内容', pendingLbl: '正在整理交互视图…',
      noRows: '没有匹配的记录', skipped: '已跳过'
    },
    'zh-TW': {
      submit: '提交', submitted: '已提交', cancel: '取消', confirm: '確認執行',
      confirmed: '已確認', cancelled: '已取消', customPh: '其他想法（選填）',
      searchPh: '篩選表格…', wideTip: '寬螢幕檢視', copyTip: '複製內容',
      toSchedTip: '轉入日程', toMemTip: '存入記憶', followup: '按目前參數繼續聊',
      close: '關閉', doneCount: '已完成', acceptDiff: '採納替換', copyNew: '複製修改稿',
      dismiss: '忽略', accepted: '已採納', tapFlip: '點擊翻轉查看答案',
      front: '正面', back: '背面', reviewAgain: '再複習', mastered: '已掌握',
      prev: '上一張', next: '下一張', nextQ: '下一題', finishQuiz: '檢視結果',
      restart: '重新測驗', scoreLbl: '得分', rightAns: '回答正確', wrongAns: '回答有誤',
      sandboxOffTitle: '自訂沙箱檢視已暫緩啟用',
      sandboxOffDesc: '目前版本已暫時關閉沙箱執行權限，僅保留安全預覽。',
      viewRaw: '檢視原始內容', pendingLbl: '正在整理互動檢視…',
      noRows: '沒有符合的記錄', skipped: '已跳過'
    },
    'en': {
      submit: 'Submit', submitted: 'Submitted', cancel: 'Cancel', confirm: 'Confirm',
      confirmed: 'Confirmed', cancelled: 'Cancelled', customPh: 'Other thoughts (optional)',
      searchPh: 'Filter rows…', wideTip: 'Expand view', copyTip: 'Copy',
      toSchedTip: 'Add to schedule', toMemTip: 'Save to memory', followup: 'Continue with these values',
      close: 'Close', doneCount: 'Done', acceptDiff: 'Apply change', copyNew: 'Copy revised',
      dismiss: 'Dismiss', accepted: 'Applied', tapFlip: 'Tap to flip',
      front: 'Front', back: 'Back', reviewAgain: 'Review again', mastered: 'Mastered',
      prev: 'Prev', next: 'Next', nextQ: 'Next question', finishQuiz: 'See score',
      restart: 'Retry', scoreLbl: 'Score', rightAns: 'Correct', wrongAns: 'Incorrect',
      sandboxOffTitle: 'Sandbox view is currently disabled',
      sandboxOffDesc: 'Execution inside sandboxed frames is temporarily hidden in this release.',
      viewRaw: 'View source', pendingLbl: 'Preparing view…',
      noRows: 'No matching rows', skipped: 'Skipped'
    },
    'ja': {
      submit: '送信', submitted: '送信済み', cancel: 'キャンセル', confirm: '実行する',
      confirmed: '確認済み', cancelled: 'キャンセル済み', customPh: 'その他（任意）',
      searchPh: '絞り込み…', wideTip: '拡大表示', copyTip: 'コピー',
      toSchedTip: '予定に追加', toMemTip: 'メモリに保存', followup: 'この条件で相談を続ける',
      close: '閉じる', doneCount: '完了', acceptDiff: '置換を適用', copyNew: '修正版をコピー',
      dismiss: '無視', accepted: '適用済み', tapFlip: 'タップして答えを表示',
      front: '表面', back: '裏面', reviewAgain: 'もう一度', mastered: '習得済み',
      prev: '前へ', next: '次へ', nextQ: '次の問題', finishQuiz: '結果を見る',
      restart: 'やり直す', scoreLbl: 'スコア', rightAns: '正解', wrongAns: '不正解',
      sandboxOffTitle: 'サンドボックス表示は一時無効です',
      sandboxOffDesc: 'このバージョンではサンドボックス実行を一時的に非表示にしています。',
      viewRaw: 'ソースを表示', pendingLbl: 'ビューを準備中…',
      noRows: '一致する項目がありません', skipped: 'スキップ済み'
    },
    'ko': {
      submit: '제출', submitted: '제출됨', cancel: '취소', confirm: '실행 확인',
      confirmed: '확인됨', cancelled: '취소됨', customPh: '기타 의견 (선택)',
      searchPh: '행 필터링…', wideTip: '넓게 보기', copyTip: '복사',
      toSchedTip: '일정에 추가', toMemTip: '메모리에 저장', followup: '이 값으로 계속 대화',
      close: '닫기', doneCount: '완료', acceptDiff: '변경 적용', copyNew: '수정본 복사',
      dismiss: '무시', accepted: '적용됨', tapFlip: '탭하여 정답 보기',
      front: '앞면', back: '뒷면', reviewAgain: '다시 복습', mastered: '암기 완료',
      prev: '이전', next: '다음', nextQ: '다음 문제', finishQuiz: '결과 보기',
      restart: '다시 풀기', scoreLbl: '점수', rightAns: '정답', wrongAns: '오답',
      sandboxOffTitle: '샌드박스 뷰가 일시 비활성화되었습니다',
      sandboxOffDesc: '현재 버전에서는 샌드박스 실행이 일시적으로 숨겨져 있습니다.',
      viewRaw: '원본 보기', pendingLbl: '뷰 준비 중…',
      noRows: '일치하는 항목 없음', skipped: '건너뜀'
    }
  };

  function tr(key) {
    const b = getLangBucket();
    const d = I18N[b] || I18N['zh-CN'];
    return d[key] || I18N['en'][key] || key;
  }

  /* -------------------- Safety & Helpers -------------------- */
  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(u) {
    const s = String(u || '').trim();
    return /^https?:\/\//i.test(s) ? s : '';
  }

  function isPlainObj(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x);
  }

  function hashId(spec) {
    const raw = JSON.stringify({ t: spec && spec.type, title: spec && spec.title, len: JSON.stringify(spec || {}).length });
    let h = 5381;
    for (let i = 0; i < raw.length; i++) h = ((h << 5) + h) ^ raw.charCodeAt(i);
    return 'blk_' + (h >>> 0).toString(36);
  }

  function formatValue(val, fmt, unit) {
    if (typeof val === 'number') {
      if (!isFinite(val)) return '—';
      if (fmt === 'currency') {
        return (unit || '¥') + ' ' + Math.round(val).toLocaleString('en-US');
      }
      if (fmt === 'currency2') {
        return (unit || '¥') + ' ' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      }
      if (fmt === 'percent') {
        return (val * (Math.abs(val) <= 2 ? 100 : 1)).toFixed(1) + '%';
      }
      if (fmt === 'pct_raw') {
        return val.toFixed(1) + '%';
      }
      if (fmt === 'int') {
        return Math.round(val).toLocaleString('en-US') + (unit ? ' ' + unit : '');
      }
      const rounded = Math.abs(val) >= 100 ? Math.round(val).toLocaleString('en-US') : Number(val.toFixed(2)).toString();
      return rounded + (unit ? ' ' + unit : '');
    }
    return String(val === undefined || val === null ? '—' : val) + (unit && val !== '' ? ' ' + unit : '');
  }

  function el(tag, cls, htmlOrText, isHtml) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (htmlOrText !== undefined && htmlOrText !== null) {
      if (isHtml) node.innerHTML = htmlOrText;
      else node.textContent = String(htmlOrText);
    }
    return node;
  }

  const ICONS = {
    expand: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/><path d="M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/></svg>',
    copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    calendar: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    memory: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  /* -------------------- Local Persistence (LRU capped) -------------------- */
  let stateCache = null;

  function loadStateMap() {
    if (stateCache) return stateCache;
    try {
      const raw = globalScope.localStorage && globalScope.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      stateCache = isPlainObj(parsed) ? parsed : {};
    } catch (_) {
      stateCache = {};
    }
    return stateCache;
  }

  function saveStateMap() {
    if (!stateCache) return;
    try {
      const keys = Object.keys(stateCache);
      if (keys.length > MAX_PERSISTED_ENTRIES) {
        keys.sort(function (a, b) {
          return (stateCache[a]._ts || 0) - (stateCache[b]._ts || 0);
        });
        keys.slice(0, keys.length - MAX_PERSISTED_ENTRIES).forEach(function (k) {
          delete stateCache[k];
        });
      }
      if (globalScope.localStorage) {
        globalScope.localStorage.setItem(STORAGE_KEY, JSON.stringify(stateCache));
      }
    } catch (_) {}
  }

  function getBlockState(blockId, fallback) {
    const map = loadStateMap();
    if (!isPlainObj(map[blockId])) {
      map[blockId] = Object.assign({ _ts: Date.now() }, fallback || {});
    }
    return map[blockId];
  }

  function patchBlockState(blockId, patch) {
    const map = loadStateMap();
    const cur = isPlainObj(map[blockId]) ? map[blockId] : {};
    map[blockId] = Object.assign({}, cur, patch || {}, { _ts: Date.now() });
    saveStateMap();
    return map[blockId];
  }

  /* -------------------- Zero-Eval Safe Formula Evaluator -------------------- */
  const SAFE_FUNCS = {
    abs: Math.abs,
    floor: Math.floor,
    ceil: Math.ceil,
    sqrt: Math.sqrt,
    pow: Math.pow,
    log: Math.log,
    log10: function (x) { return Math.log(x) / Math.LN10; },
    exp: Math.exp,
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    round: function (x, d) {
      const p = Math.pow(10, Number(d) || 0);
      return Math.round(Number(x) * p) / p;
    },
    min: function () { return Math.min.apply(null, Array.prototype.slice.call(arguments)); },
    max: function () { return Math.max.apply(null, Array.prototype.slice.call(arguments)); },
    clamp: function (x, lo, hi) { return Math.min(Number(hi), Math.max(Number(lo), Number(x))); },
    sum: function () {
      let s = 0;
      for (let i = 0; i < arguments.length; i++) {
        const a = arguments[i];
        if (Array.isArray(a)) {
          for (let j = 0; j < a.length; j++) s += Number(a[j]) || 0;
        } else s += Number(a) || 0;
      }
      return s;
    },
    avg: function () {
      const vals = [];
      for (let i = 0; i < arguments.length; i++) {
        const a = arguments[i];
        if (Array.isArray(a)) a.forEach(function (x) { vals.push(Number(x) || 0); });
        else vals.push(Number(a) || 0);
      }
      return vals.length ? vals.reduce(function (p, c) { return p + c; }, 0) / vals.length : 0;
    },
    if: function (cond, a, b) { return cond ? a : b; },
    fv: function (rate, nper, pmt, pv) {
      const r = Number(rate) || 0;
      const n = Number(nper) || 0;
      const p = Number(pmt) || 0;
      const v0 = Number(pv) || 0;
      if (Math.abs(r) < 1e-12) return v0 + p * n;
      const g = Math.pow(1 + r, n);
      return v0 * g + p * ((g - 1) / r);
    },
    pv: function (rate, nper, pmt, fv) {
      const r = Number(rate) || 0;
      const n = Number(nper) || 0;
      const p = Number(pmt) || 0;
      const v1 = Number(fv) || 0;
      if (Math.abs(r) < 1e-12) return v1 + p * n;
      const g = Math.pow(1 + r, n);
      return (p * (g - 1) / r + v1) / g;
    },
    pmt: function (rate, nper, pv, fv) {
      const r = Number(rate) || 0;
      const n = Number(nper) || 0;
      const v0 = Number(pv) || 0;
      const v1 = Number(fv) || 0;
      if (n <= 0) return 0;
      if (Math.abs(r) < 1e-12) return (v0 - v1) / n;
      const g = Math.pow(1 + r, n);
      return ((v0 * g - v1) * r) / (g - 1);
    },
    nper: function (rate, pmt, pv, fv) {
      const r = Number(rate) || 0;
      const p = Number(pmt) || 0;
      const v0 = Number(pv) || 0;
      const v1 = Number(fv) || 0;
      if (Math.abs(r) < 1e-12) return p ? (v1 - v0) / p : NaN;
      const num = p - v1 * r;
      const den = p + v0 * r;
      if (num <= 0 || den <= 0) return NaN;
      return Math.log(num / den) / Math.log(1 + r);
    },
    effective_apr: function (principal, fee, periods) {
      const P = Number(principal) || 0;
      const F = Number(fee) || 0;
      const n = Number(periods) || 0;
      if (P <= 0 || n <= 0) return 0;
      const payment = (P + F) / n;
      let lo = 0, hi = 1;
      for (let i = 0; i < 48; i++) {
        const mid = (lo + hi) / 2;
        const pv = payment * (1 - Math.pow(1 + mid, -n)) / mid;
        if (pv > P) lo = mid; else hi = mid;
      }
      return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
    }
  };

  function tokenizeExpr(src) {
    const tokens = [];
    const s = String(src || '');
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(s[i + 1] || ''))) {
        let j = i;
        while (j < s.length && /[0-9.]/.test(s[j])) j++;
        if ((s[j] === 'e' || s[j] === 'E') && /[0-9+\-]/.test(s[j + 1] || '')) {
          j++;
          if (s[j] === '+' || s[j] === '-') j++;
          while (j < s.length && /[0-9]/.test(s[j])) j++;
        }
        tokens.push({ t: 'num', v: parseFloat(s.slice(i, j)) });
        i = j;
        continue;
      }
      if (ch === '"' || ch === "'") {
        let j = i + 1;
        let out = '';
        while (j < s.length && s[j] !== ch) {
          if (s[j] === '\\' && j + 1 < s.length) { out += s[j + 1]; j += 2; }
          else { out += s[j]; j++; }
        }
        tokens.push({ t: 'str', v: out });
        i = j + 1;
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let j = i + 1;
        while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
        const id = s.slice(i, j);
        if (id === 'true') tokens.push({ t: 'bool', v: true });
        else if (id === 'false') tokens.push({ t: 'bool', v: false });
        else if (id === 'PI' || id === 'pi') tokens.push({ t: 'num', v: Math.PI });
        else tokens.push({ t: 'id', v: id });
        i = j;
        continue;
      }
      const two = s.slice(i, i + 2);
      if (['**', '==', '!=', '<=', '>=', '&&', '||'].indexOf(two) >= 0) {
        tokens.push({ t: 'op', v: two === '**' ? '^' : two });
        i += 2;
        continue;
      }
      if ('+-*/%^()?:,<>!'.indexOf(ch) >= 0) {
        tokens.push({ t: 'op', v: ch });
        i++;
        continue;
      }
      throw new Error('Unexpected token: ' + ch);
    }
    return tokens;
  }

  function evalFormula(expr, scope) {
    if (typeof expr === 'number') return expr;
    const str = String(expr === undefined || expr === null ? '' : expr).trim();
    if (!str) return NaN;
    try {
      const tokens = tokenizeExpr(str);
      let pos = 0;
      let steps = 0;
      const MAX_STEPS = 400;
      const peek = function () { return tokens[pos] || null; };
      const eat = function () {
        if (++steps > MAX_STEPS) throw new Error('expr-limit');
        return tokens[pos++];
      };

      function parseTernary() {
        const cond = parseOr();
        if (peek() && peek().t === 'op' && peek().v === '?') {
          eat();
          const a = parseTernary();
          if (!peek() || peek().v !== ':') throw new Error('missing :');
          eat();
          const b = parseTernary();
          return cond ? a : b;
        }
        return cond;
      }
      function parseOr() {
        let left = parseAnd();
        while (peek() && peek().t === 'op' && peek().v === '||') {
          eat();
          const r = parseAnd();
          left = left || r;
        }
        return left;
      }
      function parseAnd() {
        let left = parseEq();
        while (peek() && peek().t === 'op' && peek().v === '&&') {
          eat();
          const r = parseEq();
          left = left && r;
        }
        return left;
      }
      function parseEq() {
        let left = parseCmp();
        while (peek() && peek().t === 'op' && (peek().v === '==' || peek().v === '!=')) {
          const op = eat().v;
          const r = parseCmp();
          left = op === '==' ? left == r : left != r;
        }
        return left;
      }
      function parseCmp() {
        let left = parseAdd();
        while (peek() && peek().t === 'op' && ['<', '<=', '>', '>='].indexOf(peek().v) >= 0) {
          const op = eat().v;
          const r = parseAdd();
          if (op === '<') left = left < r;
          else if (op === '<=') left = left <= r;
          else if (op === '>') left = left > r;
          else left = left >= r;
        }
        return left;
      }
      function parseAdd() {
        let left = parseMul();
        while (peek() && peek().t === 'op' && (peek().v === '+' || peek().v === '-')) {
          const op = eat().v;
          const r = parseMul();
          left = op === '+' ? (Number(left) + Number(r)) : (Number(left) - Number(r));
        }
        return left;
      }
      function parseMul() {
        let left = parseUnary();
        while (peek() && peek().t === 'op' && ['*', '/', '%'].indexOf(peek().v) >= 0) {
          const op = eat().v;
          const r = parseUnary();
          if (op === '*') left = Number(left) * Number(r);
          else if (op === '/') left = Number(r) === 0 ? NaN : Number(left) / Number(r);
          else left = Number(left) % Number(r);
        }
        return left;
      }
      function parseUnary() {
        const tk = peek();
        if (tk && tk.t === 'op' && (tk.v === '-' || tk.v === '+' || tk.v === '!')) {
          eat();
          const v = parseUnary();
          if (tk.v === '-') return -Number(v);
          if (tk.v === '+') return +Number(v);
          return !v;
        }
        return parsePow();
      }
      function parsePow() {
        const base = parsePrimary();
        if (peek() && peek().t === 'op' && peek().v === '^') {
          eat();
          return Math.pow(Number(base), Number(parseUnary()));
        }
        return base;
      }
      function parsePrimary() {
        const tk = eat();
        if (!tk) throw new Error('eof');
        if (tk.t === 'num' || tk.t === 'str' || tk.t === 'bool') return tk.v;
        if (tk.t === 'op' && tk.v === '(') {
          const v = parseTernary();
          if (!peek() || peek().v !== ')') throw new Error('unclosed (');
          eat();
          return v;
        }
        if (tk.t === 'id') {
          if (peek() && peek().t === 'op' && peek().v === '(') {
            eat();
            const args = [];
            if (!(peek() && peek().t === 'op' && peek().v === ')')) {
              while (true) {
                args.push(parseTernary());
                if (peek() && peek().t === 'op' && peek().v === ',') { eat(); continue; }
                break;
              }
            }
            if (!peek() || peek().v !== ')') throw new Error('unclosed fn');
            eat();
            const fnName = tk.v.toLowerCase();
            if (!Object.prototype.hasOwnProperty.call(SAFE_FUNCS, fnName)) return NaN;
            return SAFE_FUNCS[fnName].apply(null, args);
          }
          if (scope && Object.prototype.hasOwnProperty.call(scope, tk.v)) return scope[tk.v];
          return 0;
        }
        throw new Error('bad token');
      }

      const res = parseTernary();
      return pos === tokens.length ? res : NaN;
    } catch (_) {
      return NaN;
    }
  }

  /* -------------------- Clipboard Helper -------------------- */
  function copyText(text, ctx) {
    const s = String(text || '');
    const done = function () {
      if (ctx && typeof ctx.onToast === 'function') ctx.onToast(tr('copyTip') + ' ✓', 'success');
      else if (typeof UI !== 'undefined' && UI.toast) UI.toast(tr('copyTip') + ' ✓', 'success');
    };
    if (globalScope.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(s).then(done).catch(function () { fallbackCopy(s, done); });
    } else {
      fallbackCopy(s, done);
    }
  }

  function fallbackCopy(s, cb) {
    try {
      const ta = document.createElement('textarea');
      ta.value = s;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      cb();
    } catch (_) {}
  }

  /* -------------------- Header Builder -------------------- */
  function buildHeader(spec, opts, extraButtons) {
    const head = el('div', 'ayn-blk-head');
    const left = el('div', 'ayn-blk-head-left');
    if (spec.kicker) left.appendChild(el('div', 'ayn-blk-kicker', spec.kicker));
    if (spec.title) left.appendChild(el('div', 'ayn-blk-title', spec.title));
    if (spec.subtitle || spec.desc) left.appendChild(el('div', 'ayn-blk-sub', spec.subtitle || spec.desc));
    head.appendChild(left);

    const actions = el('div', 'ayn-blk-head-actions');
    (extraButtons || []).forEach(function (b) {
      if (b) actions.appendChild(b);
    });
    if (opts && opts.allowWide && !opts.wide) {
      const wb = el('button', 'ayn-blk-icon-btn', ICONS.expand, true);
      wb.type = 'button';
      wb.setAttribute('data-tip', tr('wideTip'));
      wb.setAttribute('aria-label', tr('wideTip'));
      wb.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openWideModal(spec, opts);
      });
      actions.appendChild(wb);
    }
    if (actions.childNodes.length) head.appendChild(actions);
    return head;
  }

  function makeIconBtn(svgHtml, tip, onClick) {
    const btn = el('button', 'ayn-blk-icon-btn', svgHtml, true);
    btn.type = 'button';
    btn.setAttribute('data-tip', tip);
    btn.setAttribute('aria-label', tip);
    btn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      onClick(ev);
    });
    return btn;
  }

  /* -------------------- Sandbox Feature Gate -------------------- */
  function isSandboxAllowed(opts) {
    if (opts && typeof opts.enableSandbox === 'boolean') return opts.enableSandbox;
    if (globalScope.AyuniBlockTools && typeof globalScope.AyuniBlockTools.isSandboxEnabled === 'function') {
      return !!globalScope.AyuniBlockTools.isSandboxEnabled();
    }
    if (globalScope.AYUNI_BLOCKS_CONFIG && globalScope.AYUNI_BLOCKS_CONFIG.enableSandbox === true) {
      return true;
    }
    return false;
  }

  /* -------------------- Wide View Modal Singleton -------------------- */
  let modalEl = null;

  function ensureModal() {
    if (modalEl && modalEl.isConnected) return modalEl;
    modalEl = el('div', 'ayn-blk-modal-backdrop hidden');
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    const panel = el('div', 'ayn-blk-modal');
    const bar = el('div', 'ayn-blk-modal-bar');
    bar.appendChild(el('span', 'ayn-blk-title'));
    const closeBtn = makeIconBtn(ICONS.close, tr('close'), closeWideModal);
    bar.appendChild(closeBtn);
    const body = el('div', 'ayn-blk-modal-body');
    panel.appendChild(bar);
    panel.appendChild(body);
    modalEl.appendChild(panel);
    modalEl.addEventListener('click', function (ev) {
      if (ev.target === modalEl) closeWideModal();
    });
    document.body.appendChild(modalEl);
    window.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
        ev.stopPropagation();
        closeWideModal();
      }
    }, true);
    return modalEl;
  }

  function openWideModal(spec, opts) {
    const m = ensureModal();
    m.querySelector('.ayn-blk-modal-bar .ayn-blk-title').textContent = spec.title || '';
    const body = m.querySelector('.ayn-blk-modal-body');
    body.innerHTML = '';
    const wideNode = render(spec, Object.assign({}, opts, { wide: true, allowWide: false }));
    body.appendChild(wideNode);
    m.classList.remove('hidden');
  }

  function closeWideModal() {
    if (modalEl) {
      modalEl.classList.add('hidden');
      const body = modalEl.querySelector('.ayn-blk-modal-body');
      if (body) body.innerHTML = '';
    }
  }

  /* -------------------- Chart Colors via Theme CSS Vars -------------------- */
  function getChartPalette() {
    return [
      'var(--ayn-accent, #34d399)',
      'var(--sky, #38bdf8)',
      'var(--amber, #fbbf24)',
      'var(--rose, #fb7185)',
      'var(--ayn-ink-muted, #94a3b8)'
    ];
  }

  /* -------------------- Block Renderers Registry -------------------- */
  const REGISTRY = {};

  function register(type, fn) {
    REGISTRY[String(type || '').toLowerCase()] = fn;
  }

  /* 1. CHOICE (ask_ui) */
  register('choice', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const rawItems = Array.isArray(spec.items) ? spec.items
      : (Array.isArray(spec.options) ? spec.options
      : (Array.isArray(spec.choices) ? spec.choices
      : (Array.isArray(spec.buttons) ? spec.buttons : [])));
    const items = rawItems.map(function (it, idx) {
      if (typeof it === 'string' || typeof it === 'number') {
        const s = String(it).trim();
        return { id: 'opt_' + idx, label: s || ('Option ' + (idx + 1)), desc: '' };
      }
      if (!it || typeof it !== 'object') return null;
      const lbl = String(it.label || it.title || it.text || it.name || it.value || it.id || ('Option ' + (idx + 1)));
      const id = String(it.id !== undefined ? it.id : (it.value !== undefined ? it.value : ('opt_' + idx)));
      const desc = String(it.desc || it.description || it.sub || it.hint || '');
      return { id: id, label: lbl, desc: desc };
    }).filter(Boolean);
    const multi = !!(spec.multi || spec.multiple);
    const headerSpec = Object.assign({}, spec, {
      title: spec.title || spec.question || spec.prompt || ''
    });
    const st = getBlockState(ctx.blockId, {
      selected: [],
      custom: '',
      submitted: !!ctx.resolved,
      skipped: !!ctx.skipped
    });
    if (ctx.resolved && !st.submitted) {
      st.submitted = true;
      if (Array.isArray(ctx.resolved.selected_ids)) st.selected = ctx.resolved.selected_ids.slice();
      if (ctx.resolved.custom_note) st.custom = String(ctx.resolved.custom_note);
    }
    const locked = st.submitted || st.skipped;
    if (locked) card.classList.add('is-locked');

    card.appendChild(buildHeader(headerSpec, ctx, locked ? [
      el('span', 'ayn-blk-badge ' + (st.skipped ? 'is-neutral' : 'is-success'), st.skipped ? tr('skipped') : tr('submitted'))
    ] : []));

    const list = el('div', 'ayn-blk-choice-list');
    const customInput = spec.allowCustom ? el('input', 'ayn-blk-input') : null;
    const submitBtn = el('button', 'ayn-blk-btn is-primary', locked ? tr('submitted') : tr('submit'));
    submitBtn.type = 'button';

    function paint() {
      list.innerHTML = '';
      items.forEach(function (it, idx) {
        const val = String(it.id !== undefined ? it.id : (it.value !== undefined ? it.value : idx));
        const active = st.selected.indexOf(val) >= 0;
        const btn = el('button', 'ayn-blk-choice-opt' + (multi ? ' is-multi' : '') + (active ? ' is-selected' : ''));
        btn.type = 'button';
        btn.disabled = locked;
        const mark = el('span', 'ayn-blk-choice-mark', active ? '✓' : '');
        const textWrap = el('div');
        textWrap.style.minWidth = '0';
        textWrap.style.flex = '1';
        textWrap.appendChild(el('div', 'ayn-blk-choice-label', it.label || val));
        if (it.desc) textWrap.appendChild(el('div', 'ayn-blk-choice-desc', it.desc));
        btn.appendChild(mark);
        btn.appendChild(textWrap);
        btn.addEventListener('click', function () {
          if (locked) return;
          if (multi) {
            const p = st.selected.indexOf(val);
            if (p >= 0) st.selected.splice(p, 1); else st.selected.push(val);
          } else {
            st.selected = [val];
          }
          patchBlockState(ctx.blockId, { selected: st.selected });
          paint();
        });
        list.appendChild(btn);
      });
      const hasNote = customInput && customInput.value.trim().length > 0;
      submitBtn.disabled = locked || (st.selected.length === 0 && !hasNote);
    }

    card.appendChild(list);
    if (customInput) {
      customInput.type = 'text';
      customInput.placeholder = spec.customPlaceholder || tr('customPh');
      customInput.value = st.custom || '';
      customInput.disabled = locked;
      customInput.addEventListener('input', function () {
        st.custom = customInput.value;
        patchBlockState(ctx.blockId, { custom: st.custom });
        submitBtn.disabled = locked || (st.selected.length === 0 && !customInput.value.trim());
      });
      card.appendChild(customInput);
    }

    if (!locked) {
      const foot = el('div', 'ayn-blk-footer');
      const right = el('div', 'ayn-blk-footer-right');
      submitBtn.addEventListener('click', function () {
        if (submitBtn.disabled) return;
        const note = customInput ? customInput.value.trim() : '';
        const selectedLabels = items
          .filter(function (it, idx) {
            const v = String(it.id !== undefined ? it.id : (it.value !== undefined ? it.value : idx));
            return st.selected.indexOf(v) >= 0;
          })
          .map(function (it) { return it.label || it.id; });
        const payload = {
          type: 'choice',
          selected_ids: st.selected.slice(),
          selected_labels: selectedLabels,
          custom_note: note
        };
        patchBlockState(ctx.blockId, { submitted: true, selected: payload.selected_ids, custom: note });
        card.replaceWith(render(spec, Object.assign({}, ctx, { resolved: payload })));
        if (typeof ctx.onSubmit === 'function') ctx.onSubmit(payload);
      });
      right.appendChild(submitBtn);
      foot.appendChild(right);
      card.appendChild(foot);
    }
    paint();
    return card;
  });

  /* 2. FORM (ask_ui) */
  register('form', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const fields = Array.isArray(spec.fields) ? spec.fields.slice(0, 8) : [];
    const defaults = {};
    fields.forEach(function (f) {
      defaults[f.name] = f.default !== undefined ? f.default : (f.type === 'toggle' ? false : '');
    });
    const st = getBlockState(ctx.blockId, {
      values: defaults,
      submitted: !!ctx.resolved,
      skipped: !!ctx.skipped
    });
    if (ctx.resolved && isPlainObj(ctx.resolved.values)) {
      st.values = Object.assign({}, defaults, ctx.resolved.values);
      st.submitted = true;
    }
    const locked = st.submitted || st.skipped;
    card.appendChild(buildHeader(spec, ctx, locked ? [
      el('span', 'ayn-blk-badge ' + (st.skipped ? 'is-neutral' : 'is-success'), st.skipped ? tr('skipped') : tr('submitted'))
    ] : []));

    if (locked) {
      const box = el('div', 'ayn-blk-summary-box');
      const lines = fields.map(function (f) {
        const v = st.values[f.name];
        const disp = f.type === 'toggle' ? (v ? 'ON' : 'OFF') : (v === '' || v === undefined ? '—' : String(v));
        return esc(f.label || f.name) + ': ' + esc(disp);
      });
      box.innerHTML = lines.join(' &nbsp;·&nbsp; ');
      card.appendChild(box);
      return card;
    }

    const grid = el('div', 'ayn-blk-form-grid');
    fields.forEach(function (f) {
      if (f.type === 'toggle') {
        const row = el('div', 'ayn-blk-field-row');
        row.appendChild(el('label', '', f.label || f.name));
        const sw = el('button', 'ayn-blk-switch' + (st.values[f.name] ? ' is-on' : ''));
        sw.type = 'button';
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', String(!!st.values[f.name]));
        sw.addEventListener('click', function () {
          st.values[f.name] = !st.values[f.name];
          sw.classList.toggle('is-on', !!st.values[f.name]);
          sw.setAttribute('aria-checked', String(!!st.values[f.name]));
          patchBlockState(ctx.blockId, { values: st.values });
        });
        row.appendChild(sw);
        grid.appendChild(row);
        return;
      }

      const wrap = el('div', 'ayn-blk-field');
      wrap.appendChild(el('label', '', f.label || f.name));
      let input;
      if (f.type === 'select') {
        input = el('select', 'ayn-blk-select');
        (f.options || []).forEach(function (opt) {
          const val = isPlainObj(opt) ? String(opt.value) : String(opt);
          const lbl = isPlainObj(opt) ? String(opt.label || opt.value) : String(opt);
          const o = el('option', '', lbl);
          o.value = val;
          if (String(st.values[f.name]) === val) o.selected = true;
          input.appendChild(o);
        });
      } else if (f.type === 'textarea') {
        input = el('textarea', 'ayn-blk-textarea');
        input.rows = 2;
        input.placeholder = f.placeholder || '';
        input.value = st.values[f.name] || '';
      } else {
        input = el('input', 'ayn-blk-input');
        input.type = f.type === 'number' || f.type === 'date' || f.type === 'time' ? f.type : 'text';
        input.placeholder = f.placeholder || '';
        if (f.min !== undefined) input.min = f.min;
        if (f.max !== undefined) input.max = f.max;
        input.value = st.values[f.name] !== undefined ? String(st.values[f.name]) : '';
      }
      input.addEventListener(f.type === 'select' ? 'change' : 'input', function () {
        st.values[f.name] = f.type === 'number' ? Number(input.value) : input.value;
        patchBlockState(ctx.blockId, { values: st.values });
      });
      wrap.appendChild(input);
      grid.appendChild(wrap);
    });
    card.appendChild(grid);

    const foot = el('div', 'ayn-blk-footer');
    const right = el('div', 'ayn-blk-footer-right');
    const submitBtn = el('button', 'ayn-blk-btn is-primary', spec.submitLabel || tr('submit'));
    submitBtn.type = 'button';
    submitBtn.addEventListener('click', function () {
      const payload = { type: 'form', values: Object.assign({}, st.values) };
      patchBlockState(ctx.blockId, { submitted: true, values: payload.values });
      card.replaceWith(render(spec, Object.assign({}, ctx, { resolved: payload })));
      if (typeof ctx.onSubmit === 'function') ctx.onSubmit(payload);
    });
    right.appendChild(submitBtn);
    foot.appendChild(right);
    card.appendChild(foot);
    return card;
  });

  /* 3. CONFIRM (ask_ui safety valve) */
  register('confirm', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const st = getBlockState(ctx.blockId, { status: ctx.resolved ? (ctx.resolved.confirmed ? 'confirmed' : 'cancelled') : (ctx.skipped ? 'cancelled' : 'pending') });
    const resolved = st.status !== 'pending';
    const badgeCls = st.status === 'confirmed' ? 'is-success' : 'is-neutral';
    const badgeText = st.status === 'confirmed' ? tr('confirmed') : tr('cancelled');

    card.appendChild(buildHeader(spec, ctx, resolved ? [el('span', 'ayn-blk-badge ' + badgeCls, badgeText)] : []));

    const fields = Array.isArray(spec.fields || spec.details) ? (spec.fields || spec.details) : [];
    if (fields.length) {
      const kv = el('div', 'ayn-blk-kv-list');
      fields.forEach(function (item) {
        const row = el('div', 'ayn-blk-kv-row');
        row.appendChild(el('span', 'ayn-blk-kv-key', item.label || item.key || ''));
        row.appendChild(el('span', 'ayn-blk-kv-val', item.value || ''));
        kv.appendChild(row);
      });
      card.appendChild(kv);
    }

    if (!resolved) {
      const foot = el('div', 'ayn-blk-footer');
      const right = el('div', 'ayn-blk-footer-right');
      const cancelBtn = el('button', 'ayn-blk-btn', spec.cancelLabel || tr('cancel'));
      cancelBtn.type = 'button';
      const okBtn = el('button', 'ayn-blk-btn ' + (spec.danger ? 'is-danger' : 'is-primary'), spec.confirmLabel || tr('confirm'));
      okBtn.type = 'button';

      cancelBtn.addEventListener('click', function () {
        const payload = { type: 'confirm', confirmed: false, action: spec.action || '' };
        patchBlockState(ctx.blockId, { status: 'cancelled' });
        card.replaceWith(render(spec, Object.assign({}, ctx, { resolved: payload })));
        if (typeof ctx.onSubmit === 'function') ctx.onSubmit(payload);
      });
      okBtn.addEventListener('click', function () {
        const payload = { type: 'confirm', confirmed: true, action: spec.action || '', actionPayload: spec.payload || {} };
        patchBlockState(ctx.blockId, { status: 'confirmed' });
        card.replaceWith(render(spec, Object.assign({}, ctx, { resolved: payload })));
        if (typeof ctx.onAction === 'function' && spec.action) ctx.onAction('confirm_execute', payload, spec);
        if (typeof ctx.onSubmit === 'function') ctx.onSubmit(payload);
      });
      right.appendChild(cancelBtn);
      right.appendChild(okBtn);
      foot.appendChild(right);
      card.appendChild(foot);
    }
    return card;
  });

  /* 4. CHECKLIST (show_ui local persist) */
  register('checklist', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const items = Array.isArray(spec.items) ? spec.items : [];
    const initDone = {};
    items.forEach(function (it, idx) {
      if (it.done || it.checked) initDone[String(it.id !== undefined ? it.id : idx)] = true;
    });
    const st = getBlockState(ctx.blockId, { checked: initDone });
    const countBadge = el('span', 'ayn-blk-badge is-neutral ayn-blk-mono', '');
    const track = el('div', 'ayn-blk-progress-track');
    const fill = el('div', 'ayn-blk-progress-fill');
    track.appendChild(fill);

    const extra = [countBadge];
    if (ctx.onAction) {
      extra.push(makeIconBtn(ICONS.calendar, tr('toSchedTip'), function () {
        const remaining = items.filter(function (it, idx) { return !st.checked[String(it.id !== undefined ? it.id : idx)]; });
        ctx.onAction('checklist_to_schedule', { title: spec.title, items: remaining }, spec);
      }));
      extra.push(makeIconBtn(ICONS.memory, tr('toMemTip'), function () {
        ctx.onAction('save_to_memory', { markdown: toMarkdownSummary(spec, st), title: spec.title }, spec);
      }));
    }
    extra.push(makeIconBtn(ICONS.copy, tr('copyTip'), function () {
      copyText(toMarkdownSummary(spec, st), ctx);
    }));

    card.appendChild(buildHeader(spec, ctx, extra));
    card.appendChild(track);

    const list = el('div', 'ayn-blk-check-list');
    function paint() {
      let done = 0;
      list.innerHTML = '';
      items.forEach(function (it, idx) {
        const key = String(it.id !== undefined ? it.id : idx);
        const isDone = !!st.checked[key];
        if (isDone) done++;
        const row = el('div', 'ayn-blk-check-item' + (isDone ? ' is-done' : ''));
        row.setAttribute('role', 'checkbox');
        row.setAttribute('aria-checked', String(isDone));
        row.tabIndex = 0;
        row.appendChild(el('span', 'ayn-blk-check-box', isDone ? '✓' : ''));
        const txt = el('span', 'ayn-blk-check-text', it.label || it.text || String(it));
        row.appendChild(txt);
        if (it.tag) row.appendChild(el('span', 'ayn-blk-badge is-neutral', it.tag));
        const toggle = function () {
          st.checked[key] = !st.checked[key];
          patchBlockState(ctx.blockId, { checked: st.checked });
          paint();
        };
        row.addEventListener('click', toggle);
        row.addEventListener('keydown', function (ev) {
          if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); toggle(); }
        });
        list.appendChild(row);
      });
      countBadge.textContent = done + '/' + items.length;
      fill.style.width = items.length ? Math.round((done / items.length) * 100) + '%' : '0%';
    }
    card.appendChild(list);
    paint();
    return card;
  });

  /* 5. METRIC (show_ui) */
  register('metric', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const items = Array.isArray(spec.items || spec.metrics) ? (spec.items || spec.metrics) : [];
    card.appendChild(buildHeader(spec, ctx, [
      makeIconBtn(ICONS.copy, tr('copyTip'), function () { copyText(toMarkdownSummary(spec), ctx); })
    ]));
    const grid = el('div', 'ayn-blk-metric-grid' + (items.length >= 3 ? ' is-many' : ''));
    items.forEach(function (m) {
      const cell = el('div', 'ayn-blk-metric-cell');
      cell.appendChild(el('div', 'ayn-blk-metric-label', m.label || ''));
      cell.appendChild(el('div', 'ayn-blk-metric-val ayn-blk-mono', formatValue(m.value, m.format, m.unit)));
      if (m.delta || m.badge || m.note) {
        const meta = el('div', 'ayn-blk-metric-meta');
        if (m.delta || m.badge) {
          const tone = m.tone || (String(m.delta || '').indexOf('+') === 0 ? 'up' : (String(m.delta || '').indexOf('-') === 0 ? 'down' : 'neutral'));
          meta.appendChild(el('span', 'ayn-blk-badge is-' + tone + ' ayn-blk-mono', m.delta || m.badge));
        }
        if (m.note) meta.appendChild(el('span', 'ayn-blk-sub', m.note));
        cell.appendChild(meta);
      }
      grid.appendChild(cell);
    });
    card.appendChild(grid);
    return card;
  });

  /* 6. TABLE (show_ui + sort + filter + wide modal) */
  register('table', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card' + (ctx.wide ? ' is-wide' : ''));
    const cols = Array.isArray(spec.columns) ? spec.columns : [];
    const rows = Array.isArray(spec.rows) ? spec.rows : [];
    const st = getBlockState(ctx.blockId, { sortCol: -1, sortDir: 1, query: '' });
    const allowWide = true;
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: allowWide }), [
      makeIconBtn(ICONS.copy, tr('copyTip'), function () { copyText(toMarkdownSummary(spec), ctx); })
    ]));

    if (rows.length >= 4 || ctx.wide) {
      const inp = el('input', 'ayn-blk-input');
      inp.type = 'search';
      inp.placeholder = tr('searchPh');
      inp.value = st.query || '';
      inp.addEventListener('input', function () {
        st.query = inp.value;
        patchBlockState(ctx.blockId, { query: st.query });
        paintTable();
      });
      card.appendChild(inp);
    }

    const wrap = el('div', 'ayn-blk-table-wrap');
    const table = el('table', 'ayn-blk-table');
    const thead = el('thead');
    const tbody = el('tbody');
    table.appendChild(thead);
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);

    function cellVal(row, cIdx) {
      if (Array.isArray(row)) return row[cIdx];
      const col = cols[cIdx];
      const k = isPlainObj(col) ? (col.key || col.label) : col;
      return isPlainObj(row) ? row[k] : '';
    }

    function paintTable() {
      thead.innerHTML = '';
      const htr = el('tr');
      cols.forEach(function (col, cIdx) {
        const label = isPlainObj(col) ? (col.label || col.key) : String(col);
        const arrow = st.sortCol === cIdx ? (st.sortDir > 0 ? ' ↑' : ' ↓') : '';
        const th = el('th', st.sortCol === cIdx ? 'is-sorted' : '', label + arrow);
        th.addEventListener('click', function () {
          if (st.sortCol === cIdx) st.sortDir *= -1;
          else { st.sortCol = cIdx; st.sortDir = 1; }
          patchBlockState(ctx.blockId, { sortCol: st.sortCol, sortDir: st.sortDir });
          paintTable();
        });
        htr.appendChild(th);
      });
      thead.appendChild(htr);

      const q = String(st.query || '').trim().toLowerCase();
      let filtered = rows.filter(function (row) {
        if (!q) return true;
        return cols.some(function (_, ci) {
          return String(cellVal(row, ci) || '').toLowerCase().indexOf(q) >= 0;
        });
      });

      if (st.sortCol >= 0) {
        const ci = st.sortCol;
        const dir = st.sortDir;
        filtered = filtered.slice().sort(function (a, b) {
          const va = cellVal(a, ci);
          const vb = cellVal(b, ci);
          const na = parseFloat(String(va).replace(/[^0-9.\-]/g, ''));
          const nb = parseFloat(String(vb).replace(/[^0-9.\-]/g, ''));
          if (!isNaN(na) && !isNaN(nb)) return (na - nb) * dir;
          return String(va || '').localeCompare(String(vb || '')) * dir;
        });
      }

      tbody.innerHTML = '';
      if (!filtered.length) {
        const tr0 = el('tr');
        const td0 = el('td', 'ayn-blk-sub', tr('noRows'));
        td0.colSpan = Math.max(1, cols.length);
        tr0.appendChild(td0);
        tbody.appendChild(tr0);
        return;
      }
      filtered.forEach(function (row) {
        const trEl = el('tr');
        cols.forEach(function (col, ci) {
          const v = cellVal(row, ci);
          const isNum = /^[+\-¥$€£0-9.,%\s]+$/.test(String(v || '')) && /[0-9]/.test(String(v || ''));
          const td = el('td', isNum ? 'ayn-blk-mono' : '', v === undefined || v === null ? '' : String(v));
          if (spec.highlightCol === ci) td.style.fontWeight = '650';
          trEl.appendChild(td);
        });
        tbody.appendChild(trEl);
      });
    }
    paintTable();
    return card;
  });

  /* 7. SIMULATOR (show_ui, zero-eval formula + live SVG line/area chart) */
  register('simulator', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card' + (ctx.wide ? ' is-wide' : ''));
    const params = Array.isArray(spec.params || spec.sliders) ? (spec.params || spec.sliders) : [];
    const outputs = Array.isArray(spec.outputs || spec.metrics) ? (spec.outputs || spec.metrics) : [];
    const chartSpec = isPlainObj(spec.chart) ? spec.chart : null;

    const defaults = {};
    params.forEach(function (p) { defaults[p.name] = Number(p.value !== undefined ? p.value : p.min || 0); });
    const st = getBlockState(ctx.blockId, { values: defaults });
    params.forEach(function (p) {
      if (st.values[p.name] === undefined) st.values[p.name] = defaults[p.name];
    });

    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), []));

    const sliderGrid = el('div', 'ayn-blk-sliders');
    const metricGrid = el('div', 'ayn-blk-metric-grid' + (outputs.length >= 3 ? ' is-many' : ''));
    const chartHost = chartSpec ? el('div', 'ayn-blk-svg-box') : null;

    const valLabels = {};
    params.forEach(function (p) {
      const wrap = el('div', 'ayn-blk-slider-item');
      const top = el('div', 'ayn-blk-slider-top');
      top.appendChild(el('span', '', p.label || p.name));
      const vLbl = el('span', 'ayn-blk-mono', formatValue(st.values[p.name], p.format, p.unit));
      vLbl.style.fontWeight = '650';
      valLabels[p.name] = vLbl;
      top.appendChild(vLbl);

      const range = el('input', 'ayn-blk-range');
      range.type = 'range';
      range.min = p.min !== undefined ? p.min : 0;
      range.max = p.max !== undefined ? p.max : 100;
      range.step = p.step !== undefined ? p.step : 1;
      range.value = st.values[p.name];
      range.addEventListener('input', function () {
        st.values[p.name] = Number(range.value);
        vLbl.textContent = formatValue(st.values[p.name], p.format, p.unit);
        patchBlockState(ctx.blockId, { values: st.values });
        recalc();
      });
      wrap.appendChild(top);
      wrap.appendChild(range);
      sliderGrid.appendChild(wrap);
    });

    card.appendChild(sliderGrid);
    card.appendChild(metricGrid);
    if (chartHost) card.appendChild(chartHost);

    function recalc() {
      metricGrid.innerHTML = '';
      outputs.forEach(function (o) {
        const res = evalFormula(o.expr, st.values);
        const cell = el('div', 'ayn-blk-metric-cell');
        cell.appendChild(el('div', 'ayn-blk-metric-label', o.label || ''));
        const valNode = el('div', 'ayn-blk-metric-val ayn-blk-mono', formatValue(res, o.format, o.unit));
        if (o.highlight) valNode.style.color = 'var(--ayn-accent, #34d399)';
        cell.appendChild(valNode);
        metricGrid.appendChild(cell);
      });

      if (chartHost && chartSpec && Array.isArray(chartSpec.lines) && chartSpec.lines.length) {
        const xVar = chartSpec.xVar || 'x';
        const from = Number(evalFormula(chartSpec.from !== undefined ? chartSpec.from : 1, st.values)) || 0;
        const toRaw = Number(evalFormula(chartSpec.to !== undefined ? chartSpec.to : 10, st.values)) || 10;
        const to = Math.max(from + 1, Math.min(from + 120, Math.round(toRaw)));
        const xs = [];
        for (let xv = from; xv <= to; xv++) xs.push(xv);

        const palette = getChartPalette();
        const seriesData = chartSpec.lines.map(function (ln, idx) {
          const pts = xs.map(function (xv) {
            const sc = Object.assign({}, st.values);
            sc[xVar] = xv;
            const y = Number(evalFormula(ln.expr, sc));
            return isFinite(y) ? y : 0;
          });
          return {
            name: ln.name || ('S' + (idx + 1)),
            color: palette[idx % palette.length],
            format: ln.format || chartSpec.format || '',
            unit: ln.unit || chartSpec.unit || '',
            pts: pts
          };
        });

        let rawMin = Infinity, rawMax = -Infinity;
        seriesData.forEach(function (s) {
          s.pts.forEach(function (y) {
            if (y < rawMin) rawMin = y;
            if (y > rawMax) rawMax = y;
          });
        });
        if (!isFinite(rawMin) || !isFinite(rawMax)) { rawMin = 0; rawMax = 1; }

        // Nice Y-axis bounds (handles negative values & narrow ranges like weight/rates)
        let minY = rawMin;
        let maxY = rawMax;
        if (rawMin >= 0) {
          const spreadRatio = rawMax > 0 ? ((rawMax - rawMin) / rawMax) : 1;
          minY = spreadRatio < 0.35 ? Math.max(0, rawMin - (rawMax - rawMin) * 0.22) : 0;
          maxY = rawMax === minY ? (rawMax || 1) * 1.15 : rawMax + (rawMax - minY) * 0.1;
        } else {
          const padY = Math.max(1, (rawMax - rawMin) * 0.12);
          minY = rawMin - padY;
          maxY = rawMax <= 0 ? Math.max(0, rawMax + padY * 0.3) : (rawMax + padY);
        }
        const spanY = Math.max(1e-9, maxY - minY);

        const fmtAxisY = function (v) {
          const abs = Math.abs(v);
          const sign = v < 0 ? '-' : '';
          if (abs >= 1e8) return sign + (abs / 1e8).toFixed(abs >= 1e9 ? 0 : 1).replace(/\.0$/, '') + '亿';
          if (abs >= 1e4) return sign + (abs / 1e4).toFixed(abs >= 1e6 ? 0 : 1).replace(/\.0$/, '') + '万';
          if (abs >= 1e3) return sign + (abs / 1e3).toFixed(1).replace(/\.0$/, '') + 'k';
          if (abs >= 100) return sign + Math.round(abs);
          if (abs >= 10) return sign + Number(abs.toFixed(1));
          return sign + Number(abs.toFixed(2));
        };

        const fmtTipY = function (v, s) {
          if (s && s.format) return formatValue(v, s.format, s.unit);
          const abs = Math.abs(v);
          if (abs >= 1000) return (s && s.unit ? s.unit : '') + Math.round(v).toLocaleString('en-US');
          return Number(v.toFixed(2)) + (s && s.unit ? (' ' + s.unit) : '');
        };

        const W = ctx.wide ? 660 : 420;
        const H = ctx.wide ? 256 : 178;
        const PL = 48, PR = 14, PT = 14, PB = 26;
        const cw = W - PL - PR;
        const ch = H - PT - PB;
        const sx = function (i) { return PL + (xs.length <= 1 ? 0 : (i / (xs.length - 1)) * cw); };
        const sy = function (y) { return PT + ch - ((y - minY) / spanY) * ch; };

        // Monotone cubic Hermite spline path builder (smooth, zero overshoot)
        const buildSmoothPath = function (pts) {
          const n = pts.length;
          if (!n) return '';
          const coords = pts.map(function (y, i) { return [sx(i), sy(y)]; });
          if (n === 1) return 'M' + coords[0][0].toFixed(1) + ',' + coords[0][1].toFixed(1);
          if (n === 2) {
            return 'M' + coords[0][0].toFixed(1) + ',' + coords[0][1].toFixed(1) +
              ' L' + coords[1][0].toFixed(1) + ',' + coords[1][1].toFixed(1);
          }
          const dxs = [], dys = [], ms = [];
          for (let i = 0; i < n - 1; i++) {
            const dx = coords[i + 1][0] - coords[i][0];
            const dy = coords[i + 1][1] - coords[i][1];
            dxs.push(dx);
            dys.push(dy);
            ms.push(dx ? dy / dx : 0);
          }
          const c1s = [ms[0]];
          for (let i = 0; i < dxs.length - 1; i++) {
            const m = ms[i], mNext = ms[i + 1];
            if (m * mNext <= 0) {
              c1s.push(0);
            } else {
              const dx = dxs[i], dxNext = dxs[i + 1], common = dx + dxNext;
              c1s.push(3 * common / ((common + dxNext) / m + (common + dx) / mNext));
            }
          }
          c1s.push(ms[ms.length - 1]);

          let d = 'M' + coords[0][0].toFixed(1) + ',' + coords[0][1].toFixed(1);
          for (let i = 0; i < n - 1; i++) {
            const x0 = coords[i][0], y0 = coords[i][1];
            const x1 = coords[i + 1][0], y1 = coords[i + 1][1];
            const dx = (x1 - x0) / 3;
            const cp1x = x0 + dx, cp1y = y0 + c1s[i] * dx;
            const cp2x = x1 - dx, cp2y = y1 - c1s[i + 1] * dx;
            d += ' C' + cp1x.toFixed(1) + ',' + cp1y.toFixed(1) +
              ' ' + cp2x.toFixed(1) + ',' + cp2y.toFixed(1) +
              ' ' + x1.toFixed(1) + ',' + y1.toFixed(1);
          }
          return d;
        };

        const uid = 'sim_' + Math.random().toString(36).slice(2, 8);
        const yTicks = 4;
        const baseZeroY = (minY < 0 && maxY > 0) ? sy(0) : (PT + ch);

        let svg = '<svg class="ayn-sim-svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:auto;display:block;overflow:visible;user-select:none">';
        svg += '<defs>';
        seriesData.forEach(function (s, idx) {
          const topOp = idx === seriesData.length - 1 ? '0.24' : '0.10';
          svg += '<linearGradient id="' + uid + '_g' + idx + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="' + s.color + '" stop-opacity="' + topOp + '"/>' +
            '<stop offset="100%" stop-color="' + s.color + '" stop-opacity="0.01"/>' +
            '</linearGradient>';
        });
        svg += '</defs>';

        // Horizontal dashed gridlines & Y-axis labels
        for (let g = 0; g <= yTicks; g++) {
          const frac = g / yTicks;
          const gy = PT + frac * ch;
          const yVal = maxY - frac * spanY;
          svg += '<line x1="' + PL + '" y1="' + gy.toFixed(1) + '" x2="' + (W - PR) + '" y2="' + gy.toFixed(1) + '" ' +
            'stroke="var(--hairline, rgba(148,163,184,0.16))" stroke-width="1"' +
            (g === yTicks ? '' : ' stroke-dasharray="3 3"') + '/>';
          svg += '<text x="' + (PL - 6) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="10" ' +
            'font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="var(--ayn-ink-muted, #94a3b8)">' +
            esc(fmtAxisY(yVal)) + '</text>';
        }

        // Distinct zero baseline when negative values exist
        if (minY < 0 && maxY > 0) {
          svg += '<line x1="' + PL + '" y1="' + baseZeroY.toFixed(1) + '" x2="' + (W - PR) + '" y2="' + baseZeroY.toFixed(1) + '" ' +
            'stroke="var(--ayn-ink-muted, rgba(148,163,184,0.45))" stroke-width="1.2" stroke-dasharray="4 3"/>';
        }

        // Area fills & smooth strokes
        seriesData.forEach(function (s, idx) {
          const d = buildSmoothPath(s.pts);
          const area = d + ' L' + sx(s.pts.length - 1).toFixed(1) + ',' + baseZeroY.toFixed(1) +
            ' L' + sx(0).toFixed(1) + ',' + baseZeroY.toFixed(1) + ' Z';
          svg += '<path d="' + area + '" fill="url(#' + uid + '_g' + idx + ')"/>';
          svg += '<path d="' + d + '" fill="none" stroke="' + s.color + '" stroke-width="' + (ctx.wide ? '2.4' : '2.1') + '" stroke-linejoin="round" stroke-linecap="round"/>';
          // End-point highlight dot
          const lastX = sx(s.pts.length - 1).toFixed(1);
          const lastY = sy(s.pts[s.pts.length - 1]).toFixed(1);
          svg += '<circle cx="' + lastX + '" cy="' + lastY + '" r="3.2" fill="' + s.color + '" stroke="var(--ayn-surface, #0f172a)" stroke-width="1.5"/>';
        });

        // X-axis multi-ticks (up to 5 evenly spaced labels)
        const xTickCount = Math.min(xs.length, ctx.wide ? 6 : 5);
        const xUnit = chartSpec.xUnit ? String(chartSpec.xUnit) : '';
        for (let t = 0; t < xTickCount; t++) {
          const idx = xTickCount <= 1 ? 0 : Math.round((t / (xTickCount - 1)) * (xs.length - 1));
          const tx = sx(idx);
          const anchor = t === 0 ? 'start' : (t === xTickCount - 1 ? 'end' : 'middle');
          svg += '<text x="' + tx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="' + anchor + '" font-size="10" ' +
            'font-family="ui-monospace,SFMono-Regular,Menlo,monospace" fill="var(--ayn-ink-muted, #94a3b8)">' +
            esc(String(xs[idx]) + xUnit) + '</text>';
        }

        // Interactive crosshair & hover dots layer
        svg += '<g class="ayn-sim-hover" style="display:none;pointer-events:none">';
        svg += '<line class="ayn-sim-vline" x1="0" y1="' + PT + '" x2="0" y2="' + (PT + ch) + '" stroke="var(--ayn-ink-muted, #94a3b8)" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>';
        seriesData.forEach(function (s, idx) {
          svg += '<circle class="ayn-sim-dot" data-sidx="' + idx + '" cx="0" cy="0" r="4.2" fill="' + s.color + '" stroke="var(--ayn-surface, #0f172a)" stroke-width="1.8"/>';
        });
        svg += '</g>';
        svg += '<rect class="ayn-sim-hit" x="' + PL + '" y="' + PT + '" width="' + cw + '" height="' + ch + '" fill="transparent" style="cursor:crosshair"/>';
        svg += '</svg>';

        const legend = '<div class="ayn-blk-legend">' + seriesData.map(function (s) {
          const endVal = s.pts[s.pts.length - 1];
          return '<span class="ayn-blk-legend-item"><span class="ayn-blk-legend-dot" style="background:' + s.color + '"></span>' +
            esc(s.name) + ' <strong class="ayn-blk-mono" style="margin-left:3px;font-weight:600;opacity:0.9">' + esc(fmtAxisY(endVal)) + '</strong></span>';
        }).join('') + '</div>';

        chartHost.style.position = 'relative';
        chartHost.innerHTML = svg +
          '<div class="ayn-sim-tip" style="display:none;position:absolute;top:8px;left:0;z-index:5;pointer-events:none;' +
          'padding:6px 9px;border-radius:8px;font-size:11px;line-height:1.45;' +
          'background:var(--ayn-surface, rgba(15,23,42,0.92));color:var(--ayn-ink, #f8fafc);' +
          'border:1px solid var(--hairline, rgba(148,163,184,0.25));box-shadow:0 6px 18px rgba(0,0,0,0.22);white-space:nowrap"></div>' +
          legend;

        // Bind lightweight hover/touch crosshair interaction
        const svgEl = chartHost.querySelector('.ayn-sim-svg');
        const hitEl = chartHost.querySelector('.ayn-sim-hit');
        const hoverG = chartHost.querySelector('.ayn-sim-hover');
        const vline = chartHost.querySelector('.ayn-sim-vline');
        const dots = chartHost.querySelectorAll('.ayn-sim-dot');
        const tipEl = chartHost.querySelector('.ayn-sim-tip');

        const showAtClientX = function (clientX) {
          if (!svgEl || !hoverG || !tipEl) return;
          const rect = svgEl.getBoundingClientRect();
          if (!rect.width) return;
          const svgX = ((clientX - rect.left) / rect.width) * W;
          const ratio = Math.max(0, Math.min(1, (svgX - PL) / cw));
          const idx = Math.round(ratio * (xs.length - 1));
          const px = sx(idx);

          hoverG.style.display = '';
          vline.setAttribute('x1', px.toFixed(1));
          vline.setAttribute('x2', px.toFixed(1));
          seriesData.forEach(function (s, si) {
            if (dots[si]) {
              dots[si].setAttribute('cx', px.toFixed(1));
              dots[si].setAttribute('cy', sy(s.pts[idx]).toFixed(1));
            }
          });

          const xTitle = (chartSpec.xLabel ? chartSpec.xLabel + ' ' : '') + xs[idx] + xUnit;
          let rowsHtml = '<div style="font-weight:650;margin-bottom:3px;opacity:0.85">' + esc(xTitle) + '</div>';
          seriesData.forEach(function (s) {
            rowsHtml += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
              '<span style="display:inline-flex;align-items:center;gap:5px"><span style="width:7px;height:7px;border-radius:50%;background:' + s.color + ';display:inline-block"></span>' + esc(s.name) + '</span>' +
              '<strong class="ayn-blk-mono">' + esc(fmtTipY(s.pts[idx], s)) + '</strong></div>';
          });
          tipEl.innerHTML = rowsHtml;
          tipEl.style.display = 'block';

          const relPx = (px / W) * rect.width;
          const tipW = tipEl.offsetWidth || 120;
          const flipLeft = (relPx + tipW + 14) > rect.width;
          tipEl.style.left = Math.max(4, flipLeft ? (relPx - tipW - 10) : (relPx + 10)) + 'px';
        };

        const hideHover = function () {
          if (hoverG) hoverG.style.display = 'none';
          if (tipEl) tipEl.style.display = 'none';
        };

        if (hitEl) {
          hitEl.addEventListener('mousemove', function (ev) { showAtClientX(ev.clientX); });
          hitEl.addEventListener('mouseleave', hideHover);
          hitEl.addEventListener('touchmove', function (ev) {
            if (ev.touches && ev.touches[0]) showAtClientX(ev.touches[0].clientX);
          }, { passive: true });
          hitEl.addEventListener('touchend', hideHover);
        }
      }
    }

    if (spec.followupPrompt !== false && ctx.onAction) {
      const foot = el('div', 'ayn-blk-footer');
      const right = el('div', 'ayn-blk-footer-right');
      const fBtn = el('button', 'ayn-blk-btn is-sky', spec.followupLabel || tr('followup'));
      fBtn.type = 'button';
      fBtn.addEventListener('click', function () {
        const prompt = (spec.followupPrompt && typeof spec.followupPrompt === 'string')
          ? spec.followupPrompt
          : (spec.title || 'Simulator');
        ctx.onAction('ask_followup', { prompt: prompt, values: Object.assign({}, st.values) }, spec);
      });
      right.appendChild(fBtn);
      foot.appendChild(right);
      card.appendChild(foot);
    }
    recalc();
    return card;
  });

  /* 8. STEPS / TIMELINE (show_ui) */
  register('steps', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const items = Array.isArray(spec.items || spec.steps) ? (spec.items || spec.steps) : [];
    const st = getBlockState(ctx.blockId, { openIdx: 0 });
    card.appendChild(buildHeader(spec, ctx, [
      makeIconBtn(ICONS.copy, tr('copyTip'), function () { copyText(toMarkdownSummary(spec), ctx); })
    ]));
    const list = el('div', 'ayn-blk-steps');
    function paint() {
      list.innerHTML = '';
      items.forEach(function (it, idx) {
        const isOpen = st.openIdx === idx;
        const row = el('div', 'ayn-blk-step' + (isOpen ? ' is-open' : '') + (it.done ? ' is-done' : ''));
        row.appendChild(el('span', 'ayn-blk-step-dot ayn-blk-mono', it.done ? '✓' : String(idx + 1)));
        const btn = el('button', 'ayn-blk-step-btn');
        btn.type = 'button';
        btn.appendChild(el('span', '', it.title || it.label || ''));
        if (it.time || it.meta) btn.appendChild(el('span', 'ayn-blk-sub ayn-blk-mono', it.time || it.meta));
        btn.addEventListener('click', function () {
          st.openIdx = isOpen ? -1 : idx;
          patchBlockState(ctx.blockId, { openIdx: st.openIdx });
          paint();
        });
        row.appendChild(btn);
        if (isOpen && (it.desc || it.detail || it.body)) {
          row.appendChild(el('div', 'ayn-blk-step-body', it.desc || it.detail || it.body));
        }
        list.appendChild(row);
      });
    }
    card.appendChild(list);
    paint();
    return card;
  });

  /* 9. TABS (show_ui container for nested compact blocks) */
  register('tabs', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card' + (ctx.wide ? ' is-wide' : ''));
    const tabs = Array.isArray(spec.tabs) ? spec.tabs : [];
    const st = getBlockState(ctx.blockId, { active: 0 });
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), []));

    const bar = el('div', 'ayn-blk-tab-bar');
    const body = el('div');

    function paint() {
      bar.innerHTML = '';
      tabs.forEach(function (t, idx) {
        const pill = el('button', 'ayn-blk-tab-pill' + (st.active === idx ? ' is-active' : ''), t.label || t.title || ('Tab ' + (idx + 1)));
        pill.type = 'button';
        pill.addEventListener('click', function () {
          st.active = idx;
          patchBlockState(ctx.blockId, { active: idx });
          paint();
        });
        bar.appendChild(pill);
      });
      body.innerHTML = '';
      const cur = tabs[st.active];
      if (!cur) return;
      if (isPlainObj(cur.block)) {
        const subNode = render(cur.block, Object.assign({}, ctx, {
          blockId: ctx.blockId + '_t' + st.active,
          nested: true,
          allowWide: false
        }));
        subNode.style.border = 'none';
        subNode.style.padding = '2px 0 0';
        subNode.style.background = 'transparent';
        body.appendChild(subNode);
      } else if (cur.content) {
        const txt = el('div', 'ayn-blk-sub');
        txt.style.color = 'inherit';
        txt.style.whiteSpace = 'pre-wrap';
        txt.textContent = String(cur.content);
        body.appendChild(txt);
      }
    }
    card.appendChild(bar);
    card.appendChild(body);
    paint();
    return card;
  });

  /* 10. VISUAL (pure SVG: bar | line | donut | flow) */
  register('visual', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card' + (ctx.wide ? ' is-wide' : ''));
    const kind = String(spec.kind || 'bar').toLowerCase();
    const palette = getChartPalette();
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), []));

    const box = el('div', 'ayn-blk-svg-box');
    const readout = el('div', 'ayn-blk-readout ayn-blk-mono', spec.hint || '');
    const data = Array.isArray(spec.data) ? spec.data : [];

    if (kind === 'donut' || kind === 'pie') {
      const total = data.reduce(function (s, d) { return s + (Number(d.value) || 0); }, 0) || 1;
      const r = 50, cx = 74, cy = 66, strokeW = kind === 'pie' ? 50 : 18;
      const circ = 2 * Math.PI * r;
      let off = 0;
      let svg = '<svg viewBox="0 0 148 132">';
      data.forEach(function (d, i) {
        const frac = (Number(d.value) || 0) / total;
        const len = frac * circ;
        const col = palette[i % palette.length];
        svg += '<circle class="ayn-vis-seg" data-idx="' + i + '" cx="' + cx + '" cy="' + cy + '" r="' + (kind === 'pie' ? r / 2 : r) + '" fill="none" stroke="' + col + '" stroke-width="' + strokeW + '" stroke-dasharray="' + len.toFixed(2) + ' ' + circ.toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')" style="cursor:pointer"/>';
        off += len;
      });
      if (kind !== 'pie') {
        svg += '<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ayn-ink, #f1f5f9)">' + esc(formatValue(total, spec.format, spec.unit)) + '</text>';
      }
      svg += '</svg>';
      box.innerHTML = svg;
      const leg = el('div', 'ayn-blk-legend');
      data.forEach(function (d, i) {
        const item = el('span', 'ayn-blk-legend-item');
        item.innerHTML = '<span class="ayn-blk-legend-dot" style="background:' + palette[i % palette.length] + '"></span>' + esc(d.label || '') + ' ' + Math.round(((Number(d.value) || 0) / total) * 100) + '%';
        item.addEventListener('click', function () {
          readout.textContent = (d.label || '') + ': ' + formatValue(Number(d.value) || 0, spec.format, spec.unit) + (d.desc ? ' — ' + d.desc : '');
        });
        leg.appendChild(item);
      });
      box.appendChild(leg);
      box.querySelectorAll('.ayn-vis-seg').forEach(function (seg) {
        seg.addEventListener('click', function () {
          const d = data[Number(seg.dataset.idx)];
          if (d) readout.textContent = (d.label || '') + ': ' + formatValue(Number(d.value) || 0, spec.format, spec.unit) + (d.desc ? ' — ' + d.desc : '');
        });
      });
    } else if (kind === 'flow') {
      const nodes = Array.isArray(spec.nodes) ? spec.nodes : [];
      const edges = Array.isArray(spec.edges) ? spec.edges : [];
      const nCount = Math.max(1, nodes.length);
      const colW = 108, gap = 24, nw = colW - 8, nh = 40;
      const W = nCount * colW + (nCount - 1) * gap + 16;
      const H = 96;
      const pos = {};
      const markerId = 'aynArr_' + esc(ctx.blockId) + '_' + Math.random().toString(36).slice(2, 6);
      let svg = '<svg viewBox="0 0 ' + Math.max(300, W) + ' ' + H + '"><defs><marker id="' + markerId + '" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><polygon points="0 0, 7 3.5, 0 7" fill="var(--ayn-ink-muted, #94a3b8)"/></marker></defs>';
      nodes.forEach(function (nd, i) {
        const x = 8 + i * (colW + gap);
        const y = 26;
        pos[nd.id] = { x: x, y: y, cx: x + nw / 2, cy: y + nh / 2 };
      });
      edges.forEach(function (ed) {
        const a = pos[ed.from], b = pos[ed.to];
        if (!a || !b) return;
        svg += '<line x1="' + (a.x + nw) + '" y1="' + a.cy + '" x2="' + (b.x - 2) + '" y2="' + b.cy + '" stroke="var(--ayn-ink-muted, #94a3b8)" stroke-width="1.5" marker-end="url(#' + markerId + ')"/>';
        if (ed.label) {
          svg += '<text x="' + ((a.x + nw + b.x) / 2) + '" y="' + (a.cy - 6) + '" text-anchor="middle" font-size="9.5" fill="var(--ayn-ink-muted, #94a3b8)">' + esc(ed.label) + '</text>';
        }
      });
      nodes.forEach(function (nd, i) {
        const p = pos[nd.id];
        svg += '<g class="ayn-vis-node" data-idx="' + i + '" style="cursor:pointer">' +
          '<rect x="' + p.x + '" y="' + p.y + '" width="' + nw + '" height="' + nh + '" rx="9" fill="var(--ayn-surface-solid, #101822)" stroke="var(--accent-border, rgba(52,211,153,0.45))" stroke-width="1.2"/>' +
          '<text x="' + p.cx + '" y="' + (p.cy + 4) + '" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ayn-ink, #f1f5f9)">' + esc(String(nd.label || nd.id).slice(0, 10)) + '</text>' +
          '</g>';
      });
      svg += '</svg>';
      box.innerHTML = svg;
      if (nodes[0]) readout.textContent = (nodes[0].label || '') + (nodes[0].desc ? ': ' + nodes[0].desc : '');
      box.querySelectorAll('.ayn-vis-node').forEach(function (g) {
        g.addEventListener('click', function () {
          const nd = nodes[Number(g.dataset.idx)];
          if (nd) readout.textContent = (nd.label || nd.id) + (nd.desc ? ': ' + nd.desc : '');
        });
      });
    } else if (kind === 'line') {
      const maxY = Math.max.apply(null, [1].concat(data.map(function (d) { return Number(d.value) || 0; })));
      const W = 400, H = ctx.wide ? 210 : 142, PL = 18, PR = 18, PT = 14, PB = 24;
      const cw = W - PL - PR, ch = H - PT - PB;
      const sx = function (i) { return PL + (data.length <= 1 ? cw / 2 : (i / (data.length - 1)) * cw); };
      const sy = function (v) { return PT + ch - (v / maxY) * ch; };
      const path = data.map(function (d, i) { return (i === 0 ? 'M' : 'L') + sx(i).toFixed(1) + ',' + sy(Number(d.value) || 0).toFixed(1); }).join(' ');
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '">';
      if (path) svg += '<path d="' + path + ' L' + sx(data.length - 1).toFixed(1) + ',' + (PT + ch) + ' L' + sx(0).toFixed(1) + ',' + (PT + ch) + ' Z" fill="' + palette[0] + '" fill-opacity="0.14"/>';
      svg += '<path d="' + path + '" fill="none" stroke="' + palette[0] + '" stroke-width="2" stroke-linejoin="round"/>';
      data.forEach(function (d, i) {
        const cx = sx(i), cy = sy(Number(d.value) || 0);
        svg += '<circle class="ayn-vis-pt" data-idx="' + i + '" cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.5" fill="var(--ayn-surface-solid, #101822)" stroke="' + palette[0] + '" stroke-width="2" style="cursor:pointer"/>';
        svg += '<text x="' + cx.toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" fill="var(--ayn-ink-muted, #94a3b8)">' + esc(String(d.label || '').slice(0, 6)) + '</text>';
      });
      svg += '</svg>';
      box.innerHTML = svg;
      box.querySelectorAll('.ayn-vis-pt').forEach(function (pt) {
        pt.addEventListener('click', function () {
          const d = data[Number(pt.dataset.idx)];
          if (d) readout.textContent = (d.label || '') + ': ' + formatValue(Number(d.value) || 0, spec.format, spec.unit);
        });
      });
    } else {
      // bar
      const maxY = Math.max.apply(null, [1].concat(data.map(function (d) { return Number(d.value) || 0; })));
      const W = 400, H = ctx.wide ? 210 : 142, PL = 12, PR = 12, PT = 14, PB = 24;
      const cw = W - PL - PR, ch = H - PT - PB;
      const slot = cw / Math.max(1, data.length);
      const bw = Math.min(34, slot * 0.58);
      let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '">';
      data.forEach(function (d, i) {
        const val = Number(d.value) || 0;
        const bh = (val / maxY) * ch;
        const x = PL + i * slot + (slot - bw) / 2;
        const y = PT + ch - bh;
        svg += '<rect class="ayn-vis-bar" data-idx="' + i + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(2, bh).toFixed(1) + '" rx="5" fill="' + palette[i % 2] + '" fill-opacity="0.88" style="cursor:pointer"/>';
        svg += '<text x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10" fill="var(--ayn-ink-muted, #94a3b8)">' + esc(String(d.label || '').slice(0, 6)) + '</text>';
      });
      svg += '</svg>';
      box.innerHTML = svg;
      box.querySelectorAll('.ayn-vis-bar').forEach(function (br) {
        br.addEventListener('click', function () {
          const d = data[Number(br.dataset.idx)];
          if (d) readout.textContent = (d.label || '') + ': ' + formatValue(Number(d.value) || 0, spec.format, spec.unit);
        });
      });
    }

    card.appendChild(box);
    if (!readout.textContent && data.length && kind !== 'flow') {
      readout.textContent = data[0].label + ': ' + formatValue(Number(data[0].value) || 0, spec.format, spec.unit);
    }
    card.appendChild(readout);
    return card;
  });

  /* 11. DIFF (show_ui for writing/code edits) */
  function computeLineDiff(beforeStr, afterStr) {
    const a = String(beforeStr || '').split('\n');
    const b = String(afterStr || '').split('\n');
    const out = [];
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        out.push({ kind: 'eq', text: a[i] });
        i++; j++;
      } else {
        out.push({ kind: 'del', text: a[i] });
        out.push({ kind: 'add', text: b[j] });
        i++; j++;
      }
    }
    while (i < a.length) out.push({ kind: 'del', text: a[i++] });
    while (j < b.length) out.push({ kind: 'add', text: b[j++] });
    return out;
  }

  register('diff', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card' + (ctx.wide ? ' is-wide' : ''));
    const st = getBlockState(ctx.blockId, { status: 'pending' });
    const badge = st.status !== 'pending'
      ? [el('span', 'ayn-blk-badge ' + (st.status === 'accepted' ? 'is-success' : 'is-neutral'), st.status === 'accepted' ? tr('accepted') : tr('dismiss'))]
      : [];
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), badge));

    const lines = computeLineDiff(spec.before, spec.after);
    const box = el('div', 'ayn-blk-diff-box');
    lines.forEach(function (ln) {
      const cls = ln.kind === 'add' ? 'is-add' : (ln.kind === 'del' ? 'is-del' : '');
      const sign = ln.kind === 'add' ? '+' : (ln.kind === 'del' ? '-' : ' ');
      const row = el('div', 'ayn-blk-diff-line ' + cls);
      row.appendChild(el('span', 'ayn-blk-diff-sign', sign));
      row.appendChild(el('span', '', ln.text || ' '));
      box.appendChild(row);
    });
    card.appendChild(box);

    if (st.status === 'pending') {
      const foot = el('div', 'ayn-blk-footer');
      const right = el('div', 'ayn-blk-footer-right');
      const copyBtn = el('button', 'ayn-blk-btn', tr('copyNew'));
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', function () { copyText(spec.after || '', ctx); });

      const disBtn = el('button', 'ayn-blk-btn', tr('dismiss'));
      disBtn.type = 'button';
      disBtn.addEventListener('click', function () {
        patchBlockState(ctx.blockId, { status: 'dismissed' });
        card.replaceWith(render(spec, ctx));
      });

      const okBtn = el('button', 'ayn-blk-btn is-primary', tr('acceptDiff'));
      okBtn.type = 'button';
      okBtn.addEventListener('click', function () {
        patchBlockState(ctx.blockId, { status: 'accepted' });
        if (typeof ctx.onAction === 'function') ctx.onAction('diff_accept', { before: spec.before, after: spec.after }, spec);
        else copyText(spec.after || '', ctx);
        card.replaceWith(render(spec, ctx));
      });
      right.appendChild(copyBtn);
      right.appendChild(disBtn);
      right.appendChild(okBtn);
      foot.appendChild(right);
      card.appendChild(foot);
    }
    return card;
  });

  /* 12. FLASHCARD (show_ui learning) */
  register('flashcard', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const cards = Array.isArray(spec.cards) ? spec.cards : [];
    const st = getBlockState(ctx.blockId, { idx: 0, flipped: false, mastered: {} });
    const statBadge = el('span', 'ayn-blk-badge is-neutral ayn-blk-mono', '');
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), [statBadge]));

    const faceBtn = el('button', 'ayn-blk-flash');
    faceBtn.type = 'button';
    const foot = el('div', 'ayn-blk-footer');
    card.appendChild(faceBtn);
    card.appendChild(foot);

    function paint() {
      const mCount = Object.keys(st.mastered).filter(function (k) { return st.mastered[k]; }).length;
      statBadge.textContent = (Math.min(st.idx + 1, Math.max(1, cards.length))) + '/' + cards.length + ' · ✓' + mCount;
      const cur = cards[st.idx] || { front: '', back: '' };
      faceBtn.classList.toggle('is-back', !!st.flipped);
      faceBtn.innerHTML = '';
      faceBtn.appendChild(el('span', 'ayn-blk-kicker', st.flipped ? tr('back') : tr('front')));
      faceBtn.appendChild(el('div', 'ayn-blk-flash-text', st.flipped ? cur.back : cur.front));
      if (!st.flipped) faceBtn.appendChild(el('span', 'ayn-blk-sub', tr('tapFlip')));

      foot.innerHTML = '';
      const left = el('div');
      left.style.display = 'inline-flex';
      left.style.gap = '6px';
      const prevBtn = el('button', 'ayn-blk-btn', tr('prev'));
      prevBtn.type = 'button';
      prevBtn.disabled = st.idx <= 0;
      prevBtn.addEventListener('click', function () {
        st.idx = Math.max(0, st.idx - 1); st.flipped = false;
        patchBlockState(ctx.blockId, { idx: st.idx, flipped: false }); paint();
      });
      const nextBtn = el('button', 'ayn-blk-btn', tr('next'));
      nextBtn.type = 'button';
      nextBtn.disabled = st.idx >= cards.length - 1;
      nextBtn.addEventListener('click', function () {
        st.idx = Math.min(cards.length - 1, st.idx + 1); st.flipped = false;
        patchBlockState(ctx.blockId, { idx: st.idx, flipped: false }); paint();
      });
      left.appendChild(prevBtn);
      left.appendChild(nextBtn);

      const right = el('div', 'ayn-blk-footer-right');
      const revBtn = el('button', 'ayn-blk-btn', tr('reviewAgain'));
      revBtn.type = 'button';
      revBtn.addEventListener('click', function () {
        st.mastered[st.idx] = false;
        if (st.idx < cards.length - 1) st.idx++;
        st.flipped = false;
        patchBlockState(ctx.blockId, { idx: st.idx, flipped: false, mastered: st.mastered });
        paint();
      });
      const mastBtn = el('button', 'ayn-blk-btn is-primary', tr('mastered'));
      mastBtn.type = 'button';
      mastBtn.addEventListener('click', function () {
        st.mastered[st.idx] = true;
        if (st.idx < cards.length - 1) st.idx++;
        st.flipped = false;
        patchBlockState(ctx.blockId, { idx: st.idx, flipped: false, mastered: st.mastered });
        paint();
      });
      right.appendChild(revBtn);
      right.appendChild(mastBtn);
      foot.appendChild(left);
      foot.appendChild(right);
    }

    faceBtn.addEventListener('click', function () {
      st.flipped = !st.flipped;
      patchBlockState(ctx.blockId, { flipped: st.flipped });
      paint();
    });
    paint();
    return card;
  });

  /* 13. QUIZ (show_ui learning self-check) */
  register('quiz', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    const qs = Array.isArray(spec.questions) ? spec.questions : [];
    const st = getBlockState(ctx.blockId, { idx: 0, answers: {}, done: false });
    const badge = el('span', 'ayn-blk-badge is-neutral ayn-blk-mono', '');
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: true }), [badge]));
    const body = el('div');
    body.style.display = 'flex';
    body.style.flexDirection = 'column';
    body.style.gap = '7px';
    card.appendChild(body);

    function paint() {
      body.innerHTML = '';
      if (!qs.length) return;
      if (st.done) {
        let score = 0;
        qs.forEach(function (q, i) { if (st.answers[i] === q.answer) score++; });
        badge.textContent = score + '/' + qs.length;
        const sum = el('div', 'ayn-blk-metric-cell');
        sum.style.alignItems = 'center';
        sum.style.padding = '16px';
        sum.appendChild(el('div', 'ayn-blk-kicker', tr('scoreLbl')));
        sum.appendChild(el('div', 'ayn-blk-metric-val ayn-blk-mono', score + ' / ' + qs.length));
        const reBtn = el('button', 'ayn-blk-btn is-primary', tr('restart'));
        reBtn.type = 'button';
        reBtn.style.marginTop = '8px';
        reBtn.addEventListener('click', function () {
          st.idx = 0; st.answers = {}; st.done = false;
          patchBlockState(ctx.blockId, { idx: 0, answers: {}, done: false }); paint();
        });
        sum.appendChild(reBtn);
        body.appendChild(sum);
        return;
      }

      const q = qs[st.idx];
      badge.textContent = (st.idx + 1) + '/' + qs.length;
      body.appendChild(el('div', 'ayn-blk-choice-label', q.q || q.question || ''));
      const chosen = st.answers[st.idx];
      const answered = chosen !== undefined;

      (q.options || []).forEach(function (opt, oi) {
        let cls = 'ayn-blk-quiz-opt';
        if (answered) {
          if (oi === q.answer) cls += ' is-right';
          else if (oi === chosen) cls += ' is-wrong';
        }
        const b = el('button', cls);
        b.type = 'button';
        b.disabled = answered;
        b.appendChild(el('span', 'ayn-blk-mono', String.fromCharCode(65 + oi) + '.'));
        b.appendChild(el('span', '', opt));
        b.addEventListener('click', function () {
          st.answers[st.idx] = oi;
          patchBlockState(ctx.blockId, { answers: st.answers });
          paint();
        });
        body.appendChild(b);
      });

      if (answered) {
        const exp = el('div', 'ayn-blk-summary-box');
        exp.textContent = (chosen === q.answer ? tr('rightAns') : tr('wrongAns')) + (q.explain ? ' — ' + q.explain : '');
        body.appendChild(exp);
        const foot = el('div', 'ayn-blk-footer');
        const right = el('div', 'ayn-blk-footer-right');
        const isLast = st.idx >= qs.length - 1;
        const nxt = el('button', 'ayn-blk-btn is-primary', isLast ? tr('finishQuiz') : tr('nextQ'));
        nxt.type = 'button';
        nxt.addEventListener('click', function () {
          if (isLast) st.done = true; else st.idx++;
          patchBlockState(ctx.blockId, { idx: st.idx, done: st.done });
          paint();
        });
        right.appendChild(nxt);
        foot.appendChild(right);
        body.appendChild(foot);
      }
    }
    paint();
    return card;
  });

  /* 14. SANDBOX (gated OFF by default — no iframe created while disabled) */
  register('sandbox', function (spec, ctx) {
    const card = el('div', 'ayn-blk-card');
    if (!isSandboxAllowed(ctx)) {
      if (typeof Logger !== 'undefined' && Logger.warn) {
        Logger.warn('blocks', 'Blocked sandbox block render while enableSandbox=false', { title: spec.title || '' });
      }
      card.appendChild(buildHeader({ title: spec.title || tr('sandboxOffTitle'), kicker: 'SANDBOX · DISABLED' }, ctx, []));
      const fb = el('div', 'ayn-blk-sandbox-disabled');
      fb.appendChild(el('div', '', tr('sandboxOffDesc')));
      if (spec.html || spec.code) {
        const det = el('details');
        det.appendChild(el('summary', '', tr('viewRaw')));
        det.appendChild(el('pre', 'ayn-blk-mono', String(spec.html || spec.code || '').slice(0, 4000)));
        fb.appendChild(det);
      }
      card.appendChild(fb);
      return card;
    }

    // Active path (only executed when developer explicitly flips enableSandbox = true)
    card.appendChild(buildHeader(spec, Object.assign({}, ctx, { allowWide: !ctx.wide }), []));
    const frame = document.createElement('iframe');
    frame.className = 'ayn-blk-sandbox-frame';
    frame.setAttribute('sandbox', 'allow-scripts'); // NEVER add allow-same-origin
    if (ctx.wide) {
      const wideH = Math.min(760, Math.max(480, Math.round((globalScope.innerHeight || 720) * 0.72)));
      frame.style.height = wideH + 'px';
    } else {
      frame.style.height = Math.min(480, Math.max(140, Number(spec.height) || 240)) + 'px';
    }
    const cs = globalScope.getComputedStyle ? getComputedStyle(document.documentElement) : null;
    const gv = function (k, d) { return cs ? (cs.getPropertyValue(k).trim() || d) : d; };
    let rawHtml = String(spec.html || spec.code || spec.content || spec.body || '').trim();
    if (/<!doctype|<html[\s>]/i.test(rawHtml)) {
      const headMatch = rawHtml.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
      const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
      const headStyles = headMatch ? (headMatch[1].match(/<style[^>]*>[\s\S]*?<\/style>/gi) || []).join('') : '';
      if (bodyMatch) rawHtml = headStyles + bodyMatch[1];
    }
    if (spec.css && typeof spec.css === 'string') {
      rawHtml = '<style>' + spec.css + '</style>' + rawHtml;
    }
    if (spec.js && typeof spec.js === 'string') {
      rawHtml += '<script>' + spec.js + '<\/script>';
    }
    const bridgeScript = '<script>window.HostBridge={emit:function(a,p){window.parent.postMessage({source:"ayn-blk-sandbox",action:a,payload:p},"*");}};<\/script>';
    const docHtml = '<!doctype html><html><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; style-src \'unsafe-inline\';">' +
      '<style>:root{--bg:' + gv('--ayn-bg', '#0b1118') + ';--ink:' + gv('--ayn-ink', '#f1f5f9') + ';--accent:' + gv('--ayn-accent', '#34d399') + ';--border:' + gv('--ayn-border', 'rgba(255,255,255,0.12)') + ';}' +
      '*{box-sizing:border-box}html,body{width:100%;height:100%;margin:0;padding:0;overflow:hidden;background:transparent;color:var(--ink);font-family:system-ui,sans-serif;}</style>' +
      '</head><body>' + bridgeScript + rawHtml +
      '</body></html>';
    frame.srcdoc = docHtml;
    const msgHandler = function (ev) {
      if (!frame.isConnected) { window.removeEventListener('message', msgHandler); return; }
      if (ev.source !== frame.contentWindow) return;
      if (ev.data && ev.data.source === 'ayn-blk-sandbox' && typeof ctx.onAction === 'function') {
        ctx.onAction('sandbox_emit', { action: ev.data.action, payload: ev.data.payload }, spec);
      }
    };
    window.addEventListener('message', msgHandler);
    card.appendChild(frame);
    return card;
  });

  /* -------------------- Public API -------------------- */
  function render(spec, opts) {
    const safeSpec = isPlainObj(spec) ? spec : { type: 'metric', items: [] };
    const type = String(safeSpec.type || '').toLowerCase();
    const ctx = Object.assign({
      blockId: safeSpec.id || (opts && opts.blockId) || hashId(safeSpec),
      wide: false,
      allowWide: false,
      resolved: null,
      skipped: false,
      onSubmit: null,
      onAction: null,
      onToast: null
    }, opts || {});
    const handler = REGISTRY[type];
    if (!handler) {
      const fb = el('div', 'ayn-blk-card');
      fb.appendChild(el('div', 'ayn-blk-sub', 'Unsupported block type: ' + type));
      return fb;
    }
    try {
      return handler(safeSpec, ctx);
    } catch (err) {
      const fb = el('div', 'ayn-blk-card');
      fb.appendChild(el('div', 'ayn-blk-sub', 'Block render error: ' + (err && err.message ? err.message : String(err))));
      return fb;
    }
  }

  function renderPendingPlaceholder(label) {
    const wrap = el('div', 'ayn-blk-typing');
    wrap.innerHTML = '<span class="ayn-blk-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
      (label ? '<span>' + esc(label) + '</span>' : '');
    return wrap;
  }

  function toMarkdownSummary(spec, stateOverride) {
    if (!isPlainObj(spec)) return '';
    const t = String(spec.type || '').toLowerCase();
    const st = stateOverride || (spec.id ? loadStateMap()[spec.id] : null) || {};
    const lines = [];
    if (spec.title) lines.push('### ' + spec.title);
    if (t === 'checklist') {
      (spec.items || []).forEach(function (it, i) {
        const key = String(it.id !== undefined ? it.id : i);
        const done = st.checked ? !!st.checked[key] : !!it.done;
        lines.push('- [' + (done ? 'x' : ' ') + '] ' + (it.label || it.text || ''));
      });
    } else if (t === 'choice') {
      (spec.items || spec.options || []).forEach(function (it, i) {
        const v = String(it.id !== undefined ? it.id : i);
        const sel = Array.isArray(st.selected) && st.selected.indexOf(v) >= 0;
        lines.push('- ' + (sel ? '**[✓] ' + it.label + '**' : it.label));
      });
      if (st.custom) lines.push('> ' + st.custom);
    } else if (t === 'metric') {
      (spec.items || spec.metrics || []).forEach(function (m) {
        lines.push('- **' + m.label + '**: ' + formatValue(m.value, m.format, m.unit) + (m.delta ? ' (' + m.delta + ')' : ''));
      });
    } else if (t === 'table') {
      const cols = (spec.columns || []).map(function (c) { return isPlainObj(c) ? (c.label || c.key) : String(c); });
      lines.push('| ' + cols.join(' | ') + ' |');
      lines.push('| ' + cols.map(function () { return '---'; }).join(' | ') + ' |');
      (spec.rows || []).forEach(function (r) {
        const vals = cols.map(function (c, ci) {
          if (Array.isArray(r)) return r[ci] !== undefined ? r[ci] : '';
          const ck = isPlainObj(spec.columns[ci]) ? (spec.columns[ci].key || c) : c;
          return r[ck] !== undefined ? r[ck] : '';
        });
        lines.push('| ' + vals.join(' | ') + ' |');
      });
    } else if (t === 'simulator') {
      const vals = st.values || {};
      (spec.params || []).forEach(function (p) {
        const v = vals[p.name] !== undefined ? vals[p.name] : p.value;
        lines.push('- ' + (p.label || p.name) + ': ' + formatValue(v, p.format, p.unit));
      });
    } else if (t === 'steps') {
      (spec.items || spec.steps || []).forEach(function (it, i) {
        lines.push((i + 1) + '. **' + (it.title || '') + '** ' + (it.desc || ''));
      });
    } else if (t === 'confirm') {
      (spec.fields || spec.details || []).forEach(function (f) {
        lines.push('- ' + (f.label || f.key) + ': ' + (f.value || ''));
      });
    } else if (t === 'diff') {
      lines.push('```diff');
      computeLineDiff(spec.before, spec.after).forEach(function (ln) {
        lines.push((ln.kind === 'add' ? '+' : (ln.kind === 'del' ? '-' : ' ')) + ln.text);
      });
      lines.push('```');
    } else if (t === 'form') {
      (spec.fields || []).forEach(function (f) {
        lines.push('- ' + (f.label || f.name) + ': ' + (st.values && st.values[f.name] !== undefined ? st.values[f.name] : (f.default || '')));
      });
    } else if (t === 'visual') {
      (spec.data || []).forEach(function (d) {
        lines.push('- ' + (d.label || '') + ': ' + formatValue(d.value, spec.format, spec.unit));
      });
      (spec.nodes || []).forEach(function (nd) {
        lines.push('- **' + (nd.label || nd.id) + '**' + (nd.desc ? ': ' + nd.desc : ''));
      });
    } else if (t === 'tabs') {
      (spec.tabs || []).forEach(function (tb) {
        lines.push('#### ' + (tb.label || tb.title || 'Tab'));
        if (isPlainObj(tb.block)) lines.push(toMarkdownSummary(tb.block));
        else if (tb.content) lines.push(String(tb.content));
      });
    } else if (t === 'flashcard') {
      (spec.cards || []).forEach(function (c, i) {
        lines.push((i + 1) + '. **' + (c.front || '') + '** — ' + (c.back || ''));
      });
    } else if (t === 'quiz') {
      (spec.questions || []).forEach(function (q, i) {
        lines.push((i + 1) + '. ' + (q.q || q.question || ''));
      });
    } else if (t === 'sandbox') {
      lines.push('*(Sandbox view)*');
    }
    return lines.join('\n');
  }

  function getVoiceSummary(spec, assistantText) {
    const cleanText = String(assistantText || '').trim();
    if (cleanText) return cleanText.replace(/[`#*_>]+/g, '').slice(0, 120);
    if (!isPlainObj(spec)) return '';
    return String(spec.title || '').slice(0, 60);
  }

  globalScope.AyuniBlocks = {
    version: '1.0.0',
    register: register,
    render: render,
    renderPendingPlaceholder: renderPendingPlaceholder,
    openWideModal: openWideModal,
    closeWideModal: closeWideModal,
    toMarkdownSummary: toMarkdownSummary,
    getVoiceSummary: getVoiceSummary,
    evalFormula: evalFormula,
    getBlockState: getBlockState,
    patchBlockState: patchBlockState,
    getRegisteredTypes: function () { return Object.keys(REGISTRY); },
    clearAllState: function () {
      stateCache = {};
      try { if (globalScope.localStorage) globalScope.localStorage.removeItem(STORAGE_KEY); } catch (_) {}
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
