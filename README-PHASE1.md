# Ayn Phase 1 零编译底座安装说明（Tailwind v4 + Alpine.js）

## 包含文件
- `css/tokens.css`：dark / light / mono 三套皮肤语义变量与 `[x-cloak]` 防闪烁规则
- `js/core/alpine-store.js`：`Alpine.store('ayn')` 统一状态桥（自动与旧版 `AynAppearanceStore` / `Store` 双向同步）
- `install-phase1.sh`：一键安装脚本（自动备份 `index.html`、检测/下载本地 `js/vendor/` 依赖、安全注入标签并刷新 `?v=` 版本号）

## 使用步骤
1. 将本压缩包解压到 Ayn 项目根目录（覆盖原 `install-phase1.sh`）。
2. 在项目根目录终端运行：
   ```bash
   chmod +x install-phase1.sh && ./install-phase1.sh
   ```
3. 完成后直接 `git add . && git commit -m "feat: add tailwind v4 and alpine.js base" && git push`，Cloudflare Pages 会零编译自动部署。
