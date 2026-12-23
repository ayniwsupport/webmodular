# Ayuni Preset Blocks v1 接入说明（Sandbox 已默认隐藏）

本补丁包为**纯新增零侵入模块**，不包含任何对现有核心文件的覆盖，避免误冲掉你本地最新代码。

## 一、包含文件

- `css/blocks.css` — 全部积木样式（`.ayn-blk-*` 作用域，直接消费 `css/tokens.css` 变量，原生适配 `mono` / `dark` / `light` 三皮肤）
- `js/ui/ayuni-blocks.js` — 13 块激活预设积木渲染引擎 + 零 `eval` 公式求值器 + `localStorage['ayn_blocks_state_v1']` 状态持久化 + 宽屏弹窗 + Markdown 降级 + 语音摘要 + 5 语种文案
- `js/services/blocks-tools.js` — 兼容 `js/services/tool-protocol.js` 结构的 `ask_ui` 与 `show_ui` 声明式工具注册表 + 精简 System Prompt 追加段（默认 `enableSandbox: false`，完全隐藏 `sandbox` 调用）
- `js/ui/blocks-bridge.js` — 连接 `#personaBubble`、历史对话回放、孤儿 `tool_call` 自动闭环兜底及本地预览函数

## 二、覆盖解压

直接将压缩包解压到 Web 项目根目录（或使用 `./update_ayn.sh ayuni-blocks-v1-pack.zip`）：

新增路径如下，不会覆盖已有文件：
- `css/blocks.css`
- `js/ui/ayuni-blocks.js`
- `js/services/blocks-tools.js`
- `js/ui/blocks-bridge.js`

## 三、4 处最小接线改动

### 1. `index.html`（引入 1 个 CSS + 3 个 JS）

在 `<head>` 里 `css/main.css` 之后加入：

```html
<link rel="stylesheet" href="css/blocks.css?v=20261223_blocks1" />
```

在 `</body>` 前、`js/services/tool-protocol.js` 与 `js/services/conversation.js` 之间（或 `tool-protocol.js` 之后、`conversation.js` 之前）加入：

```html
<script src="js/ui/ayuni-blocks.js?v=20261223_blocks1"></script>
<script src="js/services/blocks-tools.js?v=20261223_blocks1"></script>
<script src="js/ui/blocks-bridge.js?v=20261223_blocks1"></script>
```

### 2. `js/services/tool-protocol.js`（挂载 `ask_ui` / `show_ui`）

在 `TOOLS` 数组定义完成之后（导出函数之前），增加 3 行：

```js
if (typeof AyuniBlockTools !== 'undefined' && AyuniBlockTools.registerInto) {
  AyuniBlockTools.registerInto(TOOLS);
}
```

### 3. `js/services/lock-screen.js`（在 `buildChatContext` 的 System Prompt 末尾追加极简规则）

```js
if (typeof AyuniBlockTools !== 'undefined' && AyuniBlockTools.getSystemPromptAddendum) {
  const uiRule = AyuniBlockTools.getSystemPromptAddendum();
  if (uiRule) system += '

' + uiRule;
}
```

> 此时 `sandbox` **不在** `show_ui` 的 JSON Schema `enum`、工具 `description` 或 System Prompt 中出现。

### 4. `js/services/conversation.js`（拦截 `ask_ui` / `show_ui` + 孤儿 `tool_call` 兜底）

1. 在每次发送请求组装 `messages` 前，调用孤儿调用防护：

```js
if (typeof AyuniBlocksBridge !== 'undefined') {
  messages = AyuniBlocksBridge.resolveOrphanToolCalls(messages);
}
```

2. 在处理 `callStreamWithTools()` 返回的 `toolCalls` 时，分流 `ask_ui` 与 `show_ui`：

```js
const uiCall = (res.toolCalls || []).find(function (tc) {
  return tc && (tc.name === 'ask_ui' || tc.name === 'show_ui');
});
if (uiCall && typeof AyuniBlocksBridge !== 'undefined' && typeof AyuniBlockTools !== 'undefined') {
  const execRes = await ToolProtocol.execute(uiCall.name, uiCall.args, { toolCallId: uiCall.id });
  if (execRes && execRes.ok && execRes.spec) {
    const blockEntry = AyuniBlocksBridge.buildTurnAttachment(uiCall, execRes);
    const nowTs = Date.now();
    AppState.turns = (AppState.turns || []).concat([
      { role: 'user', text: userText, at: nowTs },
      {
        role: 'assistant',
        text: execRes.markdownFallback || res.text || '',
        block: blockEntry,
        toolCalls: uiCall.name === 'ask_ui' ? [uiCall] : undefined,
        at: nowTs + 1
      }
    ]);
    Store.saveTurns(AppState.turns);
    AppState.lastTurnAt = nowTs + 1;
    if (typeof UI !== 'undefined' && UI.updateChatHistoryBadge) UI.updateChatHistoryBadge();

    // 语音模式：只朗读短导语，不念表格/JSON
    const spoken = AyuniBlocks.getVoiceSummary(execRes.spec, res.text);
    if (!isSilentText && spoken && typeof tts !== 'undefined' && tts.speak) {
      tts.speak(spoken);
    }

    AyuniBlocksBridge.renderIntoPersonaBubble(blockEntry, { introText: res.text || '' });
    this.setState('idle');
    return;
  }
}
```

3. 在初始化阶段（例如 `bootstrap.js` 或 `conversation.js` init 中）注册提交与追问回调：

```js
if (typeof AyuniBlocksBridge !== 'undefined' && AyuniBlocksBridge.attachHandlers) {
  AyuniBlocksBridge.attachHandlers({
    onSubmitAskUi: function (evt) {
      // evt: { toolCallId, toolName, payload, spec }
      // 将 { role: 'tool_results', results: [{ id: evt.toolCallId, name: evt.toolName, content: JSON.stringify(evt.payload) }] }
      // 追加到对话上下文并续接一次 Conversation.sendText(...) / LLM 请求
      const summary = evt.toolName + ' result: ' + JSON.stringify(evt.payload);
      if (typeof Conversation !== 'undefined' && typeof Conversation.resumeWithToolResult === 'function') {
        Conversation.resumeWithToolResult(evt.toolCallId, evt.toolName, evt.payload);
      } else if (typeof Conversation !== 'undefined' && typeof Conversation.handleUserText === 'function') {
        Conversation.handleUserText(summary);
      }
    },
    onFollowup: function (promptText) {
      if (typeof Conversation !== 'undefined' && typeof Conversation.handleUserText === 'function') {
        Conversation.handleUserText(promptText);
      }
    },
    onDiffAccept: function (diffData) {
      // 可选：接入 UnifiedStudio / 写作编辑器替换选区
      if (typeof UI !== 'undefined' && UI.toast) UI.toast('已采纳修改稿', 'success');
    }
  });
}
```

### 5. （可选）在「当前对话」历史弹窗中回放积木

在渲染 `AppState.turns` 每条消息的气泡 DOM 时：

```js
if (turn.block && typeof AyuniBlocksBridge !== 'undefined') {
  const blkNode = AyuniBlocksBridge.renderTurnBlock(turn);
  if (blkNode) bubbleEl.appendChild(blkNode);
}
```

## 四、零 Token 快速验收

强刷页面后，在浏览器 DevTools Console 直接运行：

```js
// 1. 核验 sandbox 已彻底隐藏
AyuniBlocksBridge.listActiveTypes();
// 预期：{ ask_ui: ['choice','form','confirm'], show_ui: ['metric','checklist','table','simulator','steps','tabs','visual','diff','flashcard','quiz'], sandboxEnabled: false }

// 2. 在真实 #personaBubble 中逐个预览（不调 LLM）
AyuniBlocksBridge.preview('simulator');
AyuniBlocksBridge.preview('table');
AyuniBlocksBridge.preview('choice');
AyuniBlocksBridge.preview('confirm');
AyuniBlocksBridge.preview('diff');
AyuniBlocksBridge.preview('quiz');

// 3. 验证强行传入 sandbox 会被安全拦截（不创建 iframe）
AyuniBlocks.render({ type: 'sandbox', title: 'Test', html: '<script>alert(1)</script>' });
```

## 五、后续需要恢复沙箱时

只需将 `js/services/blocks-tools.js` 中的 `enableSandbox` 改为 `true`（或在加载该脚本前设置 `window.AYUNI_BLOCKS_CONFIG = { enableSandbox: true }`），`sandbox` 会自动重新出现在 `show_ui` 的 Schema `enum`、System Prompt 与渲染通道中。请始终保持 `<iframe sandbox="allow-scripts">`，**不要**追加 `allow-same-origin`。
