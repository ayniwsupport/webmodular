# Ayuni Social Frontend Integration Pack

## 存储隔离与数据增长设计
1. **三套本地存储物理隔离**：
   - 主业务数据：`localStorage['ayn_*']` + IndexedDB `ayn_local_db`（`drafts` / `memories` / `tasks`）
   - 身份凭证：`localStorage['site_auth_token']`
   - 社交本地数据：独立 IndexedDB **`ayuni_social_db`**（`messages` / `conv_meta` / `cache_kv`），不写 `localStorage`，不进入主业务备份导出/导入，退出登录或业务重置互不干扰。
2. **数据增长治理**：
   - 复合索引 `by_conv_ts` (`[actor_id, conv_id, ts]`) 支持倒序游标分页，每次仅渲染 50 条，支持点击「加载更早消息」向上翻页。
   - 单会话本地自动封顶 `maxMsgsPerConv`（默认 2000 条），写入时自动裁剪最旧记录。
   - 右上角个人中心内置独立存储统计（条数 + 估算体积）、一键「清理 30 天前消息」及「清空本账号社交缓存」。

## 一键脚本更新
将 `ayn-social-integration-pack.zip` 和 `update_ayn_social.sh` 放到项目根目录（含 `index.html`），执行：
```bash
chmod +x update_ayn_social.sh
./update_ayn_social.sh ayn-social-integration-pack.zip
```
随后打开 `js/config/social-config.js`，确认 `apiBase` 为你部署的独立 Cloudflare Worker 地址，强刷浏览器即可。
