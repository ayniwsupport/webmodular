# Ayuni Auth Integration Pack

本补丁包用于将身份认证系统（`https://auth.ayniw.io/api`）零侵入接入 Ayuni Web（Tailwind v4 Browser + Alpine.js 架构）。

## 包含文件
- `js/config/auth-config.js`：独立开关与 `apiBase` 配置（默认 `https://auth.ayniw.io/api`）
- `js/services/auth-sdk.js`：原生 `fetch` 版 AuthSDK（自动注册 `$store.auth`、`/api` 路径去重、断网不误清 Token、钱包延迟检测刷新）
- `js/ui/auth-ui.js`：独立 Alpine.js 弹窗与静默非阻塞初始化（未登录不影响任何本地功能）
- `snippets/auth-menu-entry.html` & `snippets/auth-modal.html`：供 `update_ayn_auth.sh` 幂等注入 `index.html` 的模板片段

## 安装方式
将 `ayn-auth-integration-pack.zip` 和 `update_ayn_auth.sh` 放到项目根目录（含 `index.html`），运行：
```bash
chmod +x update_ayn_auth.sh && ./update_ayn_auth.sh ayn-auth-integration-pack.zip
```
