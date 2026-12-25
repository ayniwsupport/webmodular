'use strict';

/* ============================================================================
 * Ayuni Blocks Tool Calling Registry (js/services/blocks-tools.js)
 * - Registers 2 compact UI tools compatible with js/services/tool-protocol.js:
 *     1) ask_ui  (mode: 'suspend') — choice | form | confirm
 *     2) show_ui (mode: 'direct')  — metric | checklist | table | simulator |
 *                                    steps | tabs | visual | diff | flashcard | quiz
 * - Sandbox invocation is TEMPORARILY HIDDEN by default (enableSandbox: false):
 *   omitted from JSON Schema enum, tool description, and System Prompt addendum.
 * ============================================================================ */
(function initAyuniBlockTools(globalScope) {
  const DEFAULT_CONFIG = {
    enableBlocks: true,
    enableSandbox: false // Keep false to hide sandbox tool invocations completely
  };

  function getConfig() {
    const ext = isObj(globalScope.AYUNI_BLOCKS_CONFIG) ? globalScope.AYUNI_BLOCKS_CONFIG : {};
    return Object.assign({}, DEFAULT_CONFIG, ext);
  }

  function isObj(x) {
    return !!x && typeof x === 'object' && !Array.isArray(x);
  }

  function isBlocksEnabled() {
    return !!getConfig().enableBlocks;
  }

  function isSandboxEnabled() {
    if (getConfig().enableSandbox === true) return true;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ayn_dev_sandbox') === '1') {
        return true;
      }
    } catch (_) {}
    return false;
  }

  function setSandboxEnabled(enabled) {
    if (!isObj(globalScope.AYUNI_BLOCKS_CONFIG)) globalScope.AYUNI_BLOCKS_CONFIG = {};
    globalScope.AYUNI_BLOCKS_CONFIG.enableSandbox = !!enabled;
    try {
      if (typeof sessionStorage !== 'undefined') {
        if (enabled) sessionStorage.setItem('ayn_dev_sandbox', '1');
        else sessionStorage.removeItem('ayn_dev_sandbox');
      }
    } catch (_) {}
  }

  const ASK_TYPES = ['choice', 'form', 'confirm'];
  const SHOW_TYPES_CORE = [
    'metric', 'checklist', 'table', 'simulator', 'steps',
    'tabs', 'visual', 'diff', 'flashcard', 'quiz'
  ];

  function getAllowedShowTypes() {
    const list = SHOW_TYPES_CORE.slice();
    if (isSandboxEnabled()) list.push('sandbox');
    return list;
  }

  function getSystemPromptAddendum() {
    if (!isBlocksEnabled()) return '';
    const lines = [
      'Interactive UI Blocks (Primary Channel: ```ayn-ui JSON fence):',
      '- Do NOT call tools to render UI. Keep native tools strictly for real actions/data (schedule, memo, bookmark, search, realtime, background task, session).',
      '- Users speak naturally and will NOT explicitly ask for UI. Proactively include ONE fenced ```ayn-ui JSON block in your reply whenever an interactive widget beats static Markdown:',
      '  • simulator: ANY calculation or what-if with tunable numbers (monthly savings, compound interest, mortgage, budget, pricing, calories) -> sliders + live formula + chart.',
      '    Format example: ```ayn-ui\n{"type":"simulator","title":"定投复利试算","params":[{"name":"m","label":"每月存入","min":500,"max":20000,"step":500,"value":3000,"format":"currency"},{"name":"r","label":"年化收益","min":1,"max":15,"step":0.5,"value":5,"format":"pct_raw"},{"name":"y","label":"年限","min":1,"max":30,"step":1,"value":15,"unit":"年"}],"outputs":[{"label":"累计本金","expr":"m*12*y","format":"currency"},{"label":"最终总额","expr":"fv(r/100/12,y*12,m,0)","format":"currency","highlight":true}],"chart":{"xVar":"yr","from":1,"to":"y","lines":[{"name":"本金","expr":"m*12*yr"},{"name":"总额","expr":"fv(r/100/12,yr*12,m,0)"}]}}\n```',
      '  • table: comparing 3+ products, frameworks, or options. Example: ```ayn-ui\n{"type":"table","title":"方案对比","columns":["方案","优点","适合场景"],"rows":[["A","轻量","快速上线"],["B","生态全","中大型项目"]]}\n```',
      '  • checklist: packing lists, prep checklists, study plans, or tickable action items. Example: ```ayn-ui\n{"type":"checklist","title":"练习清单","items":[{"id":"1","label":"Day 1-2 熟悉剪辑与导出"},{"id":"2","label":"Day 3-4 自动字幕与校对"}]}\n```',
      '  • tabs: multi-day itineraries (2+ days) or multi-section briefings. Example: ```ayn-ui\n{"type":"tabs","title":"3天行程","tabs":[{"label":"Day 1","content":"上午...\n下午..."},{"label":"Day 2","content":"..."}]}\n```',
      '  • steps: tutorials, setup guides, or timelines.',
      '  • visual: workflow/architecture diagrams (kind="flow") or charts (bar/line/donut).',
      '  • diff: polishing/rewriting user text or code.',
      '  • flashcard / quiz: reviewing concepts or testing knowledge.',
      '  • metric: 2-4 key KPIs or live quote summaries.',
      '  • choice / form / confirm: when a broad or open-ended request (e.g. learning a new skill, narrowing preferences) benefits from 2-4 clickable options instead of a wall of text.',
      '    Choice example: ```ayn-ui\n{"type":"choice","title":"你想先从哪个方向开始？","options":[{"id":"phone","label":"手机随手拍","desc":"构图与光线入门"},{"id":"camera","label":"相机系统学习","desc":"曝光三要素与镜头"}],"allowCustom":true}\n```',
      '- Keep plain Markdown ONLY for greetings, casual chat, emotional talk, or brief factual Q&A.',
      '- STRICT RULE: Write ONLY a brief 1-sentence natural lead-in OUTSIDE the fence, then IMMEDIATELY output the ```ayn-ui block. NEVER write out the full checklist/table/plan in plain Markdown first, and NEVER say "下面这份清单/卡片" without actually emitting the ```ayn-ui JSON fence. Never put CSS/colors/font sizes inside JSON.',
      '- Simulator safe math built-ins: fv, pv, pmt, nper, effective_apr, round, clamp, min, max, abs, pow, sqrt, sum, avg, if.'
    ];
    if (isSandboxEnabled()) {
      lines.push(
        '- Sandbox Block (RAW HTML fence — NO JSON escaping): For custom Canvas/HTML animations, physics demos, calculators, or interactive mini-apps that preset blocks cannot express, output ONE ```ayn-sandbox fenced block:',
        '    ```ayn-sandbox title="标题" height=280',
        '    <canvas id="c" style="width:100%;height:100%;display:block;background:#0b1118"></canvas>',
        '    <script>/* concise self-contained vanilla JS, no external CDN/fetch */</script>',
        '    ```',
        '  • Write plain HTML/CSS/JS directly inside ```ayn-sandbox (do NOT wrap sandbox code inside JSON).'
      );
    }
    return lines.join('\n');
  }

  function getAskUiEntry() {
    return {
      name: 'ask_ui',
      mode: 'suspend', // Pauses LLM generation until user submits -> returns tool_result
      islandRecord: 'none',
      category: 'ui',
      isEnabled: function () { return isBlocksEnabled(); },
      getSpec: function () {
        return {
          name: 'ask_ui',
          description: 'Display a compact interactive card to collect a user decision, form input, or confirmation before proceeding. Pauses the turn until the user submits or skips. Types: "choice" (single/multi option cards), "form" (2-6 compact fields), "confirm" (preview & confirm before writing schedule/bookmark/memo or sending).',
          parameters: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: ASK_TYPES.slice(),
                description: 'Card type: choice | form | confirm.'
              },
              title: { type: 'string', description: 'Concise card title.' },
              subtitle: { type: 'string', description: 'Optional 1-line helper text.' },
              multi: { type: 'boolean', description: 'For choice: allow multiple selections.' },
              allowCustom: { type: 'boolean', description: 'For choice: include an optional free-text input.' },
              items: {
                type: 'array',
                description: 'For choice: array of { id, label, desc? }.',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    label: { type: 'string' },
                    desc: { type: 'string' }
                  },
                  required: ['id', 'label']
                }
              },
              fields: {
                type: 'array',
                description: 'For form: [{ name, label, type(text|number|select|date|toggle), default?, options?, placeholder? }]. For confirm: [{ label, value }].',
                items: { type: 'object' }
              },
              action: { type: 'string', description: 'For confirm: schedule_add | bookmark_add | memo_add | custom.' },
              payload: { type: 'object', description: 'For confirm: structured payload passed to local store upon confirm.' },
              danger: { type: 'boolean', description: 'For confirm: highlight button in rose for destructive action.' }
            },
            required: ['type', 'title']
          }
        };
      },
      execute: async function (args, ctx) {
        const spec = Object.assign({ id: (ctx && ctx.toolCallId) || ('ui_ask_' + Date.now()) }, args || {});
        if (ASK_TYPES.indexOf(String(spec.type || '').toLowerCase()) < 0) {
          return { ok: false, error: 'Invalid ask_ui type: ' + spec.type };
        }
        return {
          ok: true,
          suspended: true,
          kind: 'ask_ui',
          spec: spec,
          markdownFallback: (globalScope.AyuniBlocks && AyuniBlocks.toMarkdownSummary(spec)) || spec.title || ''
        };
      }
    };
  }

  function getShowUiEntry() {
    return {
      name: 'show_ui',
      mode: 'direct', // Renders immediately in bubble, no extra LLM roundtrip
      islandRecord: 'none',
      category: 'ui',
      isEnabled: function () { return isBlocksEnabled(); },
      getSpec: function () {
        const allowedTypes = getAllowedShowTypes();
        const descExtra = isSandboxEnabled()
          ? ' Use "sandbox" strictly as a last resort for custom canvas animations.'
          : '';
        return {
          name: 'show_ui',
          description: 'Render a lightweight local interactive widget inside the chat bubble (no extra LLM roundtrip, inherits host Dark/Mono theme). Types: ' + allowedTypes.join(', ') + '.' + descExtra,
          parameters: {
            type: 'object',
            properties: {
              type: {
                type: 'string',
                enum: allowedTypes,
                description: 'Preset widget type.'
              },
              title: { type: 'string', description: 'Concise card title.' },
              subtitle: { type: 'string', description: 'Optional 1-line subtitle.' },
              kicker: { type: 'string', description: 'Optional short uppercase label.' },
              items: {
                type: 'array',
                description: 'For metric: [{ label, value, format?, unit?, delta?, tone? }]. For checklist: [{ id?, label, done?, tag? }]. For steps: [{ title, desc, time?, done? }].',
                items: { type: 'object' }
              },
              columns: { type: 'array', description: 'For table: column headers array.' },
              rows: { type: 'array', description: 'For table: 2D array of row values.' },
              highlightCol: { type: 'number', description: 'For table: 0-based column index to emphasize.' },
              params: { type: 'array', description: 'For simulator: [{ name, label, min, max, step, value, unit?, format? }].' },
              outputs: { type: 'array', description: 'For simulator: [{ label, expr, format?, unit?, highlight? }].' },
              chart: { type: 'object', description: 'For simulator: { xVar, from, to, lines: [{ name, expr }] }.' },
              tabs: { type: 'array', description: 'For tabs: [{ label, block? | content? }].' },
              kind: { type: 'string', description: 'For visual: bar | line | donut | pie | flow.' },
              data: { type: 'array', description: 'For visual (bar/line/donut/pie): [{ label, value, desc? }].' },
              nodes: { type: 'array', description: 'For visual (flow): [{ id, label, desc? }].' },
              edges: { type: 'array', description: 'For visual (flow): [{ from, to, label? }].' },
              unit: { type: 'string' },
              format: { type: 'string', description: 'currency | currency2 | percent | pct_raw | int.' },
              before: { type: 'string', description: 'For diff: original text/code.' },
              after: { type: 'string', description: 'For diff: revised text/code.' },
              cards: { type: 'array', description: 'For flashcard: [{ front, back }].' },
              questions: { type: 'array', description: 'For quiz: [{ q, options, answer(0-based), explain? }].' }
            },
            required: ['type', 'title']
          }
        };
      },
      execute: async function (args, ctx) {
        const type = String((args && args.type) || '').toLowerCase();
        const allowed = getAllowedShowTypes();
        if (allowed.indexOf(type) < 0) {
          // Silently block sandbox (or unknown types) when disabled
          return {
            ok: false,
            blocked: type === 'sandbox',
            reason: type === 'sandbox' ? 'sandbox_disabled' : 'unsupported_type',
            markdownFallback: (args && args.title) ? ('**' + args.title + '**') : ''
          };
        }
        const spec = Object.assign({ id: (ctx && ctx.toolCallId) || ('ui_show_' + Date.now()) }, args || {});
        return {
          ok: true,
          kind: 'show_ui',
          spec: spec,
          markdownFallback: (globalScope.AyuniBlocks && AyuniBlocks.toMarkdownSummary(spec)) || spec.title || ''
        };
      }
    };
  }

  function getToolEntries() {
    // UI blocks now use the primary ```ayn-ui fenced channel instead of native Tool Calling.
    return [];
  }

  function registerInto(toolsArray) {
    if (!Array.isArray(toolsArray)) return toolsArray;
    getToolEntries().forEach(function (entry) {
      const idx = toolsArray.findIndex(function (t) { return t && t.name === entry.name; });
      if (idx >= 0) toolsArray[idx] = entry;
      else toolsArray.push(entry);
    });
    return toolsArray;
  }

  /* -------------------- Built-in Local Store Action Handlers -------------------- */
  function toastMsg(msg, tone) {
    if (typeof UI !== 'undefined' && UI.toast) UI.toast(msg, tone || 'info');
  }

  function executeBlockAction(action, payload, spec) {
    if (action === 'checklist_to_schedule') {
      if (typeof ScheduleStore !== 'undefined' && ScheduleStore.add) {
        const list = (payload && Array.isArray(payload.items)) ? payload.items : [];
        let added = 0;
        list.slice(0, 10).forEach(function (it) {
          const title = String(it.label || it.text || '').trim();
          if (!title) return;
          ScheduleStore.add({ kind: 'todo', title: title, service: 'reminder' });
          added++;
        });
        if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
        toastMsg('已转入日程 (' + added + ')', 'success');
      } else {
        toastMsg('未检测到 ScheduleStore，无法写入日程', 'warn');
      }
      return true;
    }
    if (action === 'save_to_memory') {
      if (typeof AppState !== 'undefined' && typeof Store !== 'undefined' && Store.saveMemories) {
        const card = {
          id: 'mem_blk_' + Date.now(),
          createdAt: Date.now(),
          title: (payload && payload.title) || '交互卡片摘要',
          topic: '对话沉淀',
          points: String((payload && payload.markdown) || '').split('\n').filter(Boolean).slice(0, 8),
          todos: [],
          transcript: [{ role: 'assistant', text: String((payload && payload.markdown) || ''), at: Date.now() }]
        };
        AppState.memories = Store.saveMemories([card].concat(AppState.memories || []));
        if (typeof UI !== 'undefined' && UI.renderVaultTab) UI.renderVaultTab();
        toastMsg('已存入记忆库', 'success');
      }
      return true;
    }
    if (action === 'confirm_execute') {
      const act = payload && payload.action;
      const p = (payload && payload.actionPayload) || {};
      if (act === 'schedule_add' && typeof ScheduleStore !== 'undefined' && ScheduleStore.add) {
        ScheduleStore.add(Object.assign({ kind: 'todo', service: 'reminder' }, p));
        if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
        toastMsg('已写入日程', 'success');
      } else if (act === 'memo_add' && typeof MemoStore !== 'undefined' && MemoStore.add) {
        MemoStore.add(p.content || (spec && spec.title) || '', p.tag || '备忘');
        toastMsg('已写入备忘录', 'success');
      } else if (act === 'bookmark_add' && typeof BookmarkStore !== 'undefined' && BookmarkStore.add) {
        BookmarkStore.add(p);
        toastMsg('已收藏书签', 'success');
      }
      return true;
    }
    return false;
  }

  /* -------------------- Built-in Smoke-Test Fixtures (13 active) -------------------- */
  const DEMO_SPECS = {
    choice: {
      id: 'demo_choice', type: 'choice', kicker: 'ASK_UI · CHOICE',
      title: '这次前端改造先推进哪一步？', allowCustom: true,
      items: [
        { id: 'mvp', label: '先上线 4 块 MVP', desc: 'choice / checklist / metric / table 先跑通闭环' },
        { id: 'full', label: '一次性接入全部 13 块', desc: '暂不启用 sandbox，直接启用全部预设积木' }
      ]
    },
    form: {
      id: 'demo_form', type: 'form', kicker: 'ASK_UI · FORM',
      title: '配置每日行情简报',
      fields: [
        { name: 'symbols', label: '关注标的', type: 'text', default: 'NVDA, AAPL' },
        { name: 'time', label: '推送时间', type: 'select', default: '09:30', options: ['08:00', '09:30', '21:00'] },
        { name: 'weekdaysOnly', label: '仅交易日触发', type: 'toggle', default: true }
      ]
    },
    confirm: {
      id: 'demo_confirm', type: 'confirm', kicker: 'ASK_UI · CONFIRM',
      title: '确认创建日程提醒', action: 'schedule_add',
      payload: { kind: 'todo', title: '评审 Ayuni 积木协议', dueAt: Date.now() + 86400000 },
      fields: [
        { label: '标题', value: '评审 Ayuni 积木协议' },
        { label: '时间', value: '明天 15:00' },
        { label: '类型', value: '一次性提醒' }
      ]
    },
    checklist: {
      id: 'demo_checklist', type: 'checklist', kicker: 'SHOW_UI · CHECKLIST',
      title: '上线前检查单',
      items: [
        { id: 'c1', label: '引入 css/blocks.css 并验证 Mono/Dark 双皮肤', done: true },
        { id: 'c2', label: '在 tool-protocol.js 注册 ask_ui / show_ui', done: false, tag: '核心' },
        { id: 'c3', label: '确认 sandbox 不在 tools enum 中出现', done: false, tag: '安全' }
      ]
    },
    metric: {
      id: 'demo_metric', type: 'metric', kicker: 'SHOW_UI · METRIC',
      title: '今日速览',
      items: [
        { label: '多伦多', value: -2, unit: '°C', badge: '晴冷', tone: 'sky' },
        { label: 'USD / CNY', value: 7.24, delta: '+0.12%', tone: 'up' },
        { label: 'Token 压缩', value: 76, format: 'pct_raw', badge: '实估', tone: 'success' }
      ]
    },
    table: {
      id: 'demo_table', type: 'table', kicker: 'SHOW_UI · TABLE',
      title: '协议方案对比', highlightCol: 0,
      columns: ['方案', 'Token', '安全性', '流式体验'],
      rows: [
        ['预设积木 (13)', '~90', '高（零脚本）', '极佳'],
        ['原生 HTML', '~750', '需 iframe', '一般'],
        ['动态 JSX', '~820', '需沙箱编译', '较差'],
        ['A2UI 纯数据', '~180', '高（白名单）', '优秀']
      ]
    },
    simulator: {
      id: 'demo_simulator', type: 'simulator', kicker: 'SHOW_UI · SIMULATOR',
      title: '复利定投试算（零 eval）',
      params: [
        { name: 'p', label: '初始本金', min: 0, max: 100000, step: 1000, value: 20000, format: 'currency' },
        { name: 'm', label: '每月定投', min: 500, max: 20000, step: 500, value: 3000, format: 'currency' },
        { name: 'r', label: '预期年化', min: 1, max: 15, step: 0.5, value: 6, format: 'pct_raw' },
        { name: 'y', label: '投资年限', min: 1, max: 30, step: 1, value: 12, unit: '年' }
      ],
      outputs: [
        { label: '累计投入', expr: 'p + m * 12 * y', format: 'currency' },
        { label: '预计总额', expr: 'fv(r/100/12, y*12, m, p)', format: 'currency', highlight: true }
      ],
      chart: {
        xVar: 'yr', from: 1, to: 'y',
        lines: [
          { name: '投入本金', expr: 'p + m * 12 * yr' },
          { name: '复利总额', expr: 'fv(r/100/12, yr*12, m, p)' }
        ]
      }
    },
    steps: {
      id: 'demo_steps', type: 'steps', kicker: 'SHOW_UI · STEPS',
      title: '接入流水线',
      items: [
        { title: '放置 4 个新文件', desc: '解压 zip 到项目根目录，零修改原有业务逻辑。', time: 'Step 1', done: true },
        { title: '在 index.html 引入样式与脚本', desc: '放在 conversation.js 之前并更新 ?v= 版本号。', time: 'Step 2' },
        { title: '挂接 Tool Calling 与 System Prompt', desc: '通过 registerInto(TOOLS) 注册 ask_ui 与 show_ui。', time: 'Step 3' }
      ]
    },
    tabs: {
      id: 'demo_tabs', type: 'tabs', kicker: 'SHOW_UI · TABS',
      title: '今日简报聚合',
      tabs: [
        { label: '指标', block: { type: 'metric', items: [{ label: '待办', value: 3, unit: '项' }, { label: '已交付研报', value: 1, unit: '份', tone: 'up', badge: '未读' }] } },
        { label: '清单', block: { type: 'checklist', items: [{ label: '整理积木协议', done: true }, { label: '验证双皮肤对比度', done: false }] } },
        { label: '备注', content: '窄气泡里通过 Tabs 分页收纳多维度信息，避免纵向拉爆视口。' }
      ]
    },
    visual: {
      id: 'demo_visual', type: 'visual', kind: 'flow', kicker: 'SHOW_UI · VISUAL',
      title: 'Tool Calling UI 流转',
      nodes: [
        { id: 'llm', label: '模型决策', desc: '输出 ask_ui 或 show_ui 的极简 JSON 参数。' },
        { id: 'reg', label: '协议校验', desc: '校验 type 白名单，默认拦截 sandbox。' },
        { id: 'dom', label: '原生渲染', desc: '直接用 tokens.css 变量绘入右侧尖角气泡。' }
      ],
      edges: [
        { from: 'llm', to: 'reg', label: 'JSON' },
        { from: 'reg', to: 'dom', label: 'DOM' }
      ]
    },
    diff: {
      id: 'demo_diff', type: 'diff', kicker: 'SHOW_UI · DIFF',
      title: '段落精简审阅',
      before: '由于目前大语言模型生成完整的 HTML 和 CSS 代码通常需要耗费相当多的 Token，并且很容易产生视觉不一致的问题，所以我们建议采用预设积木。',
      after: '由于手写 HTML/CSS 耗费大量 Token 且风格难统一，建议改用预设积木。'
    },
    flashcard: {
      id: 'demo_flashcard', type: 'flashcard', kicker: 'SHOW_UI · FLASHCARD',
      title: '渲染机制速记',
      cards: [
        { front: '为什么不建议同时开启 iframe allow-scripts 和 allow-same-origin？', back: '两者共存会让沙箱脚本绕过隔离，直接访问宿主 localStorage / Cookie 等敏感凭证。' },
        { front: '浏览器的仅合成属性有哪些？', back: 'transform 与 opacity，跳过 Layout 与 Paint，直接由 GPU 合成。' }
      ]
    },
    quiz: {
      id: 'demo_quiz', type: 'quiz', kicker: 'SHOW_UI · QUIZ',
      title: '安全与协议自测',
      questions: [
        { q: 'ask_ui 挂起期间用户直接打字跳过了，发请求前前端必须做什么？', options: ['直接忽略', '补一条 tool_result 闭环', '清空历史记录'], answer: 1, explain: '避免出现孤儿 tool_call 导致 OpenAI / Claude 接口报 400。' },
        { q: '哪类 CSS 改动性能代价最低？', options: ['width / height', 'background-color', 'transform / opacity'], answer: 2, explain: 'transform 与 opacity 只触发 Composite 合成阶段。' }
      ]
    }
  };

  function getDemoSpec(type) {
    const key = String(type || '').toLowerCase();
    if (key === 'sandbox' && !isSandboxEnabled()) return null;
    return DEMO_SPECS[key] ? JSON.parse(JSON.stringify(DEMO_SPECS[key])) : null;
  }

  function parseFenceSpec(rawObj, idPrefix) {
    if (!rawObj || typeof rawObj !== 'object' || Array.isArray(rawObj)) return null;
    const t = String(rawObj.type || '').toLowerCase();
    const askTypes = ['choice', 'form', 'confirm'];
    const showTypes = getAllowedShowTypes();
    const isAsk = askTypes.indexOf(t) >= 0;
    const isShow = showTypes.indexOf(t) >= 0;
    if (!isAsk && !isShow) return null; // blocks sandbox when disabled
    const spec = Object.assign({ id: (idPrefix || 'ui_fence_') + Date.now() + '_' + Math.random().toString(36).slice(2, 5) }, rawObj);
    return {
      kind: isAsk ? 'ask_ui' : 'show_ui',
      toolName: isAsk ? 'ask_ui' : 'show_ui',
      spec: spec
    };
  }

  globalScope.AyuniBlockTools = {
    parseFenceSpec: parseFenceSpec,
    version: '1.0.0',
    CONFIG: DEFAULT_CONFIG,
    isBlocksEnabled: isBlocksEnabled,
    isSandboxEnabled: isSandboxEnabled,
    setSandboxEnabled: setSandboxEnabled,
    getAllowedShowTypes: getAllowedShowTypes,
    getSystemPromptAddendum: getSystemPromptAddendum,
    getToolEntries: getToolEntries,
    registerInto: registerInto,
    executeBlockAction: executeBlockAction,
    getDemoSpec: getDemoSpec,
    listDemoTypes: function () { return Object.keys(DEMO_SPECS); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
