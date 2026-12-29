/* ============================================================================
 * Ayuni Social 独立前端配置
 *
 * 1) 空间显示控制开关：
 *    - enabled: 总开关。设为 false 彻底隐藏所有社交按钮、分隔线与名片页签
 *    - spaces.messages: 是否在顶栏显示「社交」空间入口
 *    - spaces.public:   是否在顶栏显示「公共空间」入口
 *    - respectServerStage: 为 true 时，同时受后端 Worker SOCIAL_STAGE 门禁约束
 *
 * 2) 头像库（DiceBear Pixelbot，按 UID 统一确定性生成）：
 *    - avatarLibrary.baseUrl / query
 *
 * 3) 连接与独立存储：
 *    - apiBase: 独立 Cloudflare Worker 地址（末尾不带斜杠）
 * ============================================================================ */
window.AYN_SOCIAL_CONFIG = {
  enabled: true,
  spaces: {
    messages: true,
    public: false
  },
  respectServerStage: true,
  avatarLibrary: {
    baseUrl: 'https://api.dicebear.com/11.x/pixelbot/svg',
    query: ''
  },
  apiBase: 'https://social.ayniw.io',
  activePollIntervalMs: 6000,
  pollIntervalMs: 20000,
  pageSize: 50,
  maxContacts: 1000
};
