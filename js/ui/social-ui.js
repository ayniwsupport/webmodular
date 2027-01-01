/* ============================================================================
 * Ayuni Social UI Controller v6 (Calm Hub + Single-Focus Chat with Back)
 * - 点击顶栏社交按钮 -> 进入个人名片 + 好友申请 + 通讯录主页（非微信式双栏压迫布局）
 * - 点击通讯录中的联系人/群聊 -> 进入单焦点聊天窗体，左上角「← 返回」回到通讯录
 * - 完整 7 语种国际化、Pixelbot UID 头像、零邀请码、独立 IndexedDB (ayuni_social_db)
 * ============================================================================ */
(function (globalScope) {
  'use strict';

  const I18N_MAP = {
    'zh-CN': {
      navSocial: '社交', navPublic: '广场',
      editBtn: '编辑资料', backTip: '返回通讯录',
      contacts: '通讯录', groups: '群聊', all: '全部',
      reqTitle: '好友申请', reqIn: '收到', reqOut: '发出',
      accept: '接受', ignore: '忽略', waiting: '等待确认',
      noReqIn: '暂无收到的申请', noReqOut: '暂无发出的申请',
      addTab: '加好友', groupTab: '建群',
      searchPh: '搜索联系人、备注或 @username', msgPh: '发消息…', postPh: '记录公开想法、书摘或进展…',
      topicAll: '全部', topicProduct: '产品', topicTech: '工程', topicNotes: '书摘',
      send: '发送', post: '发布', save: '保存', cancel: '取消', close: '关闭', confirm: '确认',
      like: '赞', quote: '引用', saveMem: '存记忆',
      note: '备注', block: '屏蔽', unblock: '解除屏蔽', remove: '删除',
      blocked: '已屏蔽', groupBadge: '群', members: '{n} 人',
      refreshTip: '同步', newTip: '添加好友', noteTip: '资料与备注', storageTip: '社交存储', reqTip: '好友申请',
      loadingAuthTitle: '正在加载身份…', loadingAuthDesc: '正在核验登录态并准备独立社交库。',
      loginTitle: '登录以开启{space}', loginDesc: '端到端加密聊天 with AI', loginCta: '登录',
      needUserTitle: '请先设置 @username', needUserDesc: '未设置全局唯一 @username 前暂不可使用社交功能。', needUserCta: '去设置',
      loadingList: '加载中…', loadingSync: '正在同步…',
      emptyContacts: '通讯录还是空的', emptyContactsHint: '点击上方 + 通过 @username 添加好友',
      emptySearch: '无匹配联系人', emptyChatReady: '发条消息打个招呼吧', emptyFeed: '暂无公开动态',
      loadMore: '更早消息', noBio: '点击右侧铅笔图标完善简介与状态',
      storageTitle: '独立社交库', storageSub: '与主库物理隔离，不设条数上限。',
      prune30: '清理30天', clearCache: '清空缓存', statsUnit: '{n} 条 · {size}', counting: '统计中…',
      editProfileTitle: '编辑资料', uploadAvatar: '上传头像', resetUidAvatar: '恢复 UID 头像', avatarHint: '自动裁剪为 256×256',
      handleLabel: '@username（已绑定）', nameLabel: '昵称', bioField: '简介', statusField: '状态', statusPh: '例如：专注写作中',
      groupSettings: '群聊设置', groupName: '群名称', groupAnn: '群公告',
      remarkLabel: '备注名（仅自己可见）', tagLabel: '标签', tagPh: '如：同事 / 伙伴',
      memoField: '备忘笔记', clearConv: '清空记录',
      newConnTitle: '新建连接', peerHandleLabel: '对方 @username', peerHandlePh: '4-15位小写字母/数字/下划线',
      verifyNoteLabel: '附言（可选）', verifyNotePh: '打个招呼…',
      groupNamePh: '至少 2 个字', pickMembers: '选择成员', noPickMembers: '暂无可选联系人',
      forwardTitle: '引用并发送', noForwardConv: '暂无可用会话', sharedPost: '分享一条动态',
      busySaveProfile: '正在保存…', busySaveNote: '正在保存…', busySendReq: '正在发送…',
      busyCreateGroup: '正在建群…', busyAccept: '正在接受…', busyIgnore: '正在忽略…',
      busyBlock: '处理中…', busyDelete: '正在删除…', busyPost: '正在发布…',
      busyPrune: '正在清理…', busyClear: '正在清空…', busyForward: '正在发送…',
      toastSynced: '已同步', copyTip: '複製', toastCopied: '已複製', attachTip: '傳送文件或圖片 (≤40KB)', moreMenuTip: '更多操作',
      e2eeTip: '端對端加密', e2eeToast: '此對話受端對端加密保護，訊息僅存於本機裝置。',
      aiAskTip: '問問助手', aiAskTitle: '問問助手', aiAskPh: '輸入問題，例如：翻譯、總結或幫我擬一則回覆…',
      aiThinking: '助手思考中…', aiInsertBtn: '填入輸入框', aiNoModel: '尚未設定大模型 API Key，請先在右上角設定中配置。', aiFailed: '模型呼叫失敗，請稍後重試', aiPrivacyNote: '提示：選中內容將傳送至你目前設定的 AI 模型，不在端對端加密範圍內。', decryptFailedMsg: '此訊息由舊裝置金鑰加密，目前裝置無法解密（不影響後續新訊息）', downloadTip: '下載', previewTip: '預覽',
      errFileTooLarge: '文件不能超過 40 KB', errUnsupportedFile: '僅支援圖片及 MD / 文字類小文件 (≤40KB)', errImgCompressFail: '圖片處理失敗，請換一張重試', copyTip: '复制', toastCopied: '已复制', attachTip: '发送文档或图片 (≤40KB)', moreMenuTip: '更多操作',
      e2eeTip: '端到端加密', e2eeToast: '此对话受端到端加密保护，消息仅存于本地设备。',
      aiAskTip: '问问助手', aiAskTitle: '问问助手', aiAskPh: '输入问题，例如：翻译、总结或帮我拟一条回复…',
      aiThinking: '助手思考中…', aiInsertBtn: '填入输入框', aiNoModel: '尚未配置大模型 API Key，请先在右上角设置中配置。', aiFailed: '模型调用失败，请稍后重试', aiPrivacyNote: '提示：选中内容将发送至你当前配置的 AI 模型，不在端到端加密范围内。', decryptFailedMsg: '此消息由旧设备密钥加密，当前设备无法解密（不影响后续新消息）', downloadTip: '下载', previewTip: '预览',
      errFileTooLarge: '文档不能超过 40 KB', errUnsupportedFile: '仅支持图片及 MD / 文本类小文档 (≤40KB)', errImgCompressFail: '图片处理失败，请换一张重试', toastProfileSaved: '资料已保存', toastNoteSaved: '备注已保存',
      toastGroupUpdated: '群信息已更新', toastReqSent: '申请已发送', toastGroupCreated: '群聊已创建',
      toastAccepted: '已添加好友', toastIgnored: '已忽略', toastBlocked: '已屏蔽', toastUnblocked: '已解除屏蔽',
      toastRemoved: '已删除好友', toastPosted: '已发布', toastSavedMem: '已存入记忆',
      toastForwarded: '已发送至 {name}', toastPruned: '已清理 {n} 条旧消息',
      toastClearedConv: '已清空本会话记录', toastClearedAll: '已清空本地社交缓存',
      toastNoPeer: '当前房间暂无其他成员', toastNeedAuth: '请先登录', toastNeedUser: '请先设置 @username',
      confirmRemove: '确定删除好友 {name}？此操作将同时删除本地聊天记录及通讯录信息，且不可恢复。',
      blockedByPeerChip: '已被屏蔽', deletedByPeerChip: '已解除',
      bannerBlockedByMe: '你已屏蔽该联系人，解除屏蔽后可恢复发送消息。',
      bannerBlockedByPeer: '对方已将你屏蔽或限制联系，暂时无法发送消息。',
      bannerDeletedByPeer: '对方已解除好友关系，无法继续发送消息。',
      removeAllBtn: '删除记录与联系人', confirmRemoveTitle: '删除联系人', confirmBlockTitle: '屏蔽联系人', confirmBlock: '确定屏蔽 {name}？屏蔽后双方将无法互相发送消息，你可随时解除屏蔽。', confirmClearConvTitle: '清空会话记录', confirmClearAllTitle: '清空本地社交缓存', deleteCta: '删除', clearCta: '清空',
      friendsCountFooter: '共 {n} / {max} 位好友', friendsFilterFooter: '显示 {shown} / {total} 位好友', errContactLimit: '好友人数已达上限（{max} 人）', errPeerContactLimit: '对方好友人数已达上限（{max} 人）', paidHandleTip: '专属用户名', paidHandleTipAt: '专属用户名 · {date}', paidUnlockedSub: '{date} 解锁', paidPerkGate: '注册用户名即可启用专属微标', paidPerkSample: '@yourname', replyTip: '引用回复', replyingTo: '回复 {name}', recallTip: '撤回', recallConfirmTitle: '撤回消息', recallConfirmMsg: '确定要撤回这条消息吗？对方也将无法再查看。', recalledByMe: '你撤回了一条消息', recalledByPeer: '对方撤回了一条消息', recallExpired: '发送超过 2 分钟的消息无法撤回', toastRecalled: '已撤回消息', deleteMsgTip: '删除', deleteMsgConfirmTitle: '删除消息', deleteMsgConfirmMsg: '仅从本机删除这条消息，对方记录不受影响。', toastMsgDeleted: '已删除消息', pinConv: '置顶会话', unpinConv: '取消置顶', muteConv: '消息免打扰', unmuteConv: '取消免打扰', draftPrefix: '[草稿]', chatLoadingBanner: '正在載入訊息…', chatOfflineBanner: '網路已中斷，無法接收新訊息', chatDisconnectedBanner: '連線中斷，訊息可能未同步', chatRetryBtn: '重試', chatLoadingBanner: '正在加载消息…', chatOfflineBanner: '网络已断开，无法接收新消息', chatDisconnectedBanner: '连接中断，消息可能未同步', chatRetryBtn: '重试',
      errConfig: '尚未配置社交服务地址', errNetwork: '网络连接失败，请稍后重试', errUnauthorized: '登录已过期，请重新登录',
      errNotFound: '未找到该用户或记录', errSelfAdd: '不能添加自己为好友', errAlreadyFriends: '你们已经是好友了',
      errBlocked: '当前连接已被屏蔽，无法操作', errNotConnected: '双方已解除好友关系，无法发送消息',
      errHandleTaken: '该 @username 已被占用', errInvalidHandle: '@username 需为 4–15 位小写字母、数字或下划线',
      errStageLocked: '该功能暂未开放', errKvNotBound: '社交存储服务未就绪', errTooLarge: '内容过大，请精简后重试', errGeneric: '操作失败，请稍后重试',
      confirmClearConv: '确定清空当前会话的本地消息？',
      confirmClearAll: '确定清空当前账号本地社交缓存？主业务数据不受影响。'
    },
    'zh-TW': {
      navSocial: '社交', navPublic: '廣場',
      editBtn: '編輯資料', backTip: '返回通訊錄',
      contacts: '通訊錄', groups: '群聊', all: '全部',
      reqTitle: '好友申請', reqIn: '收到', reqOut: '發出',
      accept: '接受', ignore: '忽略', waiting: '等待確認',
      noReqIn: '暫無收到的申請', noReqOut: '暫無發出的申請',
      addTab: '加好友', groupTab: '建群',
      searchPh: '搜尋聯絡人、備註或 @username', msgPh: '傳訊息…', postPh: '記錄公開想法、書摘或進展…',
      topicAll: '全部', topicProduct: '產品', topicTech: '工程', topicNotes: '書摘',
      send: '發送', post: '發佈', save: '儲存', cancel: '取消', close: '關閉', confirm: '確認',
      like: '讚', quote: '引用', saveMem: '存記憶',
      note: '備註', block: '封鎖', unblock: '解除封鎖', remove: '刪除',
      blocked: '已封鎖', groupBadge: '群', members: '{n} 人',
      refreshTip: '同步', newTip: '新增好友', noteTip: '資料與備註', storageTip: '社交儲存', reqTip: '好友申請',
      loadingAuthTitle: '載入身份中…', loadingAuthDesc: '正在核驗登入狀態並準備獨立社交庫。',
      loginTitle: '登入以開啟{space}', loginDesc: '端對端加密聊天 with AI', loginCta: '登入',
      needUserTitle: '請先設定 @username', needUserDesc: '未設定全域唯一 @username 前暫不可使用社交功能。', needUserCta: '去設定',
      loadingList: '載入中…', loadingSync: '同步中…',
      emptyContacts: '通訊錄還是空的', emptyContactsHint: '點擊上方 + 透過 @username 新增好友',
      emptySearch: '無符合聯絡人', emptyChatReady: '發條訊息打個招呼吧', emptyFeed: '暫無公開動態',
      loadMore: '更早訊息', noBio: '點擊右側鉛筆圖示完善簡介與狀態',
      storageTitle: '獨立社交庫', storageSub: '與主庫實體隔離，不設筆數上限。',
      prune30: '清理30天', clearCache: '清空快取', statsUnit: '{n} 筆 · {size}', counting: '統計中…',
      editProfileTitle: '編輯資料', uploadAvatar: '上傳頭像', resetUidAvatar: '恢復 UID 頭像', avatarHint: '自動裁切為 256×256',
      handleLabel: '@username（已綁定）', nameLabel: '暱稱', bioField: '簡介', statusField: '狀態', statusPh: '例如：專注寫作中',
      groupSettings: '群聊設定', groupName: '群名稱', groupAnn: '群公告',
      remarkLabel: '備註名（僅自己可見）', tagLabel: '標籤', tagPh: '如：同事 / 夥伴',
      memoField: '備忘筆記', clearConv: '清空記錄',
      newConnTitle: '新建連線', peerHandleLabel: '對方 @username', peerHandlePh: '4-15位小寫字母/數字/底線',
      verifyNoteLabel: '附言（選填）', verifyNotePh: '打個招呼…',
      groupNamePh: '至少 2 個字', pickMembers: '選擇成員', noPickMembers: '暫無可選聯絡人',
      forwardTitle: '引用並發送', noForwardConv: '暫無可用會話', sharedPost: '分享一則動態',
      busySaveProfile: '儲存中…', busySaveNote: '儲存中…', busySendReq: '發送中…',
      busyCreateGroup: '建群中…', busyAccept: '接受中…', busyIgnore: '忽略中…',
      busyBlock: '處理中…', busyDelete: '刪除中…', busyPost: '發佈中…',
      busyPrune: '清理中…', busyClear: '清空中…', busyForward: '發送中…',
      toastSynced: '已同步', toastProfileSaved: '資料已儲存', toastNoteSaved: '備註已儲存',
      toastGroupUpdated: '群資訊已更新', toastReqSent: '申請已發送', toastGroupCreated: '群聊已建立',
      toastAccepted: '已新增好友', toastIgnored: '已忽略', toastBlocked: '已封鎖', toastUnblocked: '已解除封鎖',
      toastRemoved: '已刪除好友', toastPosted: '已發佈', toastSavedMem: '已存入記憶',
      toastForwarded: '已發送至 {name}', toastPruned: '已清理 {n} 筆舊訊息',
      toastClearedConv: '已清空本會話記錄', toastClearedAll: '已清空本機社交快取',
      toastNoPeer: '目前房間暫無其他成員', toastNeedAuth: '請先登入', toastNeedUser: '請先設定 @username',
      confirmRemove: '確定刪除好友 {name}？此操作將同時刪除本機聊天記錄及通訊錄資訊，且無法復原。',
      blockedByPeerChip: '已被封鎖', deletedByPeerChip: '已解除',
      bannerBlockedByMe: '你已封鎖該聯絡人，解除封鎖後可恢復發送訊息。',
      bannerBlockedByPeer: '對方已將你封鎖或限制聯絡，暫時無法發送訊息。',
      bannerDeletedByPeer: '對方已解除好友關係，無法繼續發送訊息。',
      removeAllBtn: '刪除記錄與聯絡人', confirmRemoveTitle: '刪除聯絡人', confirmBlockTitle: '封鎖聯絡人', confirmBlock: '確定封鎖 {name}？封鎖後雙方將無法互相傳送訊息，你可隨時解除封鎖。', confirmClearConvTitle: '清空會話記錄', confirmClearAllTitle: '清空本機社交快取', deleteCta: '刪除', clearCta: '清空',
      friendsCountFooter: '共 {n} / {max} 位好友', friendsFilterFooter: '顯示 {shown} / {total} 位好友', errContactLimit: '好友人數已達上限（{max} 人）', errPeerContactLimit: '對方好友人數已達上限（{max} 人）', paidHandleTip: '專屬使用者名稱', paidHandleTipAt: '專屬使用者名稱 · {date}', paidUnlockedSub: '{date} 解鎖', paidPerkGate: '註冊使用者名稱即可啟用專屬微標', paidPerkSample: '@yourname', replyTip: '引用回覆', replyingTo: '回覆 {name}', recallTip: '收回', recallConfirmTitle: '收回訊息', recallConfirmMsg: '確定要收回這則訊息嗎？對方也將無法再檢視。', recalledByMe: '你收回了一則訊息', recalledByPeer: '對方收回了一則訊息', recallExpired: '傳送超過 2 分鐘的訊息無法收回', toastRecalled: '已收回訊息', deleteMsgTip: '刪除', deleteMsgConfirmTitle: '刪除訊息', deleteMsgConfirmMsg: '僅從本機刪除這則訊息，對方記錄不受影響。', toastMsgDeleted: '已刪除訊息', pinConv: '置頂對話', unpinConv: '取消置頂', muteConv: '訊息免打擾', unmuteConv: '取消免打擾', draftPrefix: '[草稿]',
      errConfig: '尚未設定社交服務位址', errNetwork: '網路連線失敗，請稍後再試', errUnauthorized: '登入已過期，請重新登入',
      errNotFound: '找不到該使用者或記錄', errSelfAdd: '不能新增自己為好友', errAlreadyFriends: '你們已經是好友了',
      errBlocked: '目前連線已被封鎖，無法操作', errNotConnected: '雙方已解除好友關係，無法傳送訊息',
      errHandleTaken: '該 @username 已被使用', errInvalidHandle: '@username 須為 4–15 位小寫字母、數字或底線',
      errStageLocked: '該功能暫未開放', errKvNotBound: '社交儲存服務未就緒', errTooLarge: '內容過大，請精簡後再試', errGeneric: '操作失敗，請稍後再試',
      confirmClearConv: '確定清空目前會話的本機訊息？',
      confirmClearAll: '確定清空目前帳號本機社交快取？主業務資料不受影響。'
    },
    'en': {
      navSocial: 'Social', navPublic: 'Feed',
      editBtn: 'Edit', backTip: 'Back',
      contacts: 'Contacts', groups: 'Groups', all: 'All',
      reqTitle: 'Requests', reqIn: 'Inbox', reqOut: 'Sent',
      accept: 'Accept', ignore: 'Ignore', waiting: 'Pending',
      noReqIn: 'No incoming requests', noReqOut: 'No sent requests',
      addTab: 'Add', groupTab: 'Group',
      searchPh: 'Search contacts or @username', msgPh: 'Message…', postPh: 'Share a thought or note…',
      topicAll: 'All', topicProduct: 'Product', topicTech: 'Tech', topicNotes: 'Notes',
      send: 'Send', post: 'Post', save: 'Save', cancel: 'Cancel', close: 'Close', confirm: 'Confirm',
      like: 'Like', quote: 'Quote', saveMem: 'Save',
      note: 'Note', block: 'Block', unblock: 'Unblock', remove: 'Remove',
      blocked: 'Blocked', groupBadge: 'G', members: '{n} members',
      refreshTip: 'Sync', newTip: 'Add', noteTip: 'Info', storageTip: 'Storage', reqTip: 'Requests',
      loadingAuthTitle: 'Loading identity…', loadingAuthDesc: 'Verifying session and opening local social store.',
      loginTitle: 'Sign in for {space}', loginDesc: 'End-to-end encrypted chat with AI.', loginCta: 'Sign In',
      needUserTitle: 'Set @username first', needUserDesc: 'A unique @username is required before using Social features.', needUserCta: 'Set Handle',
      loadingList: 'Loading…', loadingSync: 'Syncing…',
      emptyContacts: 'No contacts yet', emptyContactsHint: 'Click + above to add someone by @username',
      emptySearch: 'No matches', emptyChatReady: 'Say hello to start chatting', emptyFeed: 'No posts yet',
      loadMore: 'Load older', noBio: 'Click Edit to add a short bio or status',
      storageTitle: 'Social DB', storageSub: 'Isolated IndexedDB, unlimited history.',
      prune30: 'Prune 30d', clearCache: 'Clear', statsUnit: '{n} msgs · {size}', counting: 'Counting…',
      editProfileTitle: 'Edit Profile', uploadAvatar: 'Upload Photo', resetUidAvatar: 'Reset UID Avatar', avatarHint: 'Auto-cropped to 256×256',
      handleLabel: '@username (Linked)', nameLabel: 'Display Name', bioField: 'Bio', statusField: 'Status', statusPh: 'e.g. Writing…',
      groupSettings: 'Group Info', groupName: 'Group Name', groupAnn: 'Notice',
      remarkLabel: 'Alias (Private)', tagLabel: 'Tag', tagPh: 'e.g. Team',
      memoField: 'Private Note', clearConv: 'Clear History',
      newConnTitle: 'New Connection', peerHandleLabel: 'Target @username', peerHandlePh: '4-15 lowercase chars',
      verifyNoteLabel: 'Note (Optional)', verifyNotePh: 'Say hi…',
      groupNamePh: 'At least 2 chars', pickMembers: 'Members', noPickMembers: 'No contacts available',
      forwardTitle: 'Quote to Chat', noForwardConv: 'No active chats', sharedPost: 'Shared a post',
      busySaveProfile: 'Saving…', busySaveNote: 'Saving…', busySendReq: 'Sending…',
      busyCreateGroup: 'Creating…', busyAccept: 'Accepting…', busyIgnore: 'Ignoring…',
      busyBlock: 'Updating…', busyDelete: 'Removing…', busyPost: 'Posting…',
      busyPrune: 'Pruning…', busyClear: 'Clearing…', busyForward: 'Sending…',
      toastSynced: 'Synced', copyTip: 'Copy', toastCopied: 'Copied', attachTip: 'Attach doc or image (≤40KB)', moreMenuTip: 'More',
      e2eeTip: 'End-to-End Encrypted', e2eeToast: 'Messages are end-to-end encrypted and stored locally on your device.',
      aiAskTip: 'Ask AI', aiAskTitle: 'Ask Assistant', aiAskPh: 'Ask to translate, summarize, or draft a reply…',
      aiThinking: 'Thinking…', aiInsertBtn: 'Use in Chat', aiNoModel: 'No AI model configured yet. Please set an API Key in Settings.', aiFailed: 'AI request failed. Please try again.', aiPrivacyNote: 'Note: Selected text is sent to your configured AI model and leaves E2EE.', decryptFailedMsg: 'Encrypted with a previous device key and cannot be decrypted here (new messages work normally).', downloadTip: 'Download', previewTip: 'Preview',
      errFileTooLarge: 'Document must be 40 KB or smaller', errUnsupportedFile: 'Only images and MD / text files (≤40KB) are supported', errImgCompressFail: 'Failed to process image', toastProfileSaved: 'Profile saved', toastNoteSaved: 'Note saved',
      toastGroupUpdated: 'Group updated', toastReqSent: 'Request sent', toastGroupCreated: 'Group created',
      toastAccepted: 'Contact added', toastIgnored: 'Ignored', toastBlocked: 'Blocked', toastUnblocked: 'Unblocked',
      toastRemoved: 'Contact removed', toastPosted: 'Posted', toastSavedMem: 'Saved to Memory',
      toastForwarded: 'Sent to {name}', toastPruned: 'Pruned {n} messages',
      toastClearedConv: 'Chat history cleared', toastClearedAll: 'Social cache cleared',
      toastNoPeer: 'No other members in room', toastNeedAuth: 'Please sign in', toastNeedUser: 'Set @username first',
      confirmRemove: 'Remove {name}? This will permanently delete both local chat history and contact info.',
      blockedByPeerChip: 'Restricted', deletedByPeerChip: 'Removed',
      bannerBlockedByMe: 'You blocked this contact. Unblock to send messages again.',
      bannerBlockedByPeer: 'You have been blocked by this contact and cannot send messages.',
      bannerDeletedByPeer: 'This contact has removed you. Messages can no longer be sent.',
      removeAllBtn: 'Delete All', confirmRemoveTitle: 'Remove Contact', confirmBlockTitle: 'Block Contact', confirmBlock: 'Block {name}? Neither of you will be able to send messages until unblocked.', confirmClearConvTitle: 'Clear Chat History', confirmClearAllTitle: 'Clear Social Cache', deleteCta: 'Delete', clearCta: 'Clear',
      friendsCountFooter: '{n} / {max} Friends', friendsFilterFooter: 'Showing {shown} of {total} friends', errContactLimit: 'Contact limit reached ({max} max)', errPeerContactLimit: 'This user has reached the contact limit ({max} max)', paidHandleTip: 'Reserved Handle', paidHandleTipAt: 'Reserved Handle · {date}', paidUnlockedSub: 'Since {date}', paidPerkGate: 'Claim a unique username to enable your reserved handle mark.', paidPerkSample: '@yourname', replyTip: 'Reply', replyingTo: 'Replying to {name}', recallTip: 'Recall', recallConfirmTitle: 'Recall Message', recallConfirmMsg: 'Recall this message for both you and the recipient?', recalledByMe: 'You recalled a message', recalledByPeer: 'Message was recalled', recallExpired: 'Messages older than 2 minutes cannot be recalled', toastRecalled: 'Message recalled', deleteMsgTip: 'Delete', deleteMsgConfirmTitle: 'Delete Message', deleteMsgConfirmMsg: 'Delete this message from your device only?', toastMsgDeleted: 'Message deleted', pinConv: 'Pin chat', unpinConv: 'Unpin chat', muteConv: 'Mute notifications', unmuteConv: 'Unmute notifications', draftPrefix: '[Draft]', chatLoadingBanner: 'Loading messages…', chatOfflineBanner: 'Offline — unable to receive new messages', chatDisconnectedBanner: 'Connection lost — messages may not be synced', chatRetryBtn: 'Retry',
      errConfig: 'Social API URL is not configured', errNetwork: 'Network error. Please try again.', errUnauthorized: 'Session expired. Please sign in again.',
      errNotFound: 'User or record not found', errSelfAdd: 'You cannot add yourself', errAlreadyFriends: 'Already in your contacts',
      errBlocked: 'Action blocked by privacy settings', errNotConnected: 'Connection removed. Cannot send messages.',
      errHandleTaken: 'This @username is already taken', errInvalidHandle: '@username must be 4–15 lowercase letters, digits, or _',
      errStageLocked: 'This feature is not enabled yet', errKvNotBound: 'Social storage is not configured', errTooLarge: 'Payload too large', errGeneric: 'Request failed. Please try again.',
      confirmClearConv: 'Clear local messages in this chat?',
      confirmClearAll: 'Clear local social cache for this account? Workspace data is untouched.'
    },
    'ja': {
      navSocial: 'ソーシャル', navPublic: '広場',
      editBtn: '編集', backTip: '戻る',
      contacts: '連絡先', groups: 'グループ', all: 'すべて',
      reqTitle: '申請', reqIn: '受信', reqOut: '送信',
      accept: '承認', ignore: '無視', waiting: '保留中',
      noReqIn: '受信申請なし', noReqOut: '送信申請なし',
      addTab: '追加', groupTab: 'グループ',
      searchPh: '連絡先を検索', msgPh: 'メッセージ…', postPh: '公開メモや進捗を投稿…',
      topicAll: 'すべて', topicProduct: '製品', topicTech: '技術', topicNotes: 'メモ',
      send: '送信', post: '投稿', save: '保存', cancel: 'キャンセル', close: '閉じる', confirm: '確定',
      like: 'いいね', quote: '引用', saveMem: '保存',
      note: 'メモ', block: 'ブロック', unblock: '解除', remove: '削除',
      blocked: 'ブロック中', groupBadge: '群', members: '{n}人',
      refreshTip: '同期', newTip: '追加', noteTip: '詳細', storageTip: 'ストレージ', reqTip: '申請',
      loadingAuthTitle: '認証中…', loadingAuthDesc: 'ログイン状態を確認しています。',
      loginTitle: '{space}にはログインが必要', loginDesc: 'エンドツーエンド暗号化チャット with AI', loginCta: 'ログイン',
      needUserTitle: '@username が必要です', needUserDesc: 'ソーシャル機能を使うには @username を設定してください。', needUserCta: '設定へ',
      loadingList: '読込中…', loadingSync: '同期中…',
      emptyContacts: '連絡先がありません', emptyContactsHint: '上の + から @username で追加',
      emptySearch: '該当なし', emptyChatReady: 'メッセージを送ってみましょう', emptyFeed: '投稿なし',
      loadMore: '過去の履歴', noBio: '右上の編集アイコンから自己紹介を設定',
      storageTitle: '独立DB', storageSub: 'メインデータと分離保存。上限なし。',
      prune30: '30日整理', clearCache: '全消去', statsUnit: '{n}件 · {size}', counting: '集計中…',
      editProfileTitle: 'プロフィール編集', uploadAvatar: '写真を選択', resetUidAvatar: 'UID 戻す', avatarHint: '256×256 に自動調整',
      handleLabel: '@username（連携済）', nameLabel: '表示名', bioField: '自己紹介', statusField: 'ステータス', statusPh: '例：執筆中',
      groupSettings: 'グループ設定', groupName: 'グループ名', groupAnn: 'お知らせ',
      remarkLabel: '表示名メモ（自分のみ）', tagLabel: 'タグ', tagPh: '例：チーム',
      memoField: 'メモ', clearConv: '履歴消去',
      newConnTitle: '新規追加', peerHandleLabel: '相手の @username', peerHandlePh: '小文字英数 4-15文字',
      verifyNoteLabel: '一言（任意）', verifyNotePh: 'こんにちは…',
      groupNamePh: '2文字以上', pickMembers: 'メンバー', noPickMembers: '連絡先なし',
      forwardTitle: 'チャットへ引用', noForwardConv: 'チャットなし', sharedPost: '投稿を共有',
      busySaveProfile: '保存中…', busySaveNote: '保存中…', busySendReq: '送信中…',
      busyCreateGroup: '作成中…', busyAccept: '承認中…', busyIgnore: '処理中…',
      busyBlock: '処理中…', busyDelete: '削除中…', busyPost: '投稿中…',
      busyPrune: '整理中…', busyClear: '消去中…', busyForward: '送信中…',
      toastSynced: '同期完了', copyTip: 'コピー', toastCopied: 'コピーしました', attachTip: 'ファイル・画像 (40KB以下)', moreMenuTip: 'その他',
      e2eeTip: 'エンドツーエンド暗号化', e2eeToast: 'この会話はエンドツーエンド暗号化で保護され、端末内に保存されます。',
      aiAskTip: 'AI に聞く', aiAskTitle: 'アシスタントに聞く', aiAskPh: '翻訳・要約・返信案の作成などを入力…',
      aiThinking: '生成中…', aiInsertBtn: '入力欄へ挿入', aiNoModel: 'モデルが未設定です。右上の設定から API Key を設定してください。', aiFailed: 'AI の呼び出しに失敗しました', aiPrivacyNote: '注：選択した内容は設定済みの AI モデルへ送信されます（E2EE 対象外）。', decryptFailedMsg: '以前の端末キーで暗号化されたため復号できません（新しいメッセージには影響しません）', downloadTip: '保存', previewTip: 'プレビュー',
      errFileTooLarge: 'ファイルは 40 KB 以下にしてください', errUnsupportedFile: '画像または MD・テキスト (40KB以下) のみ対応', errImgCompressFail: '画像の処理に失敗しました', toastProfileSaved: '保存しました', toastNoteSaved: 'メモを保存しました',
      toastGroupUpdated: '更新しました', toastReqSent: '申請を送信しました', toastGroupCreated: 'グループ作成完了',
      toastAccepted: '連絡先に追加しました', toastIgnored: '無視しました', toastBlocked: 'ブロックしました', toastUnblocked: '解除しました',
      toastRemoved: '削除しました', toastPosted: '投稿しました', toastSavedMem: 'メモリに保存しました',
      toastForwarded: '{name} に送信しました', toastPruned: '{n}件を整理しました',
      toastClearedConv: '履歴を消去しました', toastClearedAll: 'キャッシュを消去しました',
      toastNoPeer: '他のメンバーがいません', toastNeedAuth: 'ログインしてください', toastNeedUser: '@username を設定してください',
      confirmRemove: '{name} を削除しますか？ローカルの会話履歴と連絡先情報が同時に削除されます。',
      blockedByPeerChip: '制限中', deletedByPeerChip: '解除済',
      bannerBlockedByMe: 'この連絡先をブロック中です。解除すると送信できます。',
      bannerBlockedByPeer: '相手にブロックされているため送信できません。',
      bannerDeletedByPeer: '相手が連絡先を削除したため送信できません。',
      removeAllBtn: '履歴と連絡先を削除', confirmRemoveTitle: '連絡先を削除', confirmBlockTitle: '連絡先をブロック', confirmBlock: '{name} をブロックしますか？解除するまで互いにメッセージを送信できません。', confirmClearConvTitle: '履歴を消去', confirmClearAllTitle: 'キャッシュを消去', deleteCta: '削除', clearCta: '消去',
      friendsCountFooter: '友だち {n} / {max} 人', friendsFilterFooter: '{total} 人中 {shown} 人を表示', errContactLimit: '友だちの上限（{max}人）に達しました', errPeerContactLimit: '相手の友だち数が上限（{max}人）に達しています', paidHandleTip: '専用ハンドル', paidHandleTipAt: '専用ハンドル · {date}', paidUnlockedSub: '{date} 登録', paidPerkGate: 'ユーザー名を登録すると専用マークが表示されます。', paidPerkSample: '@yourname', replyTip: '引用返信', replyingTo: '{name} へ返信', recallTip: '送信取消', recallConfirmTitle: '送信を取り消す', recallConfirmMsg: 'このメッセージの送信を取り消しますか？相手からも見えなくなります。', recalledByMe: 'メッセージの送信を取り消しました', recalledByPeer: '相手が送信を取り消しました', recallExpired: '送信から2分を超えたメッセージは取り消せません', toastRecalled: '送信を取り消しました', deleteMsgTip: '削除', deleteMsgConfirmTitle: 'メッセージを削除', deleteMsgConfirmMsg: 'この端末からのみ削除します。相手の履歴には残ります。', toastMsgDeleted: '削除しました', pinConv: 'ピン留め', unpinConv: 'ピン留め解除', muteConv: '通知をミュート', unmuteConv: 'ミュート解除', draftPrefix: '[下書き]', chatLoadingBanner: 'メッセージを読み込み中…', chatOfflineBanner: 'オフライン — 新着メッセージを受信できません', chatDisconnectedBanner: '接続が切れました — 同期されていない可能性があります', chatRetryBtn: '再試行',
      errConfig: 'ソーシャル API が未設定です', errNetwork: 'ネットワークエラーが発生しました', errUnauthorized: '再ログインしてください',
      errNotFound: 'ユーザーまたはデータが見つかりません', errSelfAdd: '自分自身は追加できません', errAlreadyFriends: 'すでに連絡先に追加されています',
      errBlocked: 'ブロック中のため操作できません', errNotConnected: '連絡先が解除されているため送信できません',
      errHandleTaken: 'この @username は既に使用されています', errInvalidHandle: '@username は小文字英数字と _ で 4–15 文字です',
      errStageLocked: 'この機能は現在利用できません', errKvNotBound: 'ストレージが未設定です', errTooLarge: 'データが大きすぎます', errGeneric: '操作に失敗しました',
      confirmClearConv: 'このチャットのローカル履歴を消去しますか？',
      confirmClearAll: 'ローカルのソーシャル履歴をすべて消去しますか？'
    },
    'ko': {
      navSocial: '소셜', navPublic: '피드',
      editBtn: '편집', backTip: '뒤로',
      contacts: '연락처', groups: '그룹', all: '전체',
      reqTitle: '요청', reqIn: '받은', reqOut: '보낸',
      accept: '수락', ignore: '무시', waiting: '대기 중',
      noReqIn: '받은 요청 없음', noReqOut: '보낸 요청 없음',
      addTab: '추가', groupTab: '그룹',
      searchPh: '연락처 검색', msgPh: '메시지…', postPh: '생각이나 메모 공유…',
      topicAll: '전체', topicProduct: '제품', topicTech: '기술', topicNotes: '노트',
      send: '전송', post: '게시', save: '저장', cancel: '취소', close: '닫기', confirm: '확인',
      like: '좋아요', quote: '인용', saveMem: '저장',
      note: '메모', block: '차단', unblock: '해제', remove: '삭제',
      blocked: '차단됨', groupBadge: '그룹', members: '{n}명',
      refreshTip: '동기화', newTip: '추가', noteTip: '정보', storageTip: '저장소', reqTip: '요청',
      loadingAuthTitle: '인증 확인 중…', loadingAuthDesc: '로그인 상태를 확인하고 있습니다.',
      loginTitle: '{space} 로그인 필요', loginDesc: '종단간 암호화 채팅 with AI', loginCta: '로그인',
      needUserTitle: '@username 설정 필요', needUserDesc: '소셜 기능을 사용하려면 @username을 설정하세요.', needUserCta: '설정하기',
      loadingList: '불러오는 중…', loadingSync: '동기화 중…',
      emptyContacts: '연락처 없음', emptyContactsHint: '위 + 버튼으로 @username 추가',
      emptySearch: '결과 없음', emptyChatReady: '첫 메시지를 보내보세요', emptyFeed: '게시물 없음',
      loadMore: '이전 메시지', noBio: '편집 아이콘을 눌러 소개를 작성하세요',
      storageTitle: '독립 DB', storageSub: '메인 데이터와 분리 보관. 제한 없음.',
      prune30: '30일 정리', clearCache: '초기화', statsUnit: '{n}건 · {size}', counting: '계산 중…',
      editProfileTitle: '프로필 편집', uploadAvatar: '사진 업로드', resetUidAvatar: 'UID 복원', avatarHint: '256×256 자동 크롭',
      handleLabel: '@username (연동됨)', nameLabel: '이름', bioField: '소개', statusField: '상태', statusPh: '예: 작업 중',
      groupSettings: '그룹 설정', groupName: '그룹명', groupAnn: '공지',
      remarkLabel: '별칭 (나만 보기)', tagLabel: '태그', tagPh: '예: 동료',
      memoField: '메모', clearConv: '기록 삭제',
      newConnTitle: '새 연결', peerHandleLabel: '상대 @username', peerHandlePh: '소문자/숫자 4-15자',
      verifyNoteLabel: '메모 (선택)', verifyNotePh: '인사말…',
      groupNamePh: '2자 이상', pickMembers: '멤버 선택', noPickMembers: '연락처 없음',
      forwardTitle: '대화로 인용', noForwardConv: '대화 없음', sharedPost: '게시물 공유',
      busySaveProfile: '저장 중…', busySaveNote: '저장 중…', busySendReq: '전송 중…',
      busyCreateGroup: '생성 중…', busyAccept: '수락 중…', busyIgnore: '처리 중…',
      busyBlock: '처리 중…', busyDelete: '삭제 중…', busyPost: '게시 중…',
      busyPrune: '정리 중…', busyClear: '초기화 중…', busyForward: '전송 중…',
      toastSynced: '동기화됨', copyTip: '복사', toastCopied: '복사됨', attachTip: '문서 또는 이미지 (≤40KB)', moreMenuTip: '더보기',
      e2eeTip: '종단간 암호화', e2eeToast: '이 대화는 종단간 암호화로 보호되며 기기에 로컬 저장됩니다.',
      aiAskTip: 'AI에게 묻기', aiAskTitle: '어시스턴트에게 묻기', aiAskPh: '번역, 요약 또는 답장 초안 등을 입력하세요…',
      aiThinking: '생각 중…', aiInsertBtn: '입력창에 넣기', aiNoModel: '설정된 AI 모델이 없습니다. 설정에서 API Key를 먼저 입력하세요.', aiFailed: '모델 호출에 실패했습니다', aiPrivacyNote: '참고: 선택한 내용은 설정된 AI 모델로 전송되며 종단간 암호화 범위를 벗어납니다.', decryptFailedMsg: '이전 기기 키로 암호화되어 현재 기기에서 복호화할 수 없습니다 (새 메시지는 정상 작동).', downloadTip: '다운로드', previewTip: '미리보기',
      errFileTooLarge: '문서는 40 KB 이하여야 합니다', errUnsupportedFile: '이미지 및 MD / 텍스트 문서(≤40KB)만 지원합니다', errImgCompressFail: '이미지 처리에 실패했습니다', toastProfileSaved: '저장됨', toastNoteSaved: '메모 저장됨',
      toastGroupUpdated: '그룹 업데이트됨', toastReqSent: '요청 보냄', toastGroupCreated: '그룹 생성됨',
      toastAccepted: '연락처 추가됨', toastIgnored: '무시됨', toastBlocked: '차단됨', toastUnblocked: '차단 해제됨',
      toastRemoved: '삭제됨', toastPosted: '게시됨', toastSavedMem: '메모리에 저장됨',
      toastForwarded: '{name}님에게 전송됨', toastPruned: '{n}건 정리됨',
      toastClearedConv: '대화 기록 삭제됨', toastClearedAll: '소셜 캐시 초기화됨',
      toastNoPeer: '다른 멤버가 없습니다', toastNeedAuth: '로그인 필요', toastNeedUser: '@username 설정 필요',
      confirmRemove: '{name}님을 삭제할까요? 로컬 대화 기록과 연락처 정보가 함께 삭제됩니다.',
      blockedByPeerChip: '차단됨', deletedByPeerChip: '해제됨',
      bannerBlockedByMe: '차단한 연락처입니다. 해제 후 메시지를 보낼 수 있습니다.',
      bannerBlockedByPeer: '상대방에게 차단되어 메시지를 보낼 수 없습니다.',
      bannerDeletedByPeer: '상대방이 친구 관계를 해제하여 전송할 수 없습니다.',
      removeAllBtn: '기록 및 연락처 삭제', confirmRemoveTitle: '연락처 삭제', confirmBlockTitle: '연락처 차단', confirmBlock: '{name}님을 차단할까요? 해제하기 전까지 서로 메시지를 보낼 수 없습니다.', confirmClearConvTitle: '대화 기록 삭제', confirmClearAllTitle: '소셜 캐시 초기화', deleteCta: '삭제', clearCta: '초기화',
      friendsCountFooter: '친구 {n} / {max}명', friendsFilterFooter: '전체 {total}명 중 {shown}명 표시', errContactLimit: '친구 최대 인원({max}명)에 도달했습니다', errPeerContactLimit: '상대방의 친구 수가 최대 인원({max}명)에 도달했습니다', paidHandleTip: '전용 핸들', paidHandleTipAt: '전용 핸들 · {date}', paidUnlockedSub: '{date} 등록', paidPerkGate: '사용자 이름을 등록하면 전용 마크가 표시됩니다.', paidPerkSample: '@yourname', replyTip: '답장', replyingTo: '{name}님에게 답장', recallTip: '전송 취소', recallConfirmTitle: '메시지 전송 취소', recallConfirmMsg: '이 메시지의 전송을 취소할까요? 상대방에게도 표시되지 않습니다.', recalledByMe: '메시지 전송을 취소했습니다', recalledByPeer: '상대방이 메시지를 취소했습니다', recallExpired: '전송 후 2분이 지난 메시지는 취소할 수 없습니다', toastRecalled: '전송 취소됨', deleteMsgTip: '삭제', deleteMsgConfirmTitle: '메시지 삭제', deleteMsgConfirmMsg: '내 기기에서만 이 메시지를 삭제합니다.', toastMsgDeleted: '삭제됨', pinConv: '상단 고정', unpinConv: '고정 해제', muteConv: '알림 끄기', unmuteConv: '알림 켜기', draftPrefix: '[임시저장]', chatLoadingBanner: '메시지 불러오는 중…', chatOfflineBanner: '오프라인 — 새 메시지를 받을 수 없습니다', chatDisconnectedBanner: '연결이 끊어졌습니다 — 동기화되지 않았을 수 있습니다', chatRetryBtn: '재시도',
      errConfig: '소셜 API 주소가 설정되지 않았습니다', errNetwork: '네트워크 오류가 발생했습니다', errUnauthorized: '다시 로그인해 주세요',
      errNotFound: '사용자 또는 기록을 찾을 수 없습니다', errSelfAdd: '자신은 추가할 수 없습니다', errAlreadyFriends: '이미 등록된 연락처입니다',
      errBlocked: '차단 상태여서 진행할 수 없습니다', errNotConnected: '친구 관계가 해제되어 전송할 수 없습니다',
      errHandleTaken: '이미 사용 중인 @username입니다', errInvalidHandle: '@username은 소문자/숫자/_ 4~15자여야 합니다',
      errStageLocked: '아직 열리지 않은 기능입니다', errKvNotBound: '소셜 저장소가 준비되지 않았습니다', errTooLarge: '내용이 너무 큽니다', errGeneric: '요청에 실패했습니다',
      confirmClearConv: '이 대화의 로컬 기록을 삭제할까요?',
      confirmClearAll: '이 계정의 로컬 소셜 캐시를 초기화할까요?'
    },
    'fr': {
      navSocial: 'Social', navPublic: 'Flux',
      editBtn: 'Éditer', backTip: 'Retour',
      contacts: 'Contacts', groups: 'Groupes', all: 'Tout',
      reqTitle: 'Demandes', reqIn: 'Reçues', reqOut: 'Envoyées',
      accept: 'Accepter', ignore: 'Ignorer', waiting: 'En attente',
      noReqIn: 'Aucune demande reçue', noReqOut: 'Aucune demande envoyée',
      addTab: 'Ajouter', groupTab: 'Groupe',
      searchPh: 'Rechercher', msgPh: 'Message…', postPh: 'Partager une idée…',
      topicAll: 'Tout', topicProduct: 'Produit', topicTech: 'Tech', topicNotes: 'Notes',
      send: 'Envoyer', post: 'Publier', save: 'Sauver', cancel: 'Annuler', close: 'Fermer', confirm: 'Valider',
      like: 'Aimer', quote: 'Citer', saveMem: 'Sauver',
      note: 'Note', block: 'Bloquer', unblock: 'Débloquer', remove: 'Retirer',
      blocked: 'Bloqué', groupBadge: 'G', members: '{n} membres',
      refreshTip: 'Sync', newTip: 'Ajouter', noteTip: 'Infos', storageTip: 'Stockage', reqTip: 'Demandes',
      loadingAuthTitle: 'Chargement…', loadingAuthDesc: 'Vérification de votre session.',
      loginTitle: 'Connexion requise', loginDesc: 'Messagerie chiffrée de bout en bout avec IA.', loginCta: 'Connexion',
      needUserTitle: '@username requis', needUserDesc: 'Définissez un @username unique pour activer Social.', needUserCta: 'Définir',
      loadingList: 'Chargement…', loadingSync: 'Sync…',
      emptyContacts: 'Aucun contact', emptyContactsHint: 'Cliquez sur + pour ajouter via @username',
      emptySearch: 'Aucun résultat', emptyChatReady: 'Envoyez un premier message', emptyFeed: 'Aucun post',
      loadMore: 'Plus anciens', noBio: 'Cliquez sur Éditer pour compléter votre bio',
      storageTitle: 'Base sociale', storageSub: 'IndexedDB isolée, sans limite.',
      prune30: 'Purger 30j', clearCache: 'Vider', statsUnit: '{n} msgs · {size}', counting: 'Calcul…',
      editProfileTitle: 'Éditer profil', uploadAvatar: 'Photo', resetUidAvatar: 'Avatar UID', avatarHint: 'Recadré en 256×256',
      handleLabel: '@username (Lié)', nameLabel: 'Nom', bioField: 'Bio', statusField: 'Statut', statusPh: 'Ex. En rédaction',
      groupSettings: 'Groupe', groupName: 'Nom', groupAnn: 'Annonce',
      remarkLabel: 'Surnom (Privé)', tagLabel: 'Tag', tagPh: 'Ex. Équipe',
      memoField: 'Note privée', clearConv: 'Vider',
      newConnTitle: 'Nouveau', peerHandleLabel: '@username', peerHandlePh: '4-15 caractères minuscules',
      verifyNoteLabel: 'Note (Optionnel)', verifyNotePh: 'Bonjour…',
      groupNamePh: '2 caractères min.', pickMembers: 'Membres', noPickMembers: 'Aucun contact',
      forwardTitle: 'Citer vers', noForwardConv: 'Aucun chat actif', sharedPost: 'Post partagé',
      busySaveProfile: 'Sauvegarde…', busySaveNote: 'Sauvegarde…', busySendReq: 'Envoi…',
      busyCreateGroup: 'Création…', busyAccept: 'Validation…', busyIgnore: 'Traitement…',
      busyBlock: 'Mise à jour…', busyDelete: 'Suppression…', busyPost: 'Publication…',
      busyPrune: 'Purge…', busyClear: 'Nettoyage…', busyForward: 'Envoi…',
      toastSynced: 'Synchronisé', copyTip: 'Copier', toastCopied: 'Copié', attachTip: 'Document ou image (≤40 Ko)', moreMenuTip: 'Plus',
      e2eeTip: 'Chiffré de bout en bout', e2eeToast: 'Messages chiffrés de bout en bout et stockés localement.',
      aiAskTip: 'Demander à l’IA', aiAskTitle: 'Assistant IA', aiAskPh: 'Traduire, résumer ou rédiger une réponse…',
      aiThinking: 'Réflexion…', aiInsertBtn: 'Insérer', aiNoModel: 'Aucun modèle IA configuré. Ajoutez une clé API dans les paramètres.', aiFailed: 'Échec de l’appel IA', aiPrivacyNote: 'Note : Le contenu sélectionné est envoyé à votre modèle IA (hors E2EE).', decryptFailedMsg: 'Chiffré avec une ancienne clé d’appareil et illisible ici (les nouveaux messages fonctionnent normalement).', downloadTip: 'Télécharger', previewTip: 'Aperçu',
      errFileTooLarge: 'Le document ne doit pas dépasser 40 Ko', errUnsupportedFile: 'Seuls les images et fichiers MD / texte (≤40 Ko) sont pris en charge', errImgCompressFail: 'Échec du traitement de l’image', toastProfileSaved: 'Profil enregistré', toastNoteSaved: 'Note enregistrée',
      toastGroupUpdated: 'Groupe mis à jour', toastReqSent: 'Demande envoyée', toastGroupCreated: 'Groupe créé',
      toastAccepted: 'Contact ajouté', toastIgnored: 'Ignoré', toastBlocked: 'Bloqué', toastUnblocked: 'Débloqué',
      toastRemoved: 'Contact retiré', toastPosted: 'Publié', toastSavedMem: 'Enregistré',
      toastForwarded: 'Envoyé à {name}', toastPruned: '{n} purgés',
      toastClearedConv: 'Historique vidé', toastClearedAll: 'Cache vidé',
      toastNoPeer: 'Aucun autre membre', toastNeedAuth: 'Connexion requise', toastNeedUser: '@username requis',
      confirmRemove: 'Retirer {name} ? L’historique local et le contact seront définitivement supprimés.',
      blockedByPeerChip: 'Restreint', deletedByPeerChip: 'Retiré',
      bannerBlockedByMe: 'Vous avez bloqué ce contact. Débloquez-le pour écrire.',
      bannerBlockedByPeer: 'Ce contact vous a bloqué. Envoi impossible.',
      bannerDeletedByPeer: 'Ce contact vous a retiré. Envoi impossible.',
      removeAllBtn: 'Tout supprimer', confirmRemoveTitle: 'Retirer le contact', confirmBlockTitle: 'Bloquer le contact', confirmBlock: 'Bloquer {name} ? Aucun message ne pourra être envoyé tant que le blocage est actif.', confirmClearConvTitle: 'Vider l’historique', confirmClearAllTitle: 'Vider le cache', deleteCta: 'Supprimer', clearCta: 'Vider',
      friendsCountFooter: '{n} / {max} amis', friendsFilterFooter: '{shown} sur {total} amis', errContactLimit: 'Limite de contacts atteinte ({max} max)', errPeerContactLimit: 'Cet utilisateur a atteint sa limite de contacts ({max} max)', paidHandleTip: 'Pseudo réservé', paidHandleTipAt: 'Pseudo réservé · {date}', paidUnlockedSub: 'Depuis le {date}', paidPerkGate: 'Enregistrez un pseudo unique pour activer votre marque dédiée.', paidPerkSample: '@yourname', replyTip: 'Répondre', replyingTo: 'Réponse à {name}', recallTip: 'Retirer', recallConfirmTitle: 'Retirer le message', recallConfirmMsg: 'Retirer ce message pour vous et le destinataire ?', recalledByMe: 'Vous avez retiré un message', recalledByPeer: 'Message retiré', recallExpired: 'Impossible de retirer après 2 minutes', toastRecalled: 'Message retiré', deleteMsgTip: 'Supprimer', deleteMsgConfirmTitle: 'Supprimer le message', deleteMsgConfirmMsg: 'Supprimer ce message uniquement sur cet appareil ?', toastMsgDeleted: 'Message supprimé', pinConv: 'Épingler', unpinConv: 'Désépingler', muteConv: 'Couper le son', unmuteConv: 'Rétablir le son', draftPrefix: '[Brouillon]', chatLoadingBanner: 'Chargement des messages…', chatOfflineBanner: 'Hors ligne — impossible de recevoir de nouveaux messages', chatDisconnectedBanner: 'Connexion interrompue — synchronisation en attente', chatRetryBtn: 'Réessayer',
      errConfig: 'API sociale non configurée', errNetwork: 'Erreur réseau. Réessayez.', errUnauthorized: 'Session expirée. Reconnectez-vous.',
      errNotFound: 'Utilisateur introuvable', errSelfAdd: 'Impossible de vous ajouter', errAlreadyFriends: 'Déjà dans vos contacts',
      errBlocked: 'Action bloquée', errNotConnected: 'Relation supprimée, envoi impossible',
      errHandleTaken: 'Ce @username est déjà pris', errInvalidHandle: '@username : 4–15 minuscules, chiffres ou _',
      errStageLocked: 'Fonctionnalité non activée', errKvNotBound: 'Stockage social indisponible', errTooLarge: 'Contenu trop volumineux', errGeneric: 'Échec de la requête',
      confirmClearConv: 'Vider l’historique local de ce chat ?',
      confirmClearAll: 'Vider le cache social local de ce compte ?'
    },
    'es': {
      navSocial: 'Social', navPublic: 'Muro',
      editBtn: 'Editar', backTip: 'Volver',
      contacts: 'Contactos', groups: 'Grupos', all: 'Todo',
      reqTitle: 'Solicitudes', reqIn: 'Recibidas', reqOut: 'Enviadas',
      accept: 'Aceptar', ignore: 'Ignorar', waiting: 'Pendiente',
      noReqIn: 'Sin solicitudes recibidas', noReqOut: 'Sin solicitudes enviadas',
      addTab: 'Añadir', groupTab: 'Grupo',
      searchPh: 'Buscar', msgPh: 'Mensaje…', postPh: 'Comparte una idea…',
      topicAll: 'Todo', topicProduct: 'Producto', topicTech: 'Tech', topicNotes: 'Notas',
      send: 'Enviar', post: 'Publicar', save: 'Guardar', cancel: 'Cancelar', close: 'Cerrar', confirm: 'Confirmar',
      like: 'Me gusta', quote: 'Citar', saveMem: 'Guardar',
      note: 'Nota', block: 'Bloquear', unblock: 'Desbloquear', remove: 'Eliminar',
      blocked: 'Bloqueado', groupBadge: 'G', members: '{n} miembros',
      refreshTip: 'Sync', newTip: 'Añadir', noteTip: 'Info', storageTip: 'Almacén', reqTip: 'Solicitudes',
      loadingAuthTitle: 'Cargando…', loadingAuthDesc: 'Verificando tu sesión.',
      loginTitle: 'Inicia sesión', loginDesc: 'Chat cifrado de extremo a extremo con IA.', loginCta: 'Entrar',
      needUserTitle: 'Falta @username', needUserDesc: 'Configura un @username único para usar Social.', needUserCta: 'Configurar',
      loadingList: 'Cargando…', loadingSync: 'Sincronizando…',
      emptyContacts: 'Sin contactos', emptyContactsHint: 'Pulsa + para añadir por @username',
      emptySearch: 'Sin resultados', emptyChatReady: 'Envía el primer mensaje', emptyFeed: 'Sin publicaciones',
      loadMore: 'Anteriores', noBio: 'Pulsa Editar para completar tu bio',
      storageTitle: 'BD Social', storageSub: 'IndexedDB aislada, sin límite.',
      prune30: 'Limpiar 30d', clearCache: 'Vaciar', statsUnit: '{n} msgs · {size}', counting: 'Calculando…',
      editProfileTitle: 'Editar perfil', uploadAvatar: 'Subir foto', resetUidAvatar: 'Avatar UID', avatarHint: 'Recorte automático 256×256',
      handleLabel: '@username (Vinculado)', nameLabel: 'Nombre', bioField: 'Bio', statusField: 'Estado', statusPh: 'Ej. Escribiendo',
      groupSettings: 'Grupo', groupName: 'Nombre', groupAnn: 'Aviso',
      remarkLabel: 'Alias (Privado)', tagLabel: 'Etiqueta', tagPh: 'Ej. Equipo',
      memoField: 'Nota privada', clearConv: 'Vaciar',
      newConnTitle: 'Nuevo', peerHandleLabel: '@username', peerHandlePh: '4-15 minúsculas/números',
      verifyNoteLabel: 'Nota (Opcional)', verifyNotePh: 'Hola…',
      groupNamePh: 'Mínimo 2 letras', pickMembers: 'Miembros', noPickMembers: 'Sin contactos',
      forwardTitle: 'Citar en chat', noForwardConv: 'Sin chats activos', sharedPost: 'Publicación compartida',
      busySaveProfile: 'Guardando…', busySaveNote: 'Guardando…', busySendReq: 'Enviando…',
      busyCreateGroup: 'Creando…', busyAccept: 'Aceptando…', busyIgnore: 'Ignorando…',
      busyBlock: 'Actualizando…', busyDelete: 'Eliminando…', busyPost: 'Publicando…',
      busyPrune: 'Limpiando…', busyClear: 'Vaciando…', busyForward: 'Enviando…',
      toastSynced: 'Sincronizado', copyTip: 'Copiar', toastCopied: 'Copiado', attachTip: 'Documento o imagen (≤40 KB)', moreMenuTip: 'Más',
      e2eeTip: 'Cifrado de extremo a extremo', e2eeToast: 'Mensajes cifrados de extremo a extremo y guardados localmente.',
      aiAskTip: 'Preguntar a IA', aiAskTitle: 'Asistente IA', aiAskPh: 'Traducir, resumir o redactar una respuesta…',
      aiThinking: 'Pensando…', aiInsertBtn: 'Usar en chat', aiNoModel: 'No hay modelo IA configurado. Configura tu API Key en Ajustes.', aiFailed: 'Error al llamar al modelo', aiPrivacyNote: 'Nota: El texto seleccionado se envía a tu modelo de IA (fuera de E2EE).', decryptFailedMsg: 'Cifrado con una clave de dispositivo anterior; no se puede descifrar aquí (los nuevos mensajes funcionan con normalidad).', downloadTip: 'Descargar', previewTip: 'Vista previa',
      errFileTooLarge: 'El documento no puede superar los 40 KB', errUnsupportedFile: 'Solo se admiten imágenes y archivos MD / texto (≤40 KB)', errImgCompressFail: 'Error al procesar la imagen', toastProfileSaved: 'Perfil guardado', toastNoteSaved: 'Nota guardada',
      toastGroupUpdated: 'Grupo actualizado', toastReqSent: 'Solicitud enviada', toastGroupCreated: 'Grupo creado',
      toastAccepted: 'Contacto añadido', toastIgnored: 'Ignorado', toastBlocked: 'Bloqueado', toastUnblocked: 'Desbloqueado',
      toastRemoved: 'Contacto eliminado', toastPosted: 'Publicado', toastSavedMem: 'Guardado',
      toastForwarded: 'Enviado a {name}', toastPruned: '{n} eliminados',
      toastClearedConv: 'Historial vaciado', toastClearedAll: 'Caché vaciada',
      toastNoPeer: 'Sin otros miembros', toastNeedAuth: 'Inicia sesión', toastNeedUser: 'Configura @username',
      confirmRemove: '¿Eliminar a {name}? Se borrarán permanentemente el historial local y el contacto.',
      blockedByPeerChip: 'Restringido', deletedByPeerChip: 'Eliminado',
      bannerBlockedByMe: 'Has bloqueado a este contacto. Desbloquéalo para escribir.',
      bannerBlockedByPeer: 'Este contacto te ha bloqueado. No puedes enviar mensajes.',
      bannerDeletedByPeer: 'Este contacto te eliminó. No puedes enviar mensajes.',
      removeAllBtn: 'Borrar todo', confirmRemoveTitle: 'Eliminar contacto', confirmBlockTitle: 'Bloquear contacto', confirmBlock: '¿Bloquear a {name}? No podrán enviarse mensajes hasta que lo desbloquees.', confirmClearConvTitle: 'Vaciar historial', confirmClearAllTitle: 'Vaciar caché', deleteCta: 'Eliminar', clearCta: 'Vaciar',
      friendsCountFooter: '{n} / {max} amigos', friendsFilterFooter: 'Mostrando {shown} de {total} amigos', errContactLimit: 'Límite de contactos alcanzado ({max} máx.)', errPeerContactLimit: 'Este usuario alcanzó el límite de contactos ({max} máx.)', paidHandleTip: 'Usuario reservado', paidHandleTipAt: 'Usuario reservado · {date}', paidUnlockedSub: 'Desde {date}', paidPerkGate: 'Registra un usuario único para activar tu marca reservada.', paidPerkSample: '@yourname', replyTip: 'Responder', replyingTo: 'Respondiendo a {name}', recallTip: 'Retirar', recallConfirmTitle: 'Retirar mensaje', recallConfirmMsg: '¿Retirar este mensaje para ambos?', recalledByMe: 'Retiraste un mensaje', recalledByPeer: 'Mensaje retirado', recallExpired: 'No se puede retirar tras 2 minutos', toastRecalled: 'Mensaje retirado', deleteMsgTip: 'Eliminar', deleteMsgConfirmTitle: 'Eliminar mensaje', deleteMsgConfirmMsg: '¿Eliminar este mensaje solo en este dispositivo?', toastMsgDeleted: 'Mensaje eliminado', pinConv: 'Fijar chat', unpinConv: 'Desfijar chat', muteConv: 'Silenciar', unmuteConv: 'Activar notificaciones', draftPrefix: '[Borrador]', chatLoadingBanner: 'Cargando mensajes…', chatOfflineBanner: 'Sin conexión — no se pueden recibir mensajes nuevos', chatDisconnectedBanner: 'Conexión perdida — los mensajes pueden no estar sincronizados', chatRetryBtn: 'Reintentar',
      errConfig: 'API social no configurada', errNetwork: 'Error de red. Inténtalo de nuevo.', errUnauthorized: 'Sesión caducada. Inicia sesión.',
      errNotFound: 'Usuario no encontrado', errSelfAdd: 'No puedes añadirte a ti mismo', errAlreadyFriends: 'Ya está en tus contactos',
      errBlocked: 'Acción bloqueada', errNotConnected: 'Conexión eliminada, envío imposible',
      errHandleTaken: 'Este @username ya está en uso', errInvalidHandle: '@username: 4–15 minúsculas, números o _',
      errStageLocked: 'Función aún no disponible', errKvNotBound: 'Almacén social no disponible', errTooLarge: 'Contenido demasiado grande', errGeneric: 'Error en la solicitud',
      confirmClearConv: '¿Vaciar el historial local de este chat?',
      confirmClearAll: '¿Vaciar la caché social local de esta cuenta?'
    }
  };

  function getLang() {
    if (globalScope.UI && typeof globalScope.UI.getLangBucket5 === 'function') return globalScope.UI.getLangBucket5();
    const raw = String(document.documentElement.lang || 'en').toLowerCase();
    if (raw.startsWith('zh-tw') || raw.startsWith('zh-hk') || raw.startsWith('zh-hant')) return 'zh-TW';
    if (raw.startsWith('zh')) return 'zh-CN';
    if (raw.startsWith('ja')) return 'ja';
    if (raw.startsWith('ko')) return 'ko';
    if (raw.startsWith('fr')) return 'fr';
    if (raw.startsWith('es')) return 'es';
    return 'en';
  }

  const V40_I18N = {
    'zh-CN': {
      today: '今天', yesterday: '昨天',
      sending: '发送中…', sendFailed: '发送失败', retrySend: '重发',
      newMsgPill: '↓ {n} 条新消息',
      searchChatTip: '搜索聊天记录', searchChatPh: '搜索当前对话关键词…', noMatch: '无匹配',
      decryptHint: '对方可能更换了设备或重置了密钥', refreshKeyBtn: '刷新对方公钥', keyRefreshed: '已同步对方最新公钥，后续消息将正常加密',
      compressedTag: '已压缩',
      aiInlineTitle: '问问 Ayuni · 仅自己可见，不写入主舞台记录',
      aiInlinePh: '输入你想问 Ayuni 的问题…（仅自己可见）',
      aiPrivateBadge: '仅自己可见',
      aiLocalFootBadge: '仅本地社交可见',
      aiAssistantName: 'Ayuni 助手',
      aiQuotePrefix: '引用',
      aiFillReply: '填入回复框',
      aiFollowUp: '继续追问',
      aiFilledToast: '已填入输入框，编辑后按 Enter 发送',
      aiQuick1Lbl: '总结要点', aiQuick1Prompt: '帮我提炼这条消息的核心要点',
      aiQuick2Lbl: '翻译', aiQuick2Prompt: '帮我把这条消息翻译成自然流畅的中文或英文',
      aiQuick3Lbl: '拟一条回复', aiQuick3Prompt: '帮我拟一条礼貌、简洁且可直接发送的回复',
      aiInlineTitleSingle: '问问 Ayuni · 提问自动收纳进记录，流内只保留最新一条回应',
      aiRespBrand: 'Ayuni 回应', aiHistoryBtn: '记录', aiHideBtn: '隐藏',
      aiHiddenToast: '已隐藏 Ayuni 回应，再次向助手提问时将重新显示',
      aiHistoryTitle: '当前会话的 Ayuni 问答记录',
      aiHistorySub: '仅保存在本机当前好友会话中，不发给对方，也不写入主舞台 AI 记录',
      aiHistoryEmpty: '暂无本地助手问答记录', aiHistoryClear: '清空记录',
      aiHistoryCleared: '已清空当前会话的本地助手记录', aiHistoryRounds: '{n} 轮',
      aiAskLabel: '问：', aiLatestFoot: '最新一条 · 仅本地社交可见'
    },
    'zh-TW': {
      today: '今天', yesterday: '昨天',
      sending: '傳送中…', sendFailed: '傳送失敗', retrySend: '重試',
      newMsgPill: '↓ {n} 則新訊息',
      searchChatTip: '搜尋聊天記錄', searchChatPh: '搜尋目前對話關鍵字…', noMatch: '無符合',
      decryptHint: '對方可能更換了裝置或重設了金鑰', refreshKeyBtn: '重新整理對方公鑰', keyRefreshed: '已同步對方最新公鑰，後續訊息將正常加密',
      compressedTag: '已壓縮',
      aiInlineTitle: '問問 Ayuni · 僅自己可見，不寫入主舞台紀錄',
      aiInlinePh: '輸入你想問 Ayuni 的問題…（僅自己可見）',
      aiPrivateBadge: '僅自己可見',
      aiLocalFootBadge: '僅本機社交可見',
      aiAssistantName: 'Ayuni 助手',
      aiQuotePrefix: '引用',
      aiFillReply: '填入回覆框',
      aiFollowUp: '繼續追問',
      aiFilledToast: '已填入輸入框，編輯後按 Enter 傳送',
      aiQuick1Lbl: '總結重點', aiQuick1Prompt: '幫我提煉這則訊息的核心重點',
      aiQuick2Lbl: '翻譯', aiQuick2Prompt: '幫我把這則訊息翻譯成自然流暢的中文或英文',
      aiQuick3Lbl: '擬一則回覆', aiQuick3Prompt: '幫我擬一則禮貌、簡潔且可直接傳送的回覆',
      aiInlineTitleSingle: '問問 Ayuni · 提問自動收納進紀錄，對話流只保留最新一則回應',
      aiRespBrand: 'Ayuni 回應', aiHistoryBtn: '紀錄', aiHideBtn: '隱藏',
      aiHiddenToast: '已隱藏 Ayuni 回應，再次向助手提問時將重新顯示',
      aiHistoryTitle: '目前對話的 Ayuni 問答紀錄',
      aiHistorySub: '僅儲存在本機目前好友對話中，不傳給對方，也不寫入主舞台 AI 紀錄',
      aiHistoryEmpty: '尚無本機助手問答紀錄', aiHistoryClear: '清空紀錄',
      aiHistoryCleared: '已清空目前對話的本機助手紀錄', aiHistoryRounds: '{n} 輪',
      aiAskLabel: '問：', aiLatestFoot: '最新一則 · 僅本機社交可見'
    },
    'en': {
      today: 'Today', yesterday: 'Yesterday',
      sending: 'Sending…', sendFailed: 'Failed', retrySend: 'Retry',
      newMsgPill: '↓ {n} new',
      searchChatTip: 'Search messages', searchChatPh: 'Search in this chat…', noMatch: 'No matches',
      decryptHint: 'Peer may have switched devices or reset keys', refreshKeyBtn: 'Refresh key', keyRefreshed: 'Synced latest peer key for future messages',
      compressedTag: 'Compressed',
      aiInlineTitle: 'Ask Ayuni · Private to you, not saved to main stage',
      aiInlinePh: 'Ask Ayuni about this message… (private to you)',
      aiPrivateBadge: 'Only you',
      aiLocalFootBadge: 'Private · Local only',
      aiAssistantName: 'Ayuni',
      aiQuotePrefix: 'Quoting',
      aiFillReply: 'Use as reply',
      aiFollowUp: 'Follow up',
      aiFilledToast: 'Inserted into composer — edit or press Enter to send',
      aiQuick1Lbl: 'Summarize', aiQuick1Prompt: 'Summarize the key points of this message',
      aiQuick2Lbl: 'Translate', aiQuick2Prompt: 'Translate this message naturally',
      aiQuick3Lbl: 'Draft reply', aiQuick3Prompt: 'Draft a concise, polite reply I can send directly',
      aiInlineTitleSingle: 'Ask Ayuni · Questions stay in History; only latest reply shows in chat',
      aiRespBrand: 'Ayuni Reply', aiHistoryBtn: 'History', aiHideBtn: 'Hide',
      aiHiddenToast: 'Ayuni reply hidden — ask again anytime to bring it back',
      aiHistoryTitle: 'Ayuni Q&A History (This Chat)',
      aiHistorySub: 'Stored locally in this chat only. Never sent to peer or saved to main stage.',
      aiHistoryEmpty: 'No local assistant history yet', aiHistoryClear: 'Clear',
      aiHistoryCleared: 'Cleared local assistant history for this chat', aiHistoryRounds: '{n} turns',
      aiAskLabel: 'Q: ', aiLatestFoot: 'Latest · Private local only'
    },
    'ja': {
      today: '今日', yesterday: '昨日',
      sending: '送信中…', sendFailed: '送信失敗', retrySend: '再送',
      newMsgPill: '↓ 新着 {n} 件',
      searchChatTip: '履歴を検索', searchChatPh: 'このトーク内を検索…', noMatch: '一致なし',
      decryptHint: '相手が端末を変更または鍵をリセットした可能性があります', refreshKeyBtn: '公開鍵を更新', keyRefreshed: '相手の最新公開鍵を同期しました',
      compressedTag: '圧縮済',
      aiInlineTitle: 'Ayuni に聞く · 自分のみ表示・メイン履歴に保存しません',
      aiInlinePh: 'Ayuni に質問を入力…（自分のみ表示）',
      aiPrivateBadge: '自分のみ',
      aiLocalFootBadge: 'ローカルのみ表示',
      aiAssistantName: 'Ayuni',
      aiQuotePrefix: '引用',
      aiFillReply: '返信欄に入力',
      aiFollowUp: '続けて質問',
      aiFilledToast: '入力欄に挿入しました',
      aiQuick1Lbl: '要点まとめ', aiQuick1Prompt: 'このメッセージの要点を簡潔にまとめてください',
      aiQuick2Lbl: '翻訳', aiQuick2Prompt: 'このメッセージを自然な表現に翻訳してください',
      aiQuick3Lbl: '返信案を作成', aiQuick3Prompt: '丁寧で簡潔な返信案を作成してください',
      aiInlineTitleSingle: 'Ayuni に聞く · 質問は履歴に収納、最新1件の返信のみ表示',
      aiRespBrand: 'Ayuni の返信', aiHistoryBtn: '履歴', aiHideBtn: '隠す',
      aiHiddenToast: 'Ayuni の返信を非表示にしました（再質問で表示）',
      aiHistoryTitle: 'このトークの Ayuni 質問履歴',
      aiHistorySub: 'この端末のトーク内のみ保存。相手には送信されずメイン履歴にも残りません',
      aiHistoryEmpty: 'ローカルの質問履歴はありません', aiHistoryClear: '履歴を消去',
      aiHistoryCleared: 'このトークのローカル履歴を消去しました', aiHistoryRounds: '{n} 件',
      aiAskLabel: '質問：', aiLatestFoot: '最新1件 · ローカルのみ表示'
    },
    'ko': {
      today: '오늘', yesterday: '어제',
      sending: '전송 중…', sendFailed: '전송 실패', retrySend: '재전송',
      newMsgPill: '↓ 새 메시지 {n}개',
      searchChatTip: '대화 검색', searchChatPh: '현재 대화에서 검색…', noMatch: '결과 없음',
      decryptHint: '상대방이 기기를 변경했거나 키를 재설정했을 수 있습니다', refreshKeyBtn: '공개 키 새로고침', keyRefreshed: '상대방의 최신 공개 키를 동기화했습니다',
      compressedTag: '압축됨',
      aiInlineTitle: 'Ayuni에게 묻기 · 나만 보기 · 메인 기록 미저장',
      aiInlinePh: 'Ayuni에게 질문 입력… (나만 보기)',
      aiPrivateBadge: '나만 보기',
      aiLocalFootBadge: '로컬 소셜 전용',
      aiAssistantName: 'Ayuni',
      aiQuotePrefix: '인용',
      aiFillReply: '입력창에 넣기',
      aiFollowUp: '추가 질문',
      aiFilledToast: '입력창에 채워 넣었습니다',
      aiQuick1Lbl: '핵심 요약', aiQuick1Prompt: '이 메시지의 핵심 요점을 정리해 주세요',
      aiQuick2Lbl: '번역', aiQuick2Prompt: '이 메시지를 자연스럽게 번역해 주세요',
      aiQuick3Lbl: '답장 초안', aiQuick3Prompt: '정중하고 간결한 답장 초안을 작성해 주세요',
      aiInlineTitleSingle: 'Ayuni에게 묻기 · 질문은 기록에 보관, 최신 응답 1개만 표시',
      aiRespBrand: 'Ayuni 응답', aiHistoryBtn: '기록', aiHideBtn: '숨기기',
      aiHiddenToast: 'Ayuni 응답을 숨겼습니다. 다시 질문하면 표시됩니다',
      aiHistoryTitle: '이 대화의 Ayuni 질문 기록',
      aiHistorySub: '현재 기기의 이 대화에만 보관되며 상대방이나 메인 기록에 저장되지 않습니다',
      aiHistoryEmpty: '로컬 어시스턴트 기록이 없습니다', aiHistoryClear: '기록 지우기',
      aiHistoryCleared: '이 대화의 로컬 기록을 지웠습니다', aiHistoryRounds: '{n}건',
      aiAskLabel: '질문: ', aiLatestFoot: '최신 1건 · 로컬 소셜 전용'
    },
    'fr': {
      today: 'Aujourd’hui', yesterday: 'Hier',
      sending: 'Envoi…', sendFailed: 'Échec', retrySend: 'Réessayer',
      newMsgPill: '↓ {n} nouveau(x)',
      searchChatTip: 'Rechercher', searchChatPh: 'Rechercher dans la discussion…', noMatch: 'Aucun résultat',
      decryptHint: 'Le contact a peut-être changé d’appareil ou réinitialisé ses clés', refreshKeyBtn: 'Actualiser la clé', keyRefreshed: 'Clé publique synchronisée',
      compressedTag: 'Compressé',
      aiInlineTitle: 'Demander à Ayuni · Privé, hors historique principal',
      aiInlinePh: 'Poser une question à Ayuni… (visible par vous seul)',
      aiPrivateBadge: 'Privé',
      aiLocalFootBadge: 'Privé · Local uniquement',
      aiAssistantName: 'Ayuni',
      aiQuotePrefix: 'Citation',
      aiFillReply: 'Insérer comme réponse',
      aiFollowUp: 'Poursuivre',
      aiFilledToast: 'Inséré dans le champ de réponse',
      aiQuick1Lbl: 'Résumer', aiQuick1Prompt: 'Résume les points clés de ce message',
      aiQuick2Lbl: 'Traduire', aiQuick2Prompt: 'Traduis ce message naturellement',
      aiQuick3Lbl: 'Rédiger une réponse', aiQuick3Prompt: 'Rédige une réponse polie et concise',
      aiInlineTitleSingle: 'Demander à Ayuni · Questions archivées, seule la dernière réponse s’affiche',
      aiRespBrand: 'Réponse Ayuni', aiHistoryBtn: 'Historique', aiHideBtn: 'Masquer',
      aiHiddenToast: 'Réponse masquée — posez une nouvelle question pour la réafficher',
      aiHistoryTitle: 'Historique Ayuni de cette discussion',
      aiHistorySub: 'Conservé localement ici uniquement, jamais envoyé au contact ni à l’historique principal',
      aiHistoryEmpty: 'Aucun historique local', aiHistoryClear: 'Effacer',
      aiHistoryCleared: 'Historique local effacé', aiHistoryRounds: '{n} échange(s)',
      aiAskLabel: 'Q : ', aiLatestFoot: 'Dernière réponse · Local uniquement'
    },
    'es': {
      today: 'Hoy', yesterday: 'Ayer',
      sending: 'Enviando…', sendFailed: 'Error', retrySend: 'Reintentar',
      newMsgPill: '↓ {n} nuevo(s)',
      searchChatTip: 'Buscar mensajes', searchChatPh: 'Buscar en este chat…', noMatch: 'Sin resultados',
      decryptHint: 'El contacto pudo haber cambiado de dispositivo o reiniciado sus claves', refreshKeyBtn: 'Actualizar clave', keyRefreshed: 'Clave pública sincronizada',
      compressedTag: 'Comprimido',
      aiInlineTitle: 'Preguntar a Ayuni · Solo para ti, fuera del historial principal',
      aiInlinePh: 'Pregunta a Ayuni sobre este mensaje… (solo visible para ti)',
      aiPrivateBadge: 'Solo tú',
      aiLocalFootBadge: 'Privado · Solo local',
      aiAssistantName: 'Ayuni',
      aiQuotePrefix: 'Cita',
      aiFillReply: 'Usar como respuesta',
      aiFollowUp: 'Seguir preguntando',
      aiFilledToast: 'Insertado en el campo de respuesta',
      aiQuick1Lbl: 'Resumir', aiQuick1Prompt: 'Resume los puntos clave de este mensaje',
      aiQuick2Lbl: 'Traducir', aiQuick2Prompt: 'Traduce este mensaje de forma natural',
      aiQuick3Lbl: 'Redactar respuesta', aiQuick3Prompt: 'Redacta una respuesta breve y educada',
      aiInlineTitleSingle: 'Preguntar a Ayuni · Tus preguntas se guardan en Historial; solo se muestra la última respuesta',
      aiRespBrand: 'Respuesta Ayuni', aiHistoryBtn: 'Historial', aiHideBtn: 'Ocultar',
      aiHiddenToast: 'Respuesta ocultada — vuelve a preguntar para mostrarla de nuevo',
      aiHistoryTitle: 'Historial de Ayuni en este chat',
      aiHistorySub: 'Guardado solo localmente en este chat; no se envía al contacto ni al historial principal',
      aiHistoryEmpty: 'Sin historial local aún', aiHistoryClear: 'Limpiar',
      aiHistoryCleared: 'Historial local borrado', aiHistoryRounds: '{n} turnos',
      aiAskLabel: 'P: ', aiLatestFoot: 'Última respuesta · Solo local'
    }
  };
  function tv(key, vars) {
    const lang = getLang();
    const pack = V40_I18N[lang] || V40_I18N['en'];
    let s = (pack && pack[key]) || V40_I18N['en'][key] || key;
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach((k) => { s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k])); });
    }
    return s;
  }

  function t(key, vars) {
    const dict = I18N_MAP[getLang()] || I18N_MAP.en;
    let str = dict[key] !== undefined ? dict[key] : (I18N_MAP.en[key] || key);
    if (vars) Object.keys(vars).forEach((k) => { str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k])); });
    return str;
  }

  function errText(err) {
    const code = err && err.code;
    const map = {
      CONFIG_MISSING: 'errConfig',
      NETWORK_ERROR: 'errNetwork',
      UNAUTHORIZED: 'errUnauthorized',
      NOT_FOUND: 'errNotFound',
      SELF_ADD: 'errSelfAdd',
      ALREADY_FRIENDS: 'errAlreadyFriends',
      BLOCKED: 'errBlocked',
      NOT_CONNECTED: 'errNotConnected',
      HANDLE_TAKEN: 'errHandleTaken',
      INVALID_HANDLE: 'errInvalidHandle',
      STAGE_LOCKED: 'errStageLocked',
      KV_NOT_BOUND: 'errKvNotBound',
      PAYLOAD_TOO_LARGE: 'errTooLarge',
      CONTACT_LIMIT_REACHED: 'errContactLimit',
      PEER_CONTACT_LIMIT_REACHED: 'errPeerContactLimit'
    };
    if (code && map[code]) return t(map[code], { max: (err && err.max_contacts) || state.maxContacts || 1000 });
    if (err && err.status === 413) return t('errTooLarge');
    if (err && err.status === 401) return t('errUnauthorized');
    return (err && err.message) || t('errGeneric');
  }


  const ICON_BACK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>';
  const ICON_SEND = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/></svg>';
  const ICON_CLOSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const ICON_REFRESH = '<svg width="14.5" height="14.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>';
  const ICON_PLUS = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICON_EDIT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>';
  const ICON_BELL = '<svg width="14.5" height="14.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  const ICON_DB = '<svg width="14.5" height="14.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>';
  const ICON_INBOX = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>';
  const ICON_OUTBOX = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
  const ICON_CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
  const ICON_BLOCK = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/></svg>';
  const ICON_UNBLOCK = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>';
  const ICON_TRASH = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const ICON_CLOCK = '<svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>';
  const ICON_USER_PLUS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>';
  const ICON_GROUPS = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
  const ICON_HEART = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';
  const ICON_MORE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
  const ICON_BOT = '<svg width="15" height="15" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="var(--soc-accent)" stroke-width="12" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="6.5" ry="11" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="6.5" ry="11" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg>';
  const ICON_REPLY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></svg>';
  const ICON_RECALL = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>';
  const ICON_PIN = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>';
  const ICON_MUTE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
  const ICON_PAID_BOT = '<svg class="ayn-soc-paid-ico" width="14" height="14" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M 18.92 62.56 A 49.18 49.18 0 0 1 108.24 57.49" stroke="currentColor" stroke-width="14" stroke-linecap="round"/><ellipse cx="43.44" cy="86.72" rx="7.5" ry="12" transform="rotate(-13.5 43.44 86.72)" fill="currentColor"/><ellipse cx="77.77" cy="86.72" rx="7.5" ry="12" transform="rotate(13.5 77.77 86.72)" fill="currentColor"/></svg>';

  function isPaidHandleObj(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.username_unlock_mode === 'paid') return true;
    if (obj.acquisition && obj.acquisition.usernameUnlockMode === 'paid') return true;
    return false;
  }

  function getPaidUnlockedAt(obj) {
    if (!obj || typeof obj !== 'object') return null;
    const ts = Number(obj.username_unlocked_at || (obj.acquisition && obj.acquisition.unlockedAt) || 0);
    return ts > 0 ? ts : null;
  }

  function formatPaidDateStr(unlockedAt) {
    if (!unlockedAt) return '';
    try {
      const d = new Date(unlockedAt);
      if (isNaN(d.getTime())) return '';
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const day = d.getDate();
      const lang = getLang();
      if (lang === 'zh-CN' || lang === 'zh-TW' || lang === 'ja') return `${y}年${m}月${day}日`;
      if (lang === 'ko') return `${y}년 ${m}월 ${day}일`;
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${months[m - 1]} ${day}, ${y}`;
    } catch (_) {
      return '';
    }
  }

  function formatPaidTooltip(unlockedAt) {
    const dateStr = formatPaidDateStr(unlockedAt);
    return dateStr ? t('paidHandleTipAt', { date: dateStr }) : t('paidHandleTip');
  }

  function renderHandleHtml(handle, primaryObj, fallbackObj = null, extraClass = '') {
    const h = String(handle || '').trim();
    if (!h) return '';
    const paid = isPaidHandleObj(primaryObj) || isPaidHandleObj(fallbackObj);
    if (!paid) {
      const cls = extraClass ? ` class="${esc(extraClass)}"` : ' style="font-size:12px;color:var(--soc-ink-3);white-space:nowrap;"';
      return `<span${cls}>@${esc(h)}</span>`;
    }
    const unlockedAt = getPaidUnlockedAt(primaryObj) || getPaidUnlockedAt(fallbackObj);
    const dateStr = formatPaidDateStr(unlockedAt);
    const titleStr = t('paidHandleTip');
    const subStr = dateStr ? t('paidUnlockedSub', { date: dateStr }) : '';
    const aria = formatPaidTooltip(unlockedAt);
    const cls = extraClass ? `ayn-soc-paid-handle is-interactive ${extraClass}` : 'ayn-soc-paid-handle is-interactive';
    return `<span class="${esc(cls)}" role="button" tabindex="0" data-paid-title="${esc(titleStr)}" data-paid-sub="${esc(subStr)}" aria-label="${esc(aria)}">${ICON_PAID_BOT}<span class="ayn-soc-paid-handle-txt">@${esc(h)}</span></span>`;
  }
  const ICON_LOCK = '<svg width="14.5" height="14.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
  const ICON_PAPERCLIP = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>';
  const ICON_FILE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
  const ICON_DOWNLOAD = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const ICON_EYE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICON_COPY = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ICON_MEM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>';

  const state = {
    stage: 'dm_only',
    maxContacts: 1000,
    activeSpace: null,
    viewMode: 'hub', // 'hub' (Profile + Requests + Contacts) | 'chat' (Single-Focus Chat)
    showReqPanel: null,
    showStoragePanel: false,
    authBootTimeout: false,
    initialSyncing: false,
    chatInitialLoading: false,
    networkError: false,
    syncInFlight: false,
    syncPromise: null,
    hasSyncedOnce: false,
    postsLoading: false,
    sendingMsg: false,
    pendingFile: null,
    aiAskTarget: null,
    activeAiJobs: {},
    peerKeyCache: {},
    me: null,
    actorId: null,
    search: '',
    convs: [],
    contacts: [],
    editingContactTargetId: '',
    convMetas: {},
    unreadByConv: {},
    activeConvId: '',
    activeMessages: [],
    hasMoreMessages: false,
    oldestTs: null,
    notes: {},
    requests: { incoming: [], outgoing: [] },
    reqTab: 'incoming',
    posts: [],
    postTopic: 'product',
    filterTopic: '',
    editAvatarDraft: '',
    replyTarget: null,
    prefsLoadedActor: '',
    pinnedConvs: {},
    mutedConvs: {},
    draftsByConv: {},
    storageStats: null,
    pollTimer: null,
    pendingNewInChat: 0,
    chatSearchOpen: false,
    chatSearchQuery: '',
    chatSearchMatches: [],
    chatSearchIndex: -1
  };

  const RECALL_WINDOW_MS = 2 * 60 * 1000;
  let socDraftTimer = 0;

  function prefsStorageKey(actorId) {
    return 'ayn_soc_prefs_v1:' + String(actorId || 'anon');
  }

  function ensurePrefsLoaded() {
    const aid = String(state.actorId || '');
    if (!aid) return;
    if (state.prefsLoadedActor === aid) return;
    state.prefsLoadedActor = aid;
    try {
      const raw = globalScope.localStorage && globalScope.localStorage.getItem(prefsStorageKey(aid));
      const parsed = raw ? JSON.parse(raw) : null;
      state.pinnedConvs = (parsed && parsed.pinned && typeof parsed.pinned === 'object') ? parsed.pinned : {};
      state.mutedConvs = (parsed && parsed.muted && typeof parsed.muted === 'object') ? parsed.muted : {};
      state.draftsByConv = (parsed && parsed.drafts && typeof parsed.drafts === 'object') ? parsed.drafts : {};
    } catch (_) {
      state.pinnedConvs = {};
      state.mutedConvs = {};
      state.draftsByConv = {};
    }
  }

  function persistSocialPrefs() {
    const aid = String(state.actorId || '');
    if (!aid) return;
    try {
      if (globalScope.localStorage) {
        globalScope.localStorage.setItem(prefsStorageKey(aid), JSON.stringify({
          pinned: state.pinnedConvs || {},
          muted: state.mutedConvs || {},
          drafts: state.draftsByConv || {}
        }));
      }
    } catch (_) {}
  }

  function isConvPinned(convId) {
    ensurePrefsLoaded();
    return !!(convId && state.pinnedConvs && state.pinnedConvs[convId]);
  }

  function isConvMuted(convId) {
    ensurePrefsLoaded();
    return !!(convId && state.mutedConvs && state.mutedConvs[convId]);
  }

  function togglePinConv(convId) {
    if (!convId) return;
    ensurePrefsLoaded();
    if (state.pinnedConvs[convId]) delete state.pinnedConvs[convId];
    else state.pinnedConvs[convId] = Date.now();
    persistSocialPrefs();
    renderDirectory();
  }

  function toggleMuteConv(convId) {
    if (!convId) return;
    ensurePrefsLoaded();
    if (state.mutedConvs[convId]) delete state.mutedConvs[convId];
    else state.mutedConvs[convId] = true;
    persistSocialPrefs();
    updateBadges();
    renderDirectory();
  }

  function getConvDraft(convId) {
    ensurePrefsLoaded();
    return (convId && state.draftsByConv && typeof state.draftsByConv[convId] === 'string') ? state.draftsByConv[convId] : '';
  }

  function setConvDraft(convId, text) {
    if (!convId) return;
    ensurePrefsLoaded();
    const val = String(text == null ? '' : text);
    if (val.trim()) state.draftsByConv[convId] = val;
    else delete state.draftsByConv[convId];
    persistSocialPrefs();
  }

  function clearReplyTarget() {
    state.replyTarget = null;
    const bar = document.getElementById('socReplyBar');
    if (bar) {
      bar.classList.add('ayn-soc-hidden');
      bar.innerHTML = '';
    }
  }

  const PENDING_AI_JOBS_KEY = 'ayn_soc_pending_ai_jobs_v1';

  function getInlineAiKind(m) {
    if (!m || typeof m !== 'object') return '';
    if (m.ai_kind === 'ask' || m.ai_kind === 'reply') return m.ai_kind;
    const mid = String(m.msg_id || '');
    if (mid.startsWith('ai_q_')) return 'ask';
    if (mid.startsWith('ai_r_') || m.from_actor === '__ayuni_local_ai__') return 'reply';
    if (m.quote && m.quote._ai_inline) return 'ask';
    return '';
  }

  function getInlineAiQuote(m) {
    if (!m || typeof m !== 'object') return null;
    if (m.ai_quote && m.ai_quote.text) return m.ai_quote;
    if (m.quote && m.quote._ai_inline && m.quote.text) return m.quote;
    return null;
  }

  function readPendingAiJobsStorage() {
    try {
      const raw = globalScope.sessionStorage ? globalScope.sessionStorage.getItem(PENDING_AI_JOBS_KEY) : '';
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writePendingAiJobsStorage(list) {
    try {
      if (!globalScope.sessionStorage) return;
      if (!list || !list.length) globalScope.sessionStorage.removeItem(PENDING_AI_JOBS_KEY);
      else globalScope.sessionStorage.setItem(PENDING_AI_JOBS_KEY, JSON.stringify(list.slice(-12)));
    } catch (_) {}
  }

  function savePendingAiJob(job) {
    if (!job || !job.replyMsgId) return;
    const list = readPendingAiJobsStorage().filter((x) => x && x.replyMsgId !== job.replyMsgId);
    list.push(job);
    writePendingAiJobsStorage(list);
  }

  function removePendingAiJob(replyMsgId) {
    if (!replyMsgId) return;
    const list = readPendingAiJobsStorage().filter((x) => x && x.replyMsgId !== replyMsgId);
    writePendingAiJobsStorage(list);
  }

  function registerActiveAiJob(convId, replyMsg) {
    if (!convId || !replyMsg) return;
    if (!state.activeAiJobs[convId]) state.activeAiJobs[convId] = [];
    const arr = state.activeAiJobs[convId];
    const idx = arr.findIndex((x) => x.msg_id === replyMsg.msg_id);
    if (idx >= 0) arr[idx] = replyMsg;
    else arr.push(replyMsg);
  }

  function unregisterActiveAiJob(convId, msgId) {
    if (!convId || !state.activeAiJobs[convId]) return;
    state.activeAiJobs[convId] = state.activeAiJobs[convId].filter((x) => x.msg_id !== msgId);
    if (!state.activeAiJobs[convId].length) delete state.activeAiJobs[convId];
  }

  function mergeActiveAiJobs(convId, list) {
    const jobs = (convId && state.activeAiJobs[convId]) ? state.activeAiJobs[convId] : [];
    if (!jobs.length) return list;
    const merged = Array.isArray(list) ? list.slice() : [];
    jobs.forEach((jobMsg) => {
      const idx = merged.findIndex((x) => x.msg_id === jobMsg.msg_id);
      if (idx >= 0) merged[idx] = jobMsg;
      else merged.push(jobMsg);
    });
    merged.sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
    return merged;
  }

  const AI_HIDDEN_STORAGE_KEY = 'ayn_soc_ai_hidden_v1';
  const ICON_HISTORY = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';

  function readAiHiddenMap() {
    try {
      const raw = globalScope.localStorage ? globalScope.localStorage.getItem(AI_HIDDEN_STORAGE_KEY) : '';
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function isAiResponseHidden(convId) {
    if (!convId || !state.actorId) return false;
    const map = readAiHiddenMap();
    return Boolean(map[`${state.actorId}:${convId}`]);
  }

  function setAiResponseHidden(convId, hidden) {
    if (!convId || !state.actorId) return;
    try {
      if (!globalScope.localStorage) return;
      const map = readAiHiddenMap();
      const k = `${state.actorId}:${convId}`;
      if (hidden) map[k] = 1;
      else delete map[k];
      globalScope.localStorage.setItem(AI_HIDDEN_STORAGE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function buildAiQaPairs(msgList) {
    const arr = Array.isArray(msgList) ? msgList : [];
    const askById = {};
    const asks = [];
    const replies = [];
    for (let i = 0; i < arr.length; i++) {
      const m = arr[i];
      const kind = getInlineAiKind(m);
      if (kind === 'ask') {
        if (m.msg_id) askById[m.msg_id] = m;
        asks.push(m);
      } else if (kind === 'reply') {
        replies.push(m);
      }
    }
    const usedAskIds = new Set();
    const pairs = [];
    for (let i = 0; i < replies.length; i++) {
      const r = replies[i];
      const rq = (r.quote && r.quote._ai_inline_reply) ? r.quote : null;
      let matchedAsk = (rq && rq.ask_msg_id && askById[rq.ask_msg_id]) ? askById[rq.ask_msg_id] : null;
      if (!matchedAsk) {
        const rTs = Number(r.ts) || 0;
        for (let j = asks.length - 1; j >= 0; j--) {
          const a = asks[j];
          if (usedAskIds.has(a.msg_id)) continue;
          const aTs = Number(a.ts) || 0;
          if (!rTs || !aTs || (aTs <= rTs && (rTs - aTs) < 120000)) {
            matchedAsk = a;
            break;
          }
        }
      }
      if (matchedAsk && matchedAsk.msg_id) usedAskIds.add(matchedAsk.msg_id);
      const aq = matchedAsk ? getInlineAiQuote(matchedAsk) : null;
      pairs.push({
        askMsg: matchedAsk || null,
        replyMsg: r,
        question: (matchedAsk && matchedAsk.text) || (rq && rq.question) || '',
        quoteMsgId: (aq && aq.msg_id) || (rq && rq.quote_msg_id) || '',
        quoteSender: (aq && aq.sender) || (rq && rq.quote_sender) || '',
        quoteText: (aq && aq.text) || (rq && rq.quote_text) || '',
        ts: Number(r.ts) || (matchedAsk ? Number(matchedAsk.ts) || 0 : 0)
      });
    }
    pairs.sort((a, b) => a.ts - b.ts);
    return pairs;
  }

  async function deleteAiQaPair(pair) {
    if (!pair || !state.activeConvId || !state.actorId) return;
    const ids = [];
    if (pair.askMsg && pair.askMsg.msg_id) ids.push(pair.askMsg.msg_id);
    if (pair.replyMsg && pair.replyMsg.msg_id) ids.push(pair.replyMsg.msg_id);
    if (!ids.length) return;
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.deleteMessage === 'function') {
      for (const mid of ids) {
        await globalScope.SocialIDB.deleteMessage(state.actorId, state.activeConvId, mid).catch(() => {});
      }
    }
    state.activeMessages = state.activeMessages.filter((x) => !ids.includes(x.msg_id));
    renderChat('preserve');
  }

  async function clearAllAiHistoryForActiveConv() {
    const convId = state.activeConvId;
    if (!convId || !state.actorId) return;
    let allMsgs = state.activeMessages.slice();
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.getMessagesPage === 'function') {
      try {
        const wide = await globalScope.SocialIDB.getMessagesPage(state.actorId, convId, 400, null);
        if (wide && Array.isArray(wide.items)) allMsgs = wide.items;
      } catch (_) {}
    }
    const aiIds = allMsgs.filter((m) => Boolean(getInlineAiKind(m))).map((m) => m.msg_id).filter(Boolean);
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.deleteMessage === 'function') {
      for (const mid of aiIds) {
        await globalScope.SocialIDB.deleteMessage(state.actorId, convId, mid).catch(() => {});
      }
    }
    state.activeMessages = state.activeMessages.filter((m) => !getInlineAiKind(m));
    setAiResponseHidden(convId, true);
    document.getElementById('socAiHistoryMask')?.classList.remove('is-open');
    renderChat('preserve');
    toast(tv('aiHistoryCleared'));
  }

  async function openAiHistoryModal() {
    const convId = state.activeConvId;
    if (!convId || !state.actorId) return;
    const mask = document.getElementById('socAiHistoryMask');
    const titleEl = document.getElementById('socAiHistoryTitle');
    const badgeEl = document.getElementById('socAiHistoryBadge');
    const subEl = document.getElementById('socAiHistorySub');
    const clearBtn = document.getElementById('socAiHistoryClearBtn');
    const bodyEl = document.getElementById('socAiHistoryBody');
    if (!mask || !bodyEl) return;

    let allMsgs = state.activeMessages.slice();
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.getMessagesPage === 'function') {
      try {
        const wide = await globalScope.SocialIDB.getMessagesPage(state.actorId, convId, 300, null);
        if (wide && Array.isArray(wide.items)) {
          allMsgs = mergeActiveAiJobs(convId, wide.items);
        }
      } catch (_) {}
    }
    const pairs = buildAiQaPairs(allMsgs);
    if (titleEl) titleEl.textContent = tv('aiHistoryTitle');
    if (badgeEl) badgeEl.textContent = tv('aiHistoryRounds', { n: pairs.length });
    if (subEl) subEl.textContent = tv('aiHistorySub');
    if (clearBtn) {
      clearBtn.textContent = tv('aiHistoryClear');
      clearBtn.style.display = pairs.length ? '' : 'none';
    }

    bodyEl.innerHTML = '';
    if (!pairs.length) {
      bodyEl.innerHTML = `<div class="ayn-soc-ai-hist-empty">${esc(tv('aiHistoryEmpty'))}</div>`;
    } else {
      const reversed = pairs.slice().reverse();
      reversed.forEach((pair, idx) => {
        const card = document.createElement('div');
        card.className = 'ayn-soc-ai-hist-card';
        const turnNo = pairs.length - idx;
        const timeStr = pair.ts ? fmtTime(pair.ts) : '';
        const quoteHtml = pair.quoteText
          ? `<div class="ayn-soc-ai-hist-ref">${esc(tv('aiQuotePrefix'))}${pair.quoteSender ? ' ' + esc(pair.quoteSender) : ''}: ${esc(pair.quoteText.slice(0, 84))}${pair.quoteText.length > 84 ? '…' : ''}</div>`
          : '';
        const qHtml = pair.question
          ? `<div class="ayn-soc-ai-hist-q">${esc(tv('aiAskLabel'))}${esc(pair.question)}</div>`
          : '';
        const replyTxt = pair.replyMsg ? String(pair.replyMsg.text || '') : '';
        const aHtml = (pair.replyMsg && pair.replyMsg._aiState === 'thinking')
          ? '<div class="ios-typing-dots"><span></span><span></span><span></span></div>'
          : renderAiMarkdownSafe(replyTxt || t('aiFailed'));

        card.innerHTML = `
          <div class="ayn-soc-ai-hist-meta ayn-soc-num">
            <span>#${turnNo}${timeStr ? ' · ' + esc(timeStr) : ''}</span>
            <span class="ayn-soc-private-badge is-foot">${ICON_EYE_OFF}<span>${esc(tv('aiPrivateBadge'))}</span></span>
          </div>
          ${(quoteHtml || qHtml) ? `<div class="ayn-soc-ai-hist-qbox">${quoteHtml}${qHtml}</div>` : ''}
          <div class="ayn-soc-ai-hist-ans ayn-soc-ai-reply-content md-content">${aHtml}</div>
          <div class="ayn-soc-ai-hist-acts">
            <button type="button" class="ayn-soc-ai-chip-btn" data-h-act="copy">${esc(t('copyTip'))}</button>
            <button type="button" class="ayn-soc-ai-chip-btn is-primary" data-h-act="insert">${esc(tv('aiFillReply'))}</button>
            <button type="button" class="ayn-soc-ai-chip-btn" data-h-act="followup">${esc(tv('aiFollowUp'))}</button>
            <button type="button" class="ayn-soc-ai-chip-btn is-danger" data-h-act="del">${esc(t('deleteMsgTip'))}</button>
          </div>
        `;
        card.querySelector('[data-h-act="copy"]')?.addEventListener('click', async () => {
          try { await navigator.clipboard.writeText(replyTxt); toast(t('toastCopied')); } catch (_) {}
        });
        card.querySelector('[data-h-act="insert"]')?.addEventListener('click', () => {
          mask.classList.remove('is-open');
          exitAiAskMode();
          const inp = document.getElementById('socChatInput');
          if (inp) {
            inp.value = replyTxt.trim();
            autoResizeSocChatInput();
            inp.focus();
          }
          toast(tv('aiFilledToast'));
        });
        card.querySelector('[data-h-act="followup"]')?.addEventListener('click', () => {
          mask.classList.remove('is-open');
          if (pair.replyMsg) enterAiAskMode(pair.replyMsg, tv('aiAssistantName'));
        });
        card.querySelector('[data-h-act="del"]')?.addEventListener('click', async () => {
          await deleteAiQaPair(pair);
          openAiHistoryModal();
        });
        bodyEl.appendChild(card);
      });
    }
    mask.classList.add('is-open');
  }

    const ICON_EYE_OFF = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  function renderAiMarkdownSafe(raw) {
    const text = String(raw || '');
    if (globalScope.UI && typeof globalScope.UI.renderMarkdown === 'function') {
      try {
        return globalScope.UI.renderMarkdown(text);
      } catch (_) {}
    }
    const lines = esc(text).split('\n');
    let out = '';
    let inUl = false;
    for (let i = 0; i < lines.length; i++) {
      let ln = lines[i]
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
      if (/^[-*]\s+/.test(ln)) {
        if (!inUl) { out += '<ul>'; inUl = true; }
        out += '<li>' + ln.replace(/^[-*]\s+/, '') + '</li>';
      } else {
        if (inUl) { out += '</ul>'; inUl = false; }
        if (/^&gt;\s?/.test(ln)) {
          out += '<blockquote>' + ln.replace(/^&gt;\s?/, '') + '</blockquote>';
        } else if (ln.trim()) {
          out += '<p>' + ln + '</p>';
        }
      }
    }
    if (inUl) out += '</ul>';
    return out;
  }

  function exitAiAskMode() {
    state.aiAskTarget = null;
    const bar = document.getElementById('socAiModeBar');
    if (bar) {
      bar.classList.add('ayn-soc-hidden');
      bar.innerHTML = '';
    }
    const form = document.getElementById('socChatForm');
    if (form) form.classList.remove('is-ai-mode');
    const attachBtn = document.getElementById('socAttachBtn');
    if (attachBtn) {
      attachBtn.innerHTML = ICON_PAPERCLIP;
      attachBtn.classList.remove('is-ai-indicator');
      attachBtn.disabled = false;
    }
    const inp = document.getElementById('socChatInput');
    if (inp) inp.setAttribute('placeholder', t('msgPh'));
  }

  function enterAiAskMode(msgObj, senderLabel) {
    if (!msgObj) return;
    clearReplyTarget();
    clearPendingFile();
    let fullContext = String(msgObj.text || '').trim();
    if (msgObj.file) {
      if (msgObj.file.kind === 'doc') {
        const docContent = String(msgObj.file.content || '').slice(0, 1200);
        fullContext = `[${msgObj.file.name || 'Document'}]\n${docContent}${fullContext ? '\n\n' + fullContext : ''}`;
      } else if (msgObj.file.kind === 'image') {
        fullContext = `[Image: ${msgObj.file.name || 'image'}]${fullContext ? ' ' + fullContext : ''}`;
      }
    }
    const snippet = fullContext.length > 96 ? (fullContext.slice(0, 94) + '…') : fullContext;
    const sender = String(senderLabel || msgObj.sender_name || '');
    state.aiAskTarget = {
      msg_id: String(msgObj.msg_id || ''),
      sender,
      snippet,
      fullContext
    };
    const bar = document.getElementById('socAiModeBar');
    if (bar) {
      bar.innerHTML = `
        <div class="ayn-soc-ai-mode-top">
          <span class="ayn-soc-ai-mode-title">${ICON_BOT}<span>${esc(tv('aiInlineTitleSingle'))}</span></span>
          <button type="button" class="ayn-soc-reply-bar-close" id="socAiModeCancelBtn" aria-label="Cancel">${ICON_CLOSE}</button>
        </div>
        <div class="ayn-soc-ai-mode-quote">${esc((sender ? sender + ': ' : '') + snippet)}</div>
        <div class="ayn-soc-ai-quick-row">
          <button type="button" class="ayn-soc-ai-quick-btn" data-ai-quick="1">${esc(tv('aiQuick1Lbl'))}</button>
          <button type="button" class="ayn-soc-ai-quick-btn" data-ai-quick="2">${esc(tv('aiQuick2Lbl'))}</button>
          <button type="button" class="ayn-soc-ai-quick-btn" data-ai-quick="3">${esc(tv('aiQuick3Lbl'))}</button>
        </div>
      `;
      bar.classList.remove('ayn-soc-hidden');
      bar.querySelector('#socAiModeCancelBtn')?.addEventListener('click', exitAiAskMode);
      bar.querySelectorAll('[data-ai-quick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = btn.getAttribute('data-ai-quick');
          const promptTxt = tv('aiQuick' + idx + 'Prompt');
          if (promptTxt && typeof globalScope.__aynSocSubmitInlineAi === 'function') {
            globalScope.__aynSocSubmitInlineAi(promptTxt);
          }
        });
      });
    }
    const form = document.getElementById('socChatForm');
    if (form) form.classList.add('is-ai-mode');
    const attachBtn = document.getElementById('socAttachBtn');
    if (attachBtn) {
      attachBtn.innerHTML = ICON_BOT;
      attachBtn.classList.add('is-ai-indicator');
      attachBtn.disabled = true;
    }
    const inp = document.getElementById('socChatInput');
    if (inp) {
      inp.setAttribute('placeholder', tv('aiInlinePh'));
      inp.focus();
    }
  }

  function setReplyTarget(msgObj, senderLabel) {
    if (!msgObj || !msgObj.msg_id || msgObj.recalled) return;
    exitAiAskMode();
    let snip = String(msgObj.text || '').trim();
    if (!snip && msgObj.file) {
      snip = msgObj.file.kind === 'image' ? `[Image] ${msgObj.file.name || ''}`.trim() : `[File] ${msgObj.file.name || ''}`.trim();
    }
    if (snip.length > 84) snip = snip.slice(0, 82) + '…';
    state.replyTarget = {
      msg_id: String(msgObj.msg_id),
      sender: String(senderLabel || msgObj.sender_name || ''),
      snippet: snip
    };
    const bar = document.getElementById('socReplyBar');
    if (bar) {
      const senderPrefix = state.replyTarget.sender ? `${state.replyTarget.sender}: ` : '';
      bar.innerHTML = `
        <span class="ayn-soc-reply-bar-text">${esc(senderPrefix + state.replyTarget.snippet)}</span>
        <button type="button" class="ayn-soc-reply-bar-close" id="socReplyCancelBtn" aria-label="Cancel">${ICON_CLOSE}</button>
      `;
      bar.classList.remove('ayn-soc-hidden');
      bar.querySelector('#socReplyCancelBtn')?.addEventListener('click', clearReplyTarget);
    }
    document.getElementById('socChatInput')?.focus();
  }

  function jumpToMessageById(msgId) {
    if (!msgId) return;
    const stream = document.getElementById('socChatStream');
    if (!stream) return;
    const targetEl = stream.querySelector(`[data-msg-id="${CSS.escape(String(msgId))}"]`);
    if (!targetEl) return;
    targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    targetEl.classList.remove('is-flash');
    void targetEl.offsetWidth;
    targetEl.classList.add('is-flash');
    setTimeout(() => targetEl.classList.remove('is-flash'), 1400);
  }

  async function deleteLocalMessage(msgObj) {
    if (!msgObj || !msgObj.msg_id || !state.activeConvId || !state.actorId) return;
    const ok = await openConfirmDialog({
      title: t('deleteMsgConfirmTitle'),
      message: t('deleteMsgConfirmMsg'),
      confirmText: t('deleteMsgTip'),
      icon: ICON_TRASH,
      destructive: true
    });
    if (!ok) return;
    if (globalScope.SocialIDB && typeof globalScope.SocialIDB.deleteMessage === 'function') {
      await globalScope.SocialIDB.deleteMessage(state.actorId, state.activeConvId, msgObj.msg_id);
      state.convMetas = await globalScope.SocialIDB.getAllConvMetas(state.actorId).catch(() => state.convMetas);
    }
    state.activeMessages = state.activeMessages.filter((x) => x.msg_id !== msgObj.msg_id);
    if (state.replyTarget && state.replyTarget.msg_id === msgObj.msg_id) clearReplyTarget();
    renderChat('preserve');
    renderDirectory();
    toast(t('toastMsgDeleted'));
  }

  async function recallOwnMessage(msgObj) {
    if (!msgObj || !msgObj.msg_id || !state.activeConvId || !state.actorId) return;
    if (msgObj.local_only || getInlineAiKind(msgObj)) return;
    if (Date.now() - Number(msgObj.ts || 0) > RECALL_WINDOW_MS) {
      toast(t('recallExpired'));
      return;
    }
    // One-click recall: no confirmation modal for smooth IM flow
    try {
      const peerEncPubJwk = await resolvePeerEncPubKey(state.activeConvId);
      const ctrlPayload = {
        type: 'recall',
        target_msg_id: String(msgObj.msg_id),
        sender_name: state.me?.display_name || state.me?.handle || ''
      };
      await globalScope.SocialAPI.sendMessage(state.activeConvId, ctrlPayload, 'text', { peerEncPubJwk, myActorId: state.actorId });
      if (globalScope.SocialIDB && typeof globalScope.SocialIDB.markMessageRecalled === 'function') {
        await globalScope.SocialIDB.markMessageRecalled(state.actorId, state.activeConvId, msgObj.msg_id, state.actorId);
        state.convMetas = await globalScope.SocialIDB.getAllConvMetas(state.actorId).catch(() => state.convMetas);
      }
      const target = state.activeMessages.find((x) => x.msg_id === msgObj.msg_id);
      if (target) {
        target.recalled = true;
        target.recalled_by = state.actorId;
        target.text = '';
        target.file = null;
        target.reply_to = null;
        target.quote = null;
      }
      if (state.replyTarget && state.replyTarget.msg_id === msgObj.msg_id) clearReplyTarget();
      renderChat('preserve');
      renderDirectory();
      toast(t('toastRecalled'));
    } catch (err) {
      toast(errText(err));
    }
  }

  function getConvStatus(conv) {
    if (!conv || conv.kind !== 'dm') return 'active';
    const peerId = conv.peer && conv.peer.actor_id;
    const ct = peerId ? state.contacts.find((x) => x.actor_id === peerId) : null;
    return (ct && ct.status) || conv.conn_status || 'active';
  }

  function cfg() { return globalScope.AYN_SOCIAL_CONFIG || {}; }
  function getPageSize() {
    const n = Number(cfg().pageSize);
    return Number.isFinite(n) && n >= 10 ? Math.floor(n) : 50;
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function normalizeUidSeed(uidOrActor, fallbackText) {
    const raw = String(uidOrActor || '').trim();
    if (raw) return raw.replace(/^act_hum_/i, '');
    return String(fallbackText || 'ayuni').trim() || 'ayuni';
  }

  function buildUidAvatarUrl(uidOrActor, fallbackText) {
    const seed = normalizeUidSeed(uidOrActor, fallbackText);
    const lib = (cfg() && cfg().avatarLibrary) || {};
    const baseUrl = String(lib.baseUrl || 'https://api.dicebear.com/11.x/pixelbot/svg').trim().replace(/[?&]+$/, '');
    const extra = String(lib.query !== undefined ? lib.query : '').trim().replace(/^[?&]+/, '');
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}seed=${encodeURIComponent(seed)}${extra ? '&' + extra : ''}`;
  }

  function resolveAvatarSrc(avatar, fallbackText, uidSeed) {
    const val = String(avatar || '').trim();
    const isCustomImg = val.startsWith('data:image/') || val.startsWith('https://');
    return isCustomImg ? val : buildUidAvatarUrl(uidSeed, fallbackText);
  }

  function renderAvatarInner(avatar, fallbackText, uidSeed) {
    const ch = String(fallbackText || '?').trim().slice(0, 1).toUpperCase() || '?';
    const src = resolveAvatarSrc(avatar, fallbackText, uidSeed);
    return `<img src="${esc(src)}" alt="" decoding="sync" onerror="this.replaceWith(document.createTextNode('${esc(ch)}'))" />`;
  }

  function renderAvatarHtml(avatar, fallbackText, extraClass = '', uidSeed = '') {
    return `<span class="ayn-soc-avatar ${extraClass}">${renderAvatarInner(avatar, fallbackText, uidSeed)}</span>`;
  }

  const URL_TOKEN_RE = /(https?:\/\/[^\s<>"'`]+)/gi;
  function renderSafeTextWithLinks(containerEl, rawText) {
    const str = String(rawText || '');
    containerEl.textContent = '';
    if (!str) return;
    let lastIdx = 0;
    URL_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = URL_TOKEN_RE.exec(str)) !== null) {
      let url = m[1];
      let trail = '';
      while (url.length > 8 && /[.,;:!?\)\]\}>"'，。；：！？】》」』]$/.test(url)) {
        trail = url.slice(-1) + trail;
        url = url.slice(0, -1);
      }
      if (m.index > lastIdx) {
        containerEl.appendChild(document.createTextNode(str.slice(lastIdx, m.index)));
      }
      const a = document.createElement('a');
      a.className = 'ayn-soc-link';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = url;
      a.addEventListener('click', (ev) => ev.stopPropagation());
      containerEl.appendChild(a);
      if (trail) containerEl.appendChild(document.createTextNode(trail));
      lastIdx = m.index + m[0].length;
    }
    if (lastIdx < str.length) {
      containerEl.appendChild(document.createTextNode(str.slice(lastIdx)));
    }
  }

  function getLocalDayKey(ts) {
    const d = new Date(Number(ts || 0));
    if (Number.isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDateDivider(ts) {
    const d = new Date(Number(ts || 0));
    if (Number.isNaN(d.getTime())) return '';
    const now = new Date();
    const todayKey = getLocalDayKey(now.getTime());
    const yest = new Date(now.getTime() - 86400000);
    const yestKey = getLocalDayKey(yest.getTime());
    const key = getLocalDayKey(ts);
    if (key === todayKey) return tv('today');
    if (key === yestKey) return tv('yesterday');
    const lang = getLang();
    const sameYear = d.getFullYear() === now.getFullYear();
    try {
      return d.toLocaleDateString(lang === 'en' ? 'en-US' : lang, sameYear
        ? { month: 'short', day: 'numeric' }
        : { year: 'numeric', month: 'short', day: 'numeric' });
    } catch (_) {
      return key;
    }
  }

  function autoResizeSocChatInput() {
    const el = document.getElementById('socChatInput');
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.height = 'auto';
    el.style.height = Math.min(120, Math.max(34, el.scrollHeight)) + 'px';
  }

  function isChatNearBottom(scrollEl) {
    if (!scrollEl) return true;
    return (scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight) < 88;
  }

  function updateNewMsgPill() {
    const pill = document.getElementById('socNewMsgPill');
    if (!pill) return;
    const n = Number(state.pendingNewInChat || 0);
    if (n > 0 && state.viewMode === 'chat') {
      pill.textContent = tv('newMsgPill', { n });
      pill.classList.remove('ayn-soc-hidden');
    } else {
      pill.classList.add('ayn-soc-hidden');
    }
  }

  function closeChatSearch() {
    state.chatSearchOpen = false;
    state.chatSearchQuery = '';
    state.chatSearchMatches = [];
    state.chatSearchIndex = -1;
    const bar = document.getElementById('socChatSearchBar');
    if (bar) bar.classList.add('ayn-soc-hidden');
    const inp = document.getElementById('socChatSearchInput');
    if (inp) inp.value = '';
    const cnt = document.getElementById('socChatSearchCount');
    if (cnt) cnt.textContent = '';
  }

  function runChatSearch(queryStr) {
    state.chatSearchQuery = String(queryStr || '').trim();
    const q = state.chatSearchQuery.toLowerCase();
    const cntEl = document.getElementById('socChatSearchCount');
    if (!q) {
      state.chatSearchMatches = [];
      state.chatSearchIndex = -1;
      if (cntEl) cntEl.textContent = '';
      return;
    }
    const matches = [];
    state.activeMessages.forEach((m) => {
      if (!m || m.recalled) return;
      const hay = [m.text || '', m.file?.name || '', m.quote?.text || ''].join(' ').toLowerCase();
      if (hay.includes(q)) matches.push(m.msg_id);
    });
    state.chatSearchMatches = matches;
    if (!matches.length) {
      state.chatSearchIndex = -1;
      if (cntEl) cntEl.textContent = tv('noMatch');
      return;
    }
    state.chatSearchIndex = matches.length - 1;
    if (cntEl) cntEl.textContent = `${state.chatSearchIndex + 1} / ${matches.length}`;
    jumpToMessageById(matches[state.chatSearchIndex]);
  }

  function stepChatSearch(delta) {
    const matches = state.chatSearchMatches || [];
    if (!matches.length) return;
    state.chatSearchIndex = (state.chatSearchIndex + delta + matches.length) % matches.length;
    const cntEl = document.getElementById('socChatSearchCount');
    if (cntEl) cntEl.textContent = `${state.chatSearchIndex + 1} / ${matches.length}`;
    jumpToMessageById(matches[state.chatSearchIndex]);
  }

  function fmtTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function topicLabel(code) {
    if (code === 'product' || code === '产品') return t('topicProduct');
    if (code === 'tech' || code === '工程') return t('topicTech');
    if (code === 'notes' || code === '书摘') return t('topicNotes');
    return code || t('topicProduct');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('aynSocToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 2200);
  }

  function openAuthModal() { globalScope.dispatchEvent(new CustomEvent('ayn-auth-open')); }

  function getAuthUser() {
    if (globalScope.AuthSDK && typeof globalScope.AuthSDK.getState === 'function') {
      const st = globalScope.AuthSDK.getState();
      if (st && st.token && st.user) return st.user;
    }
    return null;
  }

  function hasStoredToken() { return Boolean(globalScope.SocialAPI && globalScope.SocialAPI.getToken()); }
  function isAuthLoading() { return Boolean(!state.authBootTimeout && hasStoredToken() && !getAuthUser()); }
  function isLoggedIn() { return Boolean(hasStoredToken() && getAuthUser()); }
  function hasUsername() {
    const u = getAuthUser();
    return Boolean(u && typeof u.username === 'string' && u.username.trim().length >= 4);
  }
  function isSocialReady() { return isLoggedIn() && hasUsername(); }

  function requireSocialReady() {
    if (isAuthLoading()) { toast(t('loadingAuthTitle')); return false; }
    if (!isLoggedIn()) { toast(t('toastNeedAuth')); openAuthModal(); return false; }
    if (!hasUsername()) { toast(t('toastNeedUser')); openAuthModal(); return false; }
    return true;
  }

  async function withContainerBusy(containerEl, label, fn) {
    if (!containerEl) return await fn();
    if (containerEl.querySelector(':scope > .ayn-soc-busy-overlay')) return;
    const overlay = document.createElement('div');
    overlay.className = 'ayn-soc-busy-overlay';
    overlay.innerHTML = `<span class="ayn-soc-spin is-lg" aria-hidden="true"></span><span>${esc(label || t('loadingList'))}</span>`;
    containerEl.appendChild(overlay);
    try { return await fn(); } finally { overlay.remove(); }
  }

  let globalBusyCount = 0;
  async function withGlobalBusy(label, fn) {
    const el = document.getElementById('aynSocGlobalBusy');
    const txt = document.getElementById('aynSocGlobalBusyText');
    globalBusyCount += 1;
    if (txt) txt.textContent = label || t('loadingList');
    if (el) el.classList.add('is-open');
    try {
      return await fn();
    } finally {
      globalBusyCount = Math.max(0, globalBusyCount - 1);
      if (globalBusyCount === 0 && el) el.classList.remove('is-open');
    }
  }


  let confirmResolver = null;
  function closeConfirmDialog(accepted) {
    const mask = document.getElementById('socConfirmMask');
    if (mask) mask.classList.remove('is-open');
    if (confirmResolver) {
      const fn = confirmResolver;
      confirmResolver = null;
      fn(Boolean(accepted));
    }
  }

  function openConfirmDialog(opts = {}) {
    return new Promise((resolve) => {
      if (confirmResolver) closeConfirmDialog(false);
      confirmResolver = resolve;
      const mask = document.getElementById('socConfirmMask');
      const titleEl = document.getElementById('socConfirmTitle');
      const descEl = document.getElementById('socConfirmDesc');
      const cancelBtn = document.getElementById('socConfirmCancelBtn');
      const okBtn = document.getElementById('socConfirmOkBtn');
      if (!mask || !titleEl || !descEl || !cancelBtn || !okBtn) {
        confirmResolver = null;
        resolve(false);
        return;
      }
      const iconEl = document.getElementById('socConfirmIcon');
      if (iconEl) iconEl.innerHTML = opts.icon || ICON_TRASH;
      titleEl.textContent = opts.title || '';
      descEl.textContent = opts.message || '';
      cancelBtn.textContent = opts.cancelText || t('cancel');
      okBtn.textContent = opts.confirmText || t('deleteCta');
      okBtn.className = 'ayn-soc-btn ' + (opts.destructive === false ? 'ayn-soc-btn-primary' : 'ayn-soc-btn-danger');
      mask.classList.add('is-open');
      cancelBtn.focus();
    });
  }


  function displayNameFor(actorId, peerProfile) {
    const note = actorId && state.notes[actorId];
    if (note && note.remark_name) return note.remark_name;
    if (peerProfile && peerProfile.display_name) return peerProfile.display_name;
    if (peerProfile && peerProfile.handle) return peerProfile.handle;
    return actorId || '?';
  }

  // ---------- 1. 静态文案同步 ----------
  function applyI18nLabels() {
    const setText = (id, key) => { const el = document.getElementById(id); if (el) el.textContent = t(key); };
    const setAttr = (id, attr, key) => { const el = document.getElementById(id); if (el) el.setAttribute(attr, t(key)); };

    setAttr('osNavMessages', 'data-tip', 'navSocial');
    setAttr('osNavMessages', 'aria-label', 'navSocial');
    setAttr('osNavPublic', 'data-tip', 'navPublic');
    setAttr('osNavPublic', 'aria-label', 'navPublic');

    setAttr('socSearchInput', 'placeholder', 'searchPh');
    setAttr('socBackHubBtn', 'title', 'backTip');
    setAttr('socBackHubBtn', 'aria-label', 'backTip');
    setAttr('socOpenDrawerBtn', 'title', 'noteTip');
    setAttr('socOpenDrawerBtn', 'aria-label', 'noteTip');
    setAttr('socE2eeBtn', 'title', 'e2eeTip');
    setAttr('socE2eeBtn', 'aria-label', 'e2eeTip');
    setText('socAiAskTitle', 'aiAskTitle');
    setAttr('socAiAskInput', 'placeholder', 'aiAskPh');
    setText('socAiAskSendBtn', 'send');
    setText('socAiInsertBtn', 'aiInsertBtn');
    setText('socAiCopyBtn', 'copyTip');
    setAttr('socAiCloseBtn', 'title', 'close');
    setAttr('socAiCloseBtn', 'aria-label', 'close');
    setText('socAiPrivacyNote', 'aiPrivacyNote');
    setAttr('socChatInput', 'placeholder', 'msgPh');
    setAttr('socSendBtn', 'title', 'send');
    setAttr('socSendBtn', 'aria-label', 'send');
    setAttr('socAttachBtn', 'title', 'attachTip');
    setAttr('socAttachBtn', 'aria-label', 'attachTip');
    setAttr('space-messages', 'aria-label', 'navSocial');
    setAttr('space-public', 'aria-label', 'navPublic');
    setAttr('socPostInput', 'placeholder', 'postPh');

    setText('socTopicAll', 'topicAll');
    setText('socTopicProduct', 'topicProduct');
    setText('socTopicTech', 'topicTech');
    setText('socTopicNotes', 'topicNotes');
    setText('socPTopicProduct', 'topicProduct');
    setText('socPTopicTech', 'topicTech');
    setText('socPTopicNotes', 'topicNotes');
    setText('socPostSubmitBtn', 'post');
    setText('socPubTitleLabel', 'navPublic');

    setText('socEditProfileHeading', 'editProfileTitle');
    setText('socUploadAvatarLabel', 'uploadAvatar');
    setText('socResetAvatarBtn', 'resetUidAvatar');
    setText('socAvatarHintLabel', 'avatarHint');
    setText('socHandleFieldLabel', 'handleLabel');
    setText('socNameFieldLabel', 'nameLabel');
    setText('socBioFieldLabel', 'bioField');
    setText('socStatusFieldLabel', 'statusField');
    setAttr('socEditStatus', 'placeholder', 'statusPh');
    setText('socEditCancelBtn', 'cancel');
    setText('socSaveProfileBtn', 'save');
    setText('socClearConvBtn', 'clearConv');
    setText('socDrawerCloseBtn', 'close');
    setText('socSaveDrawerBtn', 'save');
    setText('socNewConnHeading', 'newConnTitle');
    setAttr('socNewTabFriend', 'title', 'addTab');
    setAttr('socNewTabFriend', 'aria-label', 'addTab');
    setAttr('socNewGroupTab', 'title', 'groupTab');
    setAttr('socNewGroupTab', 'aria-label', 'groupTab');
    setText('socNewCancelBtn', 'cancel');
    setText('socConfirmNewBtn', 'confirm');
    setText('socForwardHeading', 'forwardTitle');
    setText('socForwardCancelBtn', 'cancel');
  }

  // ---------- 2. 头像同步与空间开关 ----------
  function syncUnifiedProfileAvatar() {
    const authUser = getAuthUser();
    const uidSeed = (authUser && (authUser.uid || authUser.id || authUser.sub)) || state.actorId || '';
    const avatarVal = state.me && state.me.avatar ? String(state.me.avatar) : '';
    const fallback = (state.me && state.me.display_name) || (authUser && authUser.username) || 'A';

    const resolvedSrc = (isLoggedIn() && uidSeed) ? resolveAvatarSrc(avatarVal, fallback, uidSeed) : '';

    const modalAvatar = document.getElementById('aynUnifiedProfileAvatar');
    if (modalAvatar) {
      if (resolvedSrc) {
        if (modalAvatar.dataset.avatarSrc !== resolvedSrc) {
          modalAvatar.dataset.avatarSrc = resolvedSrc;
          modalAvatar.innerHTML = renderAvatarInner(avatarVal, fallback, uidSeed);
        }
      } else {
        delete modalAvatar.dataset.avatarSrc;
        modalAvatar.textContent = String(fallback).slice(0, 1).toUpperCase();
      }
    }

    const topMedallion = document.querySelector('#topAuthTriggerBtn .ayn-auth-top-medallion');
    if (topMedallion) {
      const oldSoc = topMedallion.querySelector('.ayn-soc-medallion-img');
      const initialEl = topMedallion.querySelector('.ayn-auth-top-initial');
      if (resolvedSrc) {
        if (initialEl) initialEl.style.display = 'none';
        let holder = oldSoc;
        if (!holder) {
          holder = document.createElement('span');
          holder.className = 'ayn-soc-medallion-img';
          holder.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:100%;height:100%;';
          topMedallion.insertBefore(holder, topMedallion.firstChild);
        }
        if (holder.dataset.avatarSrc !== resolvedSrc) {
          holder.dataset.avatarSrc = resolvedSrc;
          holder.innerHTML = renderAvatarInner(avatarVal, fallback, uidSeed);
        }
        topMedallion.classList.add('has-soc-avatar');
      } else {
        if (oldSoc) oldSoc.remove();
        if (initialEl) initialEl.style.display = '';
        topMedallion.classList.remove('has-soc-avatar');
      }
    }
  }

  function setElVisible(el, visible) {
    if (!el) return;
    el.classList.toggle('hidden', !visible);
    el.classList.toggle('ayn-soc-hidden', !visible);
    if (!visible) el.style.setProperty('display', 'none', 'important');
    else el.style.removeProperty('display');
  }

  function computeSpaceVisibility() {
    const c = cfg();
    const masterOn = c.enabled !== false;
    const sp = c.spaces || {};
    const cfgMsg = sp.messages !== false;
    const cfgPub = sp.public === true;
    const respectStage = c.respectServerStage !== false;
    return {
      masterOn,
      showMsg: masterOn && cfgMsg,
      showPub: masterOn && cfgPub && (!respectStage || state.stage === 'full_public')
    };
  }

  function applySpaceVisibility() {
    const { masterOn, showMsg, showPub } = computeSpaceVisibility();
    setElVisible(document.getElementById('osNavMessages'), showMsg);
    setElVisible(document.getElementById('osNavPublic'), showPub);
    setElVisible(document.getElementById('osNavSocialSep'), showMsg || showPub);

    const grpTab = document.getElementById('socNewGroupTab');
    if (grpTab) grpTab.classList.toggle('ayn-soc-hidden', state.stage === 'dm_only');
    const newTabs = document.getElementById('socNewTabs');
    if (newTabs) newTabs.classList.toggle('ayn-soc-hidden', state.stage === 'dm_only');

    if (!masterOn || (state.activeSpace === 'messages' && !showMsg) || (state.activeSpace === 'public' && !showPub)) {
      closeSocialSpaces();
    }
  }

  // ---------- 3. DOM 挂载 ----------
  function mountDom() {
    if (document.getElementById('aynSocRoot')) return;
    const root = document.createElement('div');
    root.id = 'aynSocRoot';
    root.className = 'ayn-soc-root';
    root.innerHTML = `
      <section id="space-messages" class="ayn-soc-space" aria-label="Social">
        <div class="ayn-soc-frame">
          <div id="socMsgGate" class="ayn-soc-gate ayn-soc-hidden"></div>

          <!-- VIEW A: 静谧社交主页（个人名片 + 好友申请 + 通讯录） -->
          <div id="socHubView" class="ayn-soc-hub ayn-soc-hidden">
            <div class="ayn-soc-hub-scroll">
              <div id="socMeCard" class="ayn-soc-me-card"></div>
              <div id="socReqPanel" class="ayn-soc-hub-panel ayn-soc-hidden"></div>
              <div id="socStoragePanel" class="ayn-soc-hub-panel ayn-soc-hidden"></div>

              <div class="ayn-soc-dir-bar">
                <div class="ayn-soc-search-wrap">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
                  <input id="socSearchInput" class="ayn-soc-input" type="text" />
                </div>
              </div>

              <div id="socDirectoryList" class="ayn-soc-dir-list"></div>
              <div id="socDirectoryFooter" class="ayn-soc-dir-footer ayn-soc-hidden"></div>
            </div>
          </div>

          <!-- VIEW B: 单焦点聊天窗体（带 ← 返回通讯录按钮） -->
          <div id="socChatView" class="ayn-soc-chat-view ayn-soc-hidden">
            <header class="ayn-soc-chat-bar">
              <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                <button id="socBackHubBtn" type="button" class="ayn-soc-icon-btn">${ICON_BACK}</button>
                <div id="socChatHeadAvatar"></div>
                <div style="min-width:0;">
                  <div id="socChatTitle" style="font-size:14.5px;font-weight:600;letter-spacing:-0.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
                  <div id="socChatSub" style="font-size:11.5px;color:var(--soc-ink-3);"></div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:4px;">
                <button type="button" class="ayn-soc-icon-btn" id="socChatSearchBtn" title="${esc(tv('searchChatTip'))}" aria-label="${esc(tv('searchChatTip'))}">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.4" y2="16.4"/></svg>
                </button>
                <button type="button" class="ayn-soc-icon-btn ayn-soc-e2ee-btn" id="socE2eeBtn">${ICON_LOCK}</button>
                <button type="button" class="ayn-soc-icon-btn" id="socOpenDrawerBtn">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9.5" cy="10.5" r="2.2"/><path d="M6.2 16.5c.7-1.7 2-2.5 3.3-2.5s2.6.8 3.3 2.5"/><line x1="15" y1="9.5" x2="18.5" y2="9.5"/><line x1="15" y1="13" x2="18.5" y2="13"/>
                  </svg>
                </button>
              </div>
            </header>

            <div id="socChatSearchBar" class="ayn-soc-chat-search-bar ayn-soc-hidden">
              <input id="socChatSearchInput" type="text" class="ayn-soc-chat-search-input" autocomplete="off" placeholder="${esc(tv('searchChatPh'))}" />
              <span id="socChatSearchCount" class="ayn-soc-chat-search-count ayn-soc-num"></span>
              <button type="button" id="socChatSearchPrev" class="ayn-soc-icon-btn is-sm" aria-label="Previous">↑</button>
              <button type="button" id="socChatSearchNext" class="ayn-soc-icon-btn is-sm" aria-label="Next">↓</button>
              <button type="button" id="socChatSearchClose" class="ayn-soc-icon-btn is-sm" aria-label="Close">${ICON_CLOSE}</button>
            </div>

            <div id="socChatTopBanner" class="ayn-soc-chat-top-banner ayn-soc-hidden" role="status" aria-live="polite"></div>

            <div id="socChatScroll" class="ayn-soc-chat-scroll">
              <div id="socChatStream" class="ayn-soc-stream"></div>
            </div>

            <button type="button" id="socNewMsgPill" class="ayn-soc-new-msg-pill ayn-soc-hidden"></button>

            <div id="socChatDock" class="ayn-soc-dock">
              <div id="socAiModeBar" class="ayn-soc-ai-mode-bar ayn-soc-hidden"></div>
              <div id="socReplyBar" class="ayn-soc-reply-bar ayn-soc-hidden"></div>
              <div id="socPendingFileBar" class="ayn-soc-pending-bar ayn-soc-hidden"></div>
              <form id="socChatForm" class="ayn-soc-inline-composer">
                <button type="button" id="socAttachBtn" class="ayn-soc-attach-btn">${ICON_PAPERCLIP}</button>
                <input id="socFileInput" type="file" accept=".md,.markdown,.txt,.json,.csv,.js,.ts,.py,.css,.html,.xml,.yaml,.yml,text/*,image/*" style="display:none;" />
                <textarea id="socChatInput" rows="1" autocomplete="off"></textarea>
                <button type="submit" id="socSendBtn" class="ayn-soc-send-circle"></button>
              </form>
            </div>
            <div id="socChatStatusWrap" class="ayn-soc-dock ayn-soc-hidden"></div>
          </div>
        </div>
      </section>

      <!-- 公共空间 -->
      <section id="space-public" class="ayn-soc-space" aria-label="Feed">
        <div class="ayn-soc-frame">
          <div id="socPubGate" class="ayn-soc-gate ayn-soc-hidden"></div>
          <div id="socPubContent" style="display:flex;flex-direction:column;flex:1;min-height:0;">
            <header class="ayn-soc-chat-bar">
              <div style="display:flex;align-items:center;gap:4px;">
                <button id="socTopicAll" type="button" class="ayn-soc-pill is-active" data-soc-topic=""></button>
                <button id="socTopicProduct" type="button" class="ayn-soc-pill" data-soc-topic="product"></button>
                <button id="socTopicTech" type="button" class="ayn-soc-pill" data-soc-topic="tech"></button>
                <button id="socTopicNotes" type="button" class="ayn-soc-pill" data-soc-topic="notes"></button>
              </div>
              <span id="socPubTitleLabel" style="font-size:12px;color:var(--soc-ink-3);"></span>
            </header>
            <div class="ayn-soc-pub-scroll">
              <div class="ayn-soc-pub-col">
                <form id="socPostForm" class="ayn-soc-pub-composer">
                  <textarea id="socPostInput" rows="2"></textarea>
                  <div class="ayn-soc-composer-foot">
                    <div style="display:flex;gap:4px;">
                      <button id="socPTopicProduct" type="button" class="ayn-soc-pill is-active" data-soc-ptopic="product"></button>
                      <button id="socPTopicTech" type="button" class="ayn-soc-pill" data-soc-ptopic="tech"></button>
                      <button id="socPTopicNotes" type="button" class="ayn-soc-pill" data-soc-ptopic="notes"></button>
                    </div>
                    <button id="socPostSubmitBtn" type="submit" class="ayn-soc-btn ayn-soc-btn-primary ayn-soc-btn-sm"></button>
                  </div>
                </form>
                <div id="socFeedList"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 编辑个人资料弹窗 -->
      <div id="socEditProfileMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" id="socEditProfileModal">
          <h3 id="socEditProfileHeading"></h3>
          <div style="display:flex;align-items:center;gap:14px;">
            <div id="socAvatarPreview"></div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <label class="ayn-soc-btn ayn-soc-btn-sm" style="cursor:pointer;">
                  <span id="socUploadAvatarLabel"></span>
                  <input id="socAvatarFile" type="file" accept="image/*" style="display:none;" />
                </label>
                <button id="socResetAvatarBtn" type="button" class="ayn-soc-btn ayn-soc-btn-sm"></button>
              </div>
              <span id="socAvatarHintLabel" style="font-size:11px;color:var(--soc-ink-3);"></span>
            </div>
          </div>
          <div class="ayn-soc-field">
            <label id="socHandleFieldLabel"></label>
            <input id="socEditHandle" class="ayn-soc-input" type="text" readonly style="opacity:0.7;cursor:not-allowed;" />
          </div>
          <div class="ayn-soc-field">
            <label id="socNameFieldLabel"></label>
            <input id="socEditName" class="ayn-soc-input" type="text" maxlength="40" />
          </div>
          <div class="ayn-soc-field">
            <label id="socBioFieldLabel"></label>
            <textarea id="socEditBio" class="ayn-soc-textarea" rows="2" maxlength="200"></textarea>
          </div>
          <div class="ayn-soc-field">
            <label id="socStatusFieldLabel"></label>
            <input id="socEditStatus" class="ayn-soc-input" type="text" maxlength="60" />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="socEditCancelBtn" type="button" class="ayn-soc-btn" data-soc-close="socEditProfileMask"></button>
            <button id="socSaveProfileBtn" type="button" class="ayn-soc-btn ayn-soc-btn-primary"></button>
          </div>
        </div>
      </div>

      <!-- 联系人备注 / 群设置弹窗 -->
      <div id="socDrawerMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" id="socDrawerModal">
          <h3 id="socDrawerTitle"></h3>
          <div id="socDrawerBody" style="display:flex;flex-direction:column;gap:10px;"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <button type="button" class="ayn-soc-btn ayn-soc-btn-sm" id="socClearConvBtn" style="color:var(--soc-danger);"></button>
            <div style="display:flex;gap:8px;">
              <button id="socDrawerCloseBtn" type="button" class="ayn-soc-btn" data-soc-close="socDrawerMask"></button>
              <button id="socSaveDrawerBtn" type="button" class="ayn-soc-btn ayn-soc-btn-primary"></button>
            </div>
          </div>
        </div>
      </div>

      <!-- 新建连接弹窗（加好友 / 建群） -->
      <div id="socNewConvMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" id="socNewConvModal">
          <h3 id="socNewConnHeading"></h3>
          <div style="display:flex;gap:4px;" id="socNewTabs">
            <button id="socNewTabFriend" type="button" class="ayn-soc-icon-btn is-sm is-active" data-soc-newtab="friend">${ICON_USER_PLUS}</button>
            <button id="socNewGroupTab" type="button" class="ayn-soc-icon-btn is-sm ayn-soc-hidden" data-soc-newtab="group">${ICON_GROUPS}</button>
          </div>
          <div id="socNewFormBody" style="display:flex;flex-direction:column;gap:10px;"></div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button id="socNewCancelBtn" type="button" class="ayn-soc-btn" data-soc-close="socNewConvMask"></button>
            <button id="socConfirmNewBtn" type="button" class="ayn-soc-btn ayn-soc-btn-primary"></button>
          </div>
        </div>
      </div>

      <!-- 引用转发选择器 -->
      <div id="socForwardMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" id="socForwardModal">
          <h3 id="socForwardHeading"></h3>
          <div id="socForwardList" style="display:flex;flex-direction:column;gap:6px;"></div>
          <div style="display:flex;justify-content:flex-end;">
            <button id="socForwardCancelBtn" type="button" class="ayn-soc-btn" data-soc-close="socForwardMask"></button>
          </div>
        </div>
      </div>

      <!-- 文档预览弹窗（MD / 文本） -->
      <div id="socDocPreviewMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" style="width:min(560px,100%);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="min-width:0;">
              <h3 id="socDocPreviewTitle" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></h3>
              <div id="socDocPreviewMeta" style="font-size:11.5px;color:var(--soc-ink-3);margin-top:2px;"></div>
            </div>
            <div style="display:flex;gap:4px;flex-shrink:0;">
              <button id="socDocPreviewCopyBtn" type="button" class="ayn-soc-icon-btn is-sm">${ICON_COPY}</button>
              <button id="socDocPreviewDlBtn" type="button" class="ayn-soc-icon-btn is-sm">${ICON_DOWNLOAD}</button>
              <button type="button" class="ayn-soc-icon-btn is-sm" data-soc-close="socDocPreviewMask">${ICON_CLOSE}</button>
            </div>
          </div>
          <pre id="socDocPreviewBody" class="ayn-soc-doc-pre"></pre>
        </div>
      </div>

      <!-- 图片大图预览 Lightbox -->
      <div id="socImgLightboxMask" class="ayn-soc-mask">
        <div class="ayn-soc-lightbox-box">
          <img id="socLightboxImg" class="ayn-soc-lightbox-img" alt="" />
          <div class="ayn-soc-lightbox-bar">
            <span id="socLightboxName" style="max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></span>
            <button id="socLightboxDlBtn" type="button" class="ayn-soc-icon-btn is-sm">${ICON_DOWNLOAD}</button>
            <button type="button" class="ayn-soc-icon-btn is-sm" data-soc-close="socImgLightboxMask">${ICON_CLOSE}</button>
          </div>
        </div>
      </div>

      <!-- 联系人行功能下拉菜单 -->
      <div id="socContactMenuPopover" class="ayn-soc-row-menu" role="menu"></div>

      <!-- 气泡 AI 助手提问弹窗 -->
      <div id="socAiAskMask" class="ayn-soc-mask">
        <div class="ayn-soc-modal" id="socAiAskModal" style="width:min(460px,100%);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="ayn-soc-ai-badge">${ICON_BOT}</span>
              <h3 id="socAiAskTitle"></h3>
            </div>
            <button id="socAiCloseBtn" type="button" class="ayn-soc-icon-btn is-sm" data-soc-close="socAiAskMask">${ICON_CLOSE}</button>
          </div>
          <div id="socAiQuoteBox" class="ayn-soc-ai-quote"></div>
          <div id="socAiPrivacyNote" class="ayn-soc-ai-note"></div>
          <form id="socAiAskForm" style="display:flex;gap:8px;align-items:center;">
            <input id="socAiAskInput" class="ayn-soc-input" type="text" autocomplete="off" />
            <button id="socAiAskSendBtn" type="submit" class="ayn-soc-btn ayn-soc-btn-primary ayn-soc-btn-sm" style="height:36px;padding:0 14px;"></button>
          </form>
          <div id="socAiReplyWrap" class="ayn-soc-hidden" style="display:flex;flex-direction:column;gap:8px;">
            <div id="socAiReplyBox" class="ayn-soc-ai-reply"></div>
            <div style="display:flex;justify-content:flex-end;gap:6px;">
              <button id="socAiCopyBtn" type="button" class="ayn-soc-btn ayn-soc-btn-sm"></button>
              <button id="socAiInsertBtn" type="button" class="ayn-soc-btn ayn-soc-btn-primary ayn-soc-btn-sm"></button>
            </div>
          </div>
        </div>
      </div>

      <!-- 当前会话本地 AI 问答记录弹窗（仅自己可见，数据独立） -->
      <div id="socAiHistoryMask" class="ayn-soc-mask" role="dialog" aria-modal="true" aria-labelledby="socAiHistoryTitle">
        <div class="ayn-soc-modal ayn-soc-ai-hist-modal" id="socAiHistoryModal">
          <div class="ayn-soc-ai-hist-head">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span class="ayn-soc-ai-badge">${ICON_BOT}</span>
              <h3 id="socAiHistoryTitle" style="margin:0;font-size:14px;font-weight:600;"></h3>
              <span id="socAiHistoryBadge" class="ayn-soc-private-badge ayn-soc-num"></span>
            </div>
            <button type="button" class="ayn-soc-icon-btn is-sm" data-soc-close="socAiHistoryMask" aria-label="Close">${ICON_CLOSE}</button>
          </div>
          <div class="ayn-soc-ai-hist-subbar">
            <span id="socAiHistorySub"></span>
            <button type="button" id="socAiHistoryClearBtn" class="ayn-soc-ai-head-btn"></button>
          </div>
          <div id="socAiHistoryBody" class="ayn-soc-ai-hist-body"></div>
        </div>
      </div>

      <!-- 自定义 Apple HIG 确认弹框（替代浏览器原生 confirm） -->
      <div id="socConfirmMask" class="ayn-soc-mask" role="alertdialog" aria-modal="true" aria-labelledby="socConfirmTitle" aria-describedby="socConfirmDesc">
        <div class="ayn-soc-alert" id="socConfirmDialog">
          <div id="socConfirmIcon" class="ayn-soc-alert-icon" aria-hidden="true">${ICON_TRASH}</div>
          <h4 id="socConfirmTitle" class="ayn-soc-alert-title"></h4>
          <p id="socConfirmDesc" class="ayn-soc-alert-desc"></p>
          <div class="ayn-soc-alert-acts">
            <button id="socConfirmCancelBtn" type="button" class="ayn-soc-btn"></button>
            <button id="socConfirmOkBtn" type="button" class="ayn-soc-btn ayn-soc-btn-danger"></button>
          </div>
        </div>
      </div>

      <!-- 全局异步操作遮罩 -->
      <div id="aynSocGlobalBusy" class="ayn-soc-global-busy" role="status" aria-live="polite" aria-busy="true">
        <div class="ayn-soc-global-busy-card">
          <span class="ayn-soc-spin is-lg" aria-hidden="true"></span>
          <span id="aynSocGlobalBusyText"></span>
        </div>
      </div>

      <div id="aynSocPaidTip" class="ayn-soc-paid-tip" role="tooltip" aria-hidden="true"></div>
      <div id="aynSocToast" class="ayn-soc-toast"></div>
    `;
    document.body.appendChild(root);
    document.getElementById('socSendBtn').innerHTML = ICON_SEND;
    applyI18nLabels();
    bindDomEvents();
  }

  // ---------- 4. 门禁 & 社交主页渲染 ----------
  function renderGateHtml(kind) {
    if (isAuthLoading()) {
      return `<span class="ayn-soc-spin is-lg" aria-hidden="true"></span><h3>${esc(t('loadingAuthTitle'))}</h3><p>${esc(t('loadingAuthDesc'))}</p>`;
    }
    const perkHtml = `
      <div class="ayn-soc-gate-perk">
        <span class="ayn-soc-paid-handle">${ICON_PAID_BOT}<span class="ayn-soc-paid-handle-txt">${esc(t('paidPerkSample'))}</span></span>
        <span class="ayn-soc-gate-perk-text">${esc(t('paidPerkGate'))}</span>
      </div>
    `;
    if (!isLoggedIn()) {
      const spaceName = kind === 'public' ? t('navPublic') : t('navSocial');
      return `
        <div class="ayn-soc-gate-icon" aria-hidden="true">${ICON_GROUPS}</div>
        <h3>${esc(t('loginTitle', { space: spaceName }))}</h3>
        <p>${esc(t('loginDesc'))}</p>
        ${perkHtml}
        <button type="button" class="ayn-soc-btn ayn-soc-btn-primary" data-soc-open-auth="1">${esc(t('loginCta'))}</button>
      `;
    }
    return `
      <div class="ayn-soc-gate-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></svg>
      </div>
      <h3>${esc(t('needUserTitle'))}</h3>
      <p>${esc(t('needUserDesc'))}</p>
      ${perkHtml}
      <button type="button" class="ayn-soc-btn ayn-soc-btn-primary" data-soc-open-auth="1">${esc(t('needUserCta'))}</button>
    `;
  }

  function renderSocialShell() {
    const ready = isSocialReady();
    const gate = document.getElementById('socMsgGate');
    const hub = document.getElementById('socHubView');
    const chat = document.getElementById('socChatView');
    if (!gate || !hub || !chat) return;

    if (!ready) {
      gate.classList.remove('ayn-soc-hidden');
      hub.classList.add('ayn-soc-hidden');
      chat.classList.add('ayn-soc-hidden');
      gate.innerHTML = renderGateHtml('messages');
      return;
    }

    gate.classList.add('ayn-soc-hidden');
    const inChat = state.viewMode === 'chat' && Boolean(state.activeConvId);
    hub.classList.toggle('ayn-soc-hidden', inChat);
    chat.classList.toggle('ayn-soc-hidden', !inChat);

    if (inChat) {
      renderChat(true);
    } else {
      renderMeCard();
      renderRequestsPanel();
      renderStoragePanel();
      renderDirectory();
    }
  }

  function renderMeCard() {
    const card = document.getElementById('socMeCard');
    if (!card) return;
    const authUser = getAuthUser() || {};
    const me = state.me || {};
    const uidSeed = authUser.uid || authUser.id || authUser.sub || state.actorId || '';
    const handle = authUser.username || me.handle || '';
    const name = me.display_name || handle;
    const mergedReqs = state.requests;
    const reqCount = mergedReqs.incoming.length;
    const reqOpen = state.showReqPanel !== null ? state.showReqPanel : (reqCount > 0);
    const avSrc = resolveAvatarSrc(me.avatar, name, uidSeed);
    const mePaid = isPaidHandleObj(me) || isPaidHandleObj(authUser);
    const sig = JSON.stringify([avSrc, name, handle, mePaid, me.status_text || '', me.bio || '', reqCount, reqOpen, state.showStoragePanel, getLang()]);
    if (card.dataset.renderSig === sig) return;
    card.dataset.renderSig = sig;

    card.innerHTML = `
      <div class="ayn-soc-me-left">
        ${renderAvatarHtml(me.avatar, name, 'is-lg', uidSeed)}
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:15.5px;font-weight:700;letter-spacing:-0.015em;">${esc(name)}</span>
            ${renderHandleHtml(handle, me, authUser)}
            ${me.status_text ? `<span class="ayn-soc-tag-chip">${esc(me.status_text)}</span>` : ''}
          </div>
          <div style="font-size:12.5px;color:var(--soc-ink-2);margin-top:4px;line-height:1.45;">${esc(me.bio || t('noBio'))}</div>
        </div>
      </div>
      <div class="ayn-soc-me-actions">
        <button type="button" class="ayn-soc-icon-btn ${reqOpen ? 'is-active' : ''}" id="socHubReqBtn" title="${esc(t('reqTip'))}" aria-label="${esc(t('reqTip'))}">
          ${ICON_BELL}
          ${reqCount > 0 ? `<span class="ayn-soc-icon-badge ayn-soc-num">${reqCount > 9 ? '9+' : reqCount}</span>` : ''}
        </button>
        <button type="button" class="ayn-soc-icon-btn ${state.showStoragePanel ? 'is-active' : ''}" id="socHubStorageBtn" title="${esc(t('storageTip'))}" aria-label="${esc(t('storageTip'))}">${ICON_DB}</button>
        <button type="button" class="ayn-soc-icon-btn" id="socHubEditBtn" title="${esc(t('editBtn'))}" aria-label="${esc(t('editBtn'))}">${ICON_EDIT}</button>
        <button type="button" class="ayn-soc-icon-btn" id="socHubRefreshBtn" title="${esc(t('refreshTip'))}" aria-label="${esc(t('refreshTip'))}">${ICON_REFRESH}</button>
        <button type="button" class="ayn-soc-icon-btn is-primary" id="socHubAddBtn" title="${esc(t('newTip'))}" aria-label="${esc(t('newTip'))}">${ICON_PLUS}</button>
      </div>
    `;

    card.querySelector('#socHubReqBtn')?.addEventListener('click', () => {
      const curOpen = state.showReqPanel !== null ? state.showReqPanel : (state.requests.incoming.length > 0);
      state.showReqPanel = !curOpen;
      renderMeCard();
      renderRequestsPanel();
    });
    card.querySelector('#socHubStorageBtn')?.addEventListener('click', () => {
      state.showStoragePanel = !state.showStoragePanel;
      renderMeCard();
      renderStoragePanel();
      if (state.showStoragePanel) refreshStorageStats();
    });
    card.querySelector('#socHubEditBtn')?.addEventListener('click', openEditProfileModal);
    card.querySelector('#socHubRefreshBtn')?.addEventListener('click', async () => {
      await withGlobalBusy(t('loadingSync'), async () => {
        await syncAuthedData({ forceReloadChat: false });
      });
      toast(t('toastSynced'));
    });
    card.querySelector('#socHubAddBtn')?.addEventListener('click', () => {
      currentNewTab = 'friend';
      renderNewConvTab();
      document.getElementById('socNewConvMask').classList.add('is-open');
    });
  }

  function renderRequestsPanel() {
    const panel = document.getElementById('socReqPanel');
    if (!panel) return;
    const mergedReqs = state.requests;
    const hasIncoming = mergedReqs.incoming.length > 0;
    const visible = state.showReqPanel !== null ? state.showReqPanel : hasIncoming;
    panel.classList.toggle('ayn-soc-hidden', !visible);
    if (!visible) return;

    const list = state.reqTab === 'incoming' ? mergedReqs.incoming : mergedReqs.outgoing;
    panel.innerHTML = `
      <div class="ayn-soc-hub-panel-head">
        <span style="font-size:12.5px;font-weight:600;">${esc(t('reqTitle'))}</span>
        <div class="ayn-soc-icon-seg">
          <button type="button" class="ayn-soc-icon-seg-btn ${state.reqTab === 'incoming' ? 'is-active' : ''}" data-soc-reqtab="incoming" title="${esc(t('reqIn'))}" aria-label="${esc(t('reqIn'))}">${ICON_INBOX}<span class="ayn-soc-num">${mergedReqs.incoming.length}</span></button>
          <button type="button" class="ayn-soc-icon-seg-btn ${state.reqTab === 'outgoing' ? 'is-active' : ''}" data-soc-reqtab="outgoing" title="${esc(t('reqOut'))}" aria-label="${esc(t('reqOut'))}">${ICON_OUTBOX}<span class="ayn-soc-num">${mergedReqs.outgoing.length}</span></button>
        </div>
      </div>
      <div id="socHubReqList" class="ayn-soc-req-scroll"></div>
    `;

    panel.querySelectorAll('[data-soc-reqtab]').forEach((btn) => {
      btn.addEventListener('click', () => { state.reqTab = btn.dataset.socReqtab; renderRequestsPanel(); });
    });

    const box = panel.querySelector('#socHubReqList');
    if (!list.length) {
      box.innerHTML = `<div style="font-size:12px;color:var(--soc-ink-3);padding:4px 2px;">${esc(state.reqTab === 'incoming' ? t('noReqIn') : t('noReqOut'))}</div>`;
      return;
    }

    list.forEach((r) => {
      const peer = r.peer || {};
      const item = document.createElement('div');
      item.className = 'ayn-soc-req-item';
      item.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
          ${renderAvatarHtml(peer.avatar, peer.display_name || peer.handle, 'is-sm', peer.actor_id || r.from_actor || r.to_actor)}
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;min-width:0;"><span style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(peer.display_name || peer.handle || r.from_actor)}</span>${renderHandleHtml(peer.handle || '', peer, null, 'is-compact')}</div>
            ${r.note ? `<div style="font-size:12px;color:var(--soc-ink-2);margin-top:2px;">${esc(r.note)}</div>` : ''}
          </div>
        </div>
        ${state.reqTab === 'incoming' ? `
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="ayn-soc-icon-btn is-sm" data-act="ignore" title="${esc(t('ignore'))}">${ICON_CLOSE}</button>
            <button type="button" class="ayn-soc-icon-btn is-sm is-primary" data-act="accept" title="${esc(t('accept'))}">${ICON_CHECK}</button>
          </div>
        ` : `<span style="font-size:11.5px;color:var(--soc-ink-3);flex-shrink:0;">${esc(t('waiting'))}</span>`}
      `;
      item.querySelector('[data-act="accept"]')?.addEventListener('click', () => handleRespondRequest(r, 'accept', panel));
      item.querySelector('[data-act="ignore"]')?.addEventListener('click', () => handleRespondRequest(r, 'ignore', panel));
      box.appendChild(item);
    });
  }

  function renderStoragePanel() {
    const panel = document.getElementById('socStoragePanel');
    if (!panel) return;
    panel.classList.toggle('ayn-soc-hidden', !state.showStoragePanel);
    if (!state.showStoragePanel) return;
    const st = state.storageStats;
    panel.innerHTML = `
      <div class="ayn-soc-hub-panel-head">
        <div>
          <div style="font-size:12.5px;font-weight:600;">${esc(t('storageTitle'))} <span class="ayn-soc-num" style="font-weight:400;color:var(--soc-ink-2);margin-left:6px;">${st ? esc(t('statsUnit', { n: st.messageCount, size: formatBytes(st.approxBytes) })) : esc(t('counting'))}</span></div>
          <div style="font-size:11.5px;color:var(--soc-ink-3);margin-top:2px;">${esc(t('storageSub'))}</div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0;">
          <button type="button" class="ayn-soc-icon-btn is-sm" id="socHubPrune30Btn" title="${esc(t('prune30'))}">${ICON_CLOCK}</button>
          <button type="button" class="ayn-soc-icon-btn is-sm is-danger" id="socHubClearAllBtn" title="${esc(t('clearCache'))}">${ICON_TRASH}</button>
        </div>
      </div>
    `;
    panel.querySelector('#socHubPrune30Btn')?.addEventListener('click', async () => {
      await withGlobalBusy(t('busyPrune'), async () => {
        const deleted = await globalScope.SocialIDB.pruneOlderThanDays(state.actorId, 30);
        await refreshStorageStats();
        toast(t('toastPruned', { n: deleted }));
      });
    });
    panel.querySelector('#socHubClearAllBtn')?.addEventListener('click', async () => {
      if (!(await openConfirmDialog({ title: t('confirmClearAllTitle'), message: t('confirmClearAll'), confirmText: t('clearCta') }))) return;
      await withGlobalBusy(t('busyClear'), async () => {
        await globalScope.SocialIDB.clearActorData(state.actorId);
        state.activeMessages = [];
        state.hasMoreMessages = false;
        state.convMetas = {};
        state.unreadByConv = {};
        await refreshStorageStats();
        renderDirectory();
        toast(t('toastClearedAll'));
      });
    });
  }

  async function refreshStorageStats() {
    if (!state.actorId || !globalScope.SocialIDB) { state.storageStats = null; return; }
    try { state.storageStats = await globalScope.SocialIDB.getStats(state.actorId); } catch (_) { state.storageStats = null; }
    renderStoragePanel();
  }

  async function deleteContactAndHistory(ct, convId, displayName, containerEl) {
    if (!(await openConfirmDialog({ title: t('confirmRemoveTitle'), message: t('confirmRemove', { name: displayName }), confirmText: t('deleteCta') }))) return;
    await withGlobalBusy(t('busyDelete'), async () => {
      try {
        await globalScope.SocialAPI.deleteContact(ct.actor_id);
        if (globalScope.SocialIDB && state.actorId) {
          await globalScope.SocialIDB.deleteContact(state.actorId, ct.actor_id);
          if (convId) await globalScope.SocialIDB.clearConversation(state.actorId, convId);
        }
        state.contacts = state.contacts.filter((x) => x.actor_id !== ct.actor_id);
        if (convId) state.convs = state.convs.filter((x) => x.conv_id !== convId);
        if (convId) {
          delete state.convMetas[convId];
          delete state.unreadByConv[convId];
        }
        toast(t('toastRemoved'));
        if (state.viewMode === 'chat' && state.activeConvId === convId) {
          backToHub();
        } else {
          renderSocialShell();
        }
        await syncAuthedData({ forceReloadChat: false });
      } catch (err) {
        toast(errText(err));
      }
    });
  }

  async function toggleBlockContact(ct, containerEl) {
    const isBlocked = ct.status === 'blocked';
    if (!isBlocked) {
      const displayName = displayNameFor(ct.actor_id, ct.profile);
      const confirmed = await openConfirmDialog({
        title: t('confirmBlockTitle'),
        message: t('confirmBlock', { name: displayName }),
        confirmText: t('block'),
        icon: ICON_BLOCK
      });
      if (!confirmed) return;
    }
    await withGlobalBusy(t('busyBlock'), async () => {
      try {
        await globalScope.SocialAPI.setContactBlock(ct.actor_id, !isBlocked);
        ct.status = isBlocked ? 'active' : 'blocked';
        toast(isBlocked ? t('toastUnblocked') : t('toastBlocked'));
        await syncAuthedData({ forceReloadChat: state.viewMode === 'chat' });
        renderSocialShell();
      } catch (err) {
        toast(errText(err));
      }
    });
  }

  let activeMenuAnchor = null;
  function closeContactRowMenu() {
    const pop = document.getElementById('socContactMenuPopover');
    if (pop) pop.classList.remove('is-open');
    activeMenuAnchor = null;
  }

  function openContactRowMenu(anchorBtn, ctx) {
    const pop = document.getElementById('socContactMenuPopover');
    if (!pop || !anchorBtn) return;
    if (pop.classList.contains('is-open') && activeMenuAnchor === anchorBtn) {
      closeContactRowMenu();
      return;
    }
    activeMenuAnchor = anchorBtn;
    const { ct, convId, name, st, isBlockedByMe, row } = ctx;
    const pinnedNow = isConvPinned(convId);
    const mutedNow = isConvMuted(convId);
    pop.innerHTML = `
      ${convId ? `<button type="button" class="ayn-soc-row-menu-item" data-menu-act="pin">${ICON_PIN}<span>${esc(pinnedNow ? t('unpinConv') : t('pinConv'))}</span></button>` : ''}
      ${convId ? `<button type="button" class="ayn-soc-row-menu-item" data-menu-act="mute">${ICON_MUTE}<span>${esc(mutedNow ? t('unmuteConv') : t('muteConv'))}</span></button>` : ''}
      <button type="button" class="ayn-soc-row-menu-item" data-menu-act="note">${ICON_EDIT}<span>${esc(t('note'))}</span></button>
      ${st !== 'deleted_by_peer' ? `<button type="button" class="ayn-soc-row-menu-item" data-menu-act="block">${isBlockedByMe ? ICON_UNBLOCK : ICON_BLOCK}<span>${esc(isBlockedByMe ? t('unblock') : t('block'))}</span></button>` : ''}
      <button type="button" class="ayn-soc-row-menu-item is-danger" data-menu-act="remove">${ICON_TRASH}<span>${esc(t('remove'))}</span></button>
    `;
    pop.classList.add('is-open');

    const rect = anchorBtn.getBoundingClientRect();
    const popW = pop.offsetWidth || 152;
    const popH = pop.offsetHeight || 112;
    const left = Math.max(12, Math.min(rect.right - popW, globalScope.innerWidth - popW - 12));
    const openUp = (rect.bottom + popH + 12) > globalScope.innerHeight;
    const top = openUp ? Math.max(12, rect.top - popH - 6) : (rect.bottom + 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';

    pop.querySelector('[data-menu-act="pin"]')?.addEventListener('click', () => {
      closeContactRowMenu();
      togglePinConv(convId);
    });
    pop.querySelector('[data-menu-act="mute"]')?.addEventListener('click', () => {
      closeContactRowMenu();
      toggleMuteConv(convId);
    });
    pop.querySelector('[data-menu-act="note"]')?.addEventListener('click', () => {
      closeContactRowMenu();
      openContactNoteModal(ct);
    });
    pop.querySelector('[data-menu-act="block"]')?.addEventListener('click', () => {
      closeContactRowMenu();
      toggleBlockContact(ct, row);
    });
    pop.querySelector('[data-menu-act="remove"]')?.addEventListener('click', () => {
      closeContactRowMenu();
      deleteContactAndHistory(ct, convId, name, row);
    });
  }

  let aiContextText = '';
  let aiLastReply = '';
  function openAiAskModal(msgObj) {
    if (!msgObj) return;
    let snippet = msgObj.text || '';
    if (msgObj.file) {
      if (msgObj.file.kind === 'doc') {
        const docContent = String(msgObj.file.content || '').slice(0, 1200);
        snippet = `[${msgObj.file.name || 'Document'}]\n${docContent}${snippet ? '\n\n' + snippet : ''}`;
      } else if (msgObj.file.kind === 'image') {
        snippet = `[Image: ${msgObj.file.name || 'image'}]${snippet ? ' ' + snippet : ''}`;
      }
    }
    aiContextText = snippet.trim();
    aiLastReply = '';
    document.getElementById('socAiQuoteBox').textContent = aiContextText.slice(0, 320) + (aiContextText.length > 320 ? '…' : '');
    const inp = document.getElementById('socAiAskInput');
    if (inp) inp.value = '';
    document.getElementById('socAiReplyWrap')?.classList.add('ayn-soc-hidden');
    document.getElementById('socAiReplyBox').textContent = '';
    document.getElementById('socAiAskMask')?.classList.add('is-open');
    setTimeout(() => inp?.focus(), 40);
  }

  function renderDirectory() {
    const list = document.getElementById('socDirectoryList');
    if (!list) return;

    const allContacts = state.contacts;
    const allConvs = state.convs;

    if (!state.hasSyncedOnce && !allContacts.length && !allConvs.length) {
      delete list.dataset.renderSig;
      list.innerHTML = `<div class="ayn-soc-loading-row"><span class="ayn-soc-spin is-lg"></span><span>${esc(t('loadingList'))}</span></div>`;
      const footerEl = document.getElementById('socDirectoryFooter');
      if (footerEl) footerEl.classList.add('ayn-soc-hidden');
      return;
    }

    const q = state.search.trim().toLowerCase();
    const entries = [];

    allContacts.forEach((ct) => {
      const p = ct.profile || {};
      const n = state.notes[ct.actor_id] || ct.note || {};
      const convId = ct.conv_id || (allConvs.find((c) => c.kind === 'dm' && c.peer && c.peer.actor_id === ct.actor_id)?.conv_id || '');
      const name = n.remark_name || p.display_name || p.handle || ct.actor_id;
      const hay = [name, p.display_name, p.handle, n.tag, p.bio].filter(Boolean).join(' ').toLowerCase();
      if (q && !hay.includes(q)) return;
      entries.push({ kind: 'contact', ct, p, n, convId, name });
    });

    if (state.stage !== 'dm_only') {
      allConvs.filter((c) => c.kind === 'group').forEach((g) => {
        const hay = [g.title, g.announcement].filter(Boolean).join(' ').toLowerCase();
        if (q && !hay.includes(q)) return;
        entries.push({ kind: 'group', g, convId: g.conv_id, name: g.title });
      });
    }

    const footerEl = document.getElementById('socDirectoryFooter');
    const totalFriends = allContacts.length;
    const shownFriends = entries.filter((e) => e.kind === 'contact').length;

    ensurePrefsLoaded();
    entries.sort((a, b) => {
      const pa = isConvPinned(a.convId) ? (Number(state.pinnedConvs[a.convId]) || 1) : 0;
      const pb = isConvPinned(b.convId) ? (Number(state.pinnedConvs[b.convId]) || 1) : 0;
      if (pa !== pb) return pb - pa;
      const ta = (a.convId && state.convMetas[a.convId] && state.convMetas[a.convId].last_ts) ? Number(state.convMetas[a.convId].last_ts) : 0;
      const tb = (b.convId && state.convMetas[b.convId] && state.convMetas[b.convId].last_ts) ? Number(state.convMetas[b.convId].last_ts) : 0;
      return tb - ta;
    });

    const dirSig = JSON.stringify([
      getLang(),
      q,
      entries.map((item) => {
        const meta = item.convId ? state.convMetas[item.convId] : null;
        const unread = item.convId ? (state.unreadByConv[item.convId] || 0) : 0;
        const pinFlag = isConvPinned(item.convId) ? 1 : 0;
        const muteFlag = isConvMuted(item.convId) ? 1 : 0;
        const draftStr = getConvDraft(item.convId);
        if (item.kind === 'group') {
          return ['g', item.g.conv_id, item.g.title, item.g.announcement || '', item.g.participants.length, meta ? meta.last_text : '', unread, pinFlag, muteFlag, draftStr];
        }
        return [
          pinFlag, muteFlag, draftStr,
          'c',
          item.ct.actor_id,
          item.name,
          item.p.handle || '',
          isPaidHandleObj(item.p),
          item.p.avatar || '',
          item.ct.status || 'active',
          item.n.tag || '',
          meta ? meta.last_text : (item.p.status_text || item.p.bio || ''),
          unread
        ];
      })
    ]);
    if (list.dataset.renderSig === dirSig && list.children.length > 0) return;
    list.dataset.renderSig = dirSig;

    list.innerHTML = '';
    if (!entries.length) {
      const hasAny = allContacts.length > 0 || (state.stage !== 'dm_only' && allConvs.some((c) => c.kind === 'group'));
      list.innerHTML = `
        <div class="ayn-soc-chat-empty">
          <span>${esc(hasAny ? t('emptySearch') : t('emptyContacts'))}</span>
          ${!hasAny ? `<span style="font-size:12px;">${esc(t('emptyContactsHint'))}</span>` : ''}
        </div>
      `;
      if (footerEl) {
        if (totalFriends > 0) {
          footerEl.textContent = q
            ? t('friendsFilterFooter', { shown: 0, total: totalFriends })
            : t('friendsCountFooter', { n: totalFriends, max: state.maxContacts });
          footerEl.classList.remove('ayn-soc-hidden');
        } else {
          footerEl.classList.add('ayn-soc-hidden');
        }
      }
      return;
    }

    if (footerEl) {
      if (totalFriends > 0) {
        footerEl.textContent = q
          ? t('friendsFilterFooter', { shown: shownFriends, total: totalFriends })
          : t('friendsCountFooter', { n: totalFriends, max: state.maxContacts });
        footerEl.classList.remove('ayn-soc-hidden');
      } else {
        footerEl.classList.add('ayn-soc-hidden');
      }
    }

    entries.forEach((item) => {
      const meta = item.convId ? state.convMetas[item.convId] : null;
      const unread = item.convId ? (state.unreadByConv[item.convId] || 0) : 0;
      const pinned = isConvPinned(item.convId);
      const muted = isConvMuted(item.convId);
      const draftTxt = getConvDraft(item.convId);
      const unreadHtml = unread > 0
        ? (muted
            ? `<span class="ayn-soc-muted-dot" aria-label="Unread"></span>`
            : `<span class="ayn-soc-unread-pill ayn-soc-num">${unread > 99 ? '99+' : unread}</span>`)
        : '';
      const row = document.createElement('div');
      row.className = 'ayn-soc-dir-row' + (pinned ? ' is-pinned' : '');

      if (item.kind === 'group') {
        const g = item.g;
        const sub = meta ? meta.last_text : (g.announcement || t('members', { n: g.participants.length }));
        row.innerHTML = `
          <span class="ayn-soc-avatar is-group">${esc(t('groupBadge'))}</span>
          <div class="ayn-soc-dir-main">
            <div class="ayn-soc-dir-top">
              <span class="ayn-soc-dir-name">${esc(g.title)}</span>
              <span class="ayn-soc-dir-handle">${esc(t('members', { n: g.participants.length }))}</span>
            </div>
            <div class="ayn-soc-dir-sub">${esc(sub)}</div>
          </div>
          <div class="ayn-soc-dir-right">
            ${unread > 0 ? `<span class="ayn-soc-unread-pill ayn-soc-num">${unread > 99 ? '99+' : unread}</span>` : ''}
          </div>
        `;
        row.addEventListener('click', () => enterChat(g.conv_id));
      } else {
        const { ct, p, n, convId, name } = item;
        const st = ct.status || 'active';
        const isBlockedByMe = st === 'blocked';
        const statusChip = st === 'blocked'
          ? `<span class="ayn-soc-blocked-chip">${esc(t('blocked'))}</span>`
          : st === 'blocked_by_peer'
            ? `<span class="ayn-soc-blocked-chip">${esc(t('blockedByPeerChip'))}</span>`
            : st === 'deleted_by_peer'
              ? `<span class="ayn-soc-blocked-chip">${esc(t('deletedByPeerChip'))}</span>`
              : (n.tag ? `<span class="ayn-soc-tag-chip">${esc(n.tag)}</span>` : '');
        const sub = meta ? meta.last_text : (p.status_text || p.bio || ('@' + (p.handle || '')));
        const subHtml = draftTxt
          ? `<span class="ayn-soc-draft-tag">${esc(t('draftPrefix'))}</span> ${esc(draftTxt)}`
          : esc(sub);
        row.innerHTML = `
          ${renderAvatarHtml(p.avatar, name, '', ct.actor_id)}
          <div class="ayn-soc-dir-main">
            <div class="ayn-soc-dir-top">
              ${pinned ? `<span class="ayn-soc-pin-ico" title="${esc(t('pinConv'))}">${ICON_PIN}</span>` : ''}
              <span class="ayn-soc-dir-name">${esc(name)}</span>
              ${renderHandleHtml(p.handle || '', p, null, 'ayn-soc-dir-handle')}
              ${statusChip}
              ${muted ? `<span class="ayn-soc-mute-ico" title="${esc(t('muteConv'))}">${ICON_MUTE}</span>` : ''}
            </div>
            <div class="ayn-soc-dir-sub">${subHtml}</div>
          </div>
          <div class="ayn-soc-dir-right">
            ${unreadHtml}
            <div class="ayn-soc-row-acts">
              <button type="button" class="ayn-soc-icon-btn is-sm" data-row-more="1" title="${esc(t('moreMenuTip'))}" aria-label="${esc(t('moreMenuTip'))}">${ICON_MORE}</button>
            </div>
          </div>
        `;
        row.addEventListener('click', (e) => {
          if (e.target.closest('[data-row-more], .ayn-soc-paid-handle[data-paid-title]')) return;
          closeContactRowMenu();
          if (convId) enterChat(convId);
        });
        row.querySelector('[data-row-more]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          openContactRowMenu(e.currentTarget, { ct, convId, name, st, isBlockedByMe, row });
        });
      }
      list.appendChild(row);
    });
  }

  // ---------- 5. 单焦点聊天窗体 & 返回通讯录 ----------
  function renderChatTopBanner() {
    const el = document.getElementById('socChatTopBanner');
    if (!el) return;
    const isOffline = (typeof navigator !== 'undefined' && navigator.onLine === false);
    if (isOffline) {
      el.className = 'ayn-soc-chat-top-banner is-offline';
      el.innerHTML = `
        <span class="ayn-soc-chat-banner-dot is-warn" aria-hidden="true"></span>
        <span class="ayn-soc-chat-banner-txt">${esc(t('chatOfflineBanner'))}</span>
        <button type="button" class="ayn-soc-chat-banner-retry" data-chat-retry="1">${esc(t('chatRetryBtn'))}</button>
      `;
      el.querySelector('[data-chat-retry]')?.addEventListener('click', () => {
        syncAuthedData({ forceReloadChat: true });
      });
      return;
    }
    if (state.networkError) {
      el.className = 'ayn-soc-chat-top-banner is-offline';
      el.innerHTML = `
        <span class="ayn-soc-chat-banner-dot is-warn" aria-hidden="true"></span>
        <span class="ayn-soc-chat-banner-txt">${esc(t('chatDisconnectedBanner'))}</span>
        <button type="button" class="ayn-soc-chat-banner-retry" data-chat-retry="1">${esc(t('chatRetryBtn'))}</button>
      `;
      el.querySelector('[data-chat-retry]')?.addEventListener('click', () => {
        state.networkError = false;
        state.chatInitialLoading = true;
        renderChatTopBanner();
        syncAuthedData({ forceReloadChat: true }).finally(() => {
          state.chatInitialLoading = false;
          renderChatTopBanner();
        });
      });
      return;
    }
    if (state.chatInitialLoading || state.initialSyncing) {
      el.className = 'ayn-soc-chat-top-banner is-loading';
      el.innerHTML = `
        <span class="ayn-soc-spin" aria-hidden="true"></span>
        <span class="ayn-soc-chat-banner-txt">${esc(t('chatLoadingBanner'))}</span>
      `;
      return;
    }
    el.className = 'ayn-soc-chat-top-banner ayn-soc-hidden';
    el.innerHTML = '';
  }

  async function enterChat(convId) {
    if (!convId) return;
    clearReplyTarget();
    state.activeConvId = convId;
    state.viewMode = 'chat';
    state.unreadByConv[convId] = 0;
    updateBadges();
    renderSocialShell();
    closeChatSearch();
    state.pendingNewInChat = 0;
    updateNewMsgPill();
    const inp = document.getElementById('socChatInput');
    if (inp) {
      inp.value = getConvDraft(convId);
      autoResizeSocChatInput();
    }
    state.chatInitialLoading = true;
    renderChatTopBanner();
    try {
      resolvePeerEncPubKey(convId, { forceRefresh: true }).catch(() => {});
      await loadActiveConversationPage(true);
    } finally {
      state.chatInitialLoading = false;
      renderChatTopBanner();
    }
    inp?.focus();
  }

  const SAFE_IMG_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;
  function isSafeImageDataUrl(url) {
    const s = String(url || '').trim();
    return s.length > 0 && s.length <= 60000 && SAFE_IMG_DATA_URL_RE.test(s);
  }

  const PEER_KEY_TTL_MS = 30 * 1000;
  async function resolvePeerEncPubKey(convId, opts = {}) {
    const c = state.convs.find((x) => x.conv_id === convId);
    if (!c || c.kind !== 'dm') return null;
    const peerId = (c.peer && c.peer.actor_id) || (Array.isArray(c.participants) ? c.participants.find((p) => p !== state.actorId) : '');
    if (!peerId) return null;

    const now = Date.now();
    const cached = state.peerKeyCache[peerId];
    const cachedJwk = cached && cached.jwk ? cached.jwk : null;
    if (!opts.forceRefresh && cachedJwk && (now - (cached.fetchedAt || 0) < PEER_KEY_TTL_MS)) {
      return cachedJwk;
    }

    const ct = state.contacts.find((x) => x.actor_id === peerId);
    try {
      const res = await globalScope.SocialAPI.getProfileByActor(peerId);
      const freshJwk = res && res.profile && res.profile.enc_pub_jwk ? res.profile.enc_pub_jwk : null;
      if (freshJwk) {
        const prevX = (c.peer && c.peer.enc_pub_jwk && c.peer.enc_pub_jwk.x) || '';
        state.peerKeyCache[peerId] = { jwk: freshJwk, fetchedAt: Date.now() };
        if (c.peer) c.peer.enc_pub_jwk = freshJwk;
        if (ct && ct.profile) ct.profile.enc_pub_jwk = freshJwk;
        if (prevX && prevX !== freshJwk.x && state.actorId && globalScope.SocialIDB && typeof globalScope.SocialIDB.saveContacts === 'function') {
          globalScope.SocialIDB.saveContacts(state.actorId, state.contacts).catch(() => {});
        }
        return freshJwk;
      }
    } catch (_) {
      // Network failure: fall back to last known key
    }

    return cachedJwk
      || (c.peer && c.peer.enc_pub_jwk)
      || (ct && ct.profile && ct.profile.enc_pub_jwk)
      || null;
  }

  const MAX_DOC_BYTES = 40 * 1024;
  const MAX_IMG_DATAURL_LEN = 40000;
  const TEXT_EXT_RE = /\.(md|markdown|txt|json|csv|js|ts|jsx|tsx|py|css|html|htm|xml|yaml|yml|log|ini|conf|sh|sql)$/i;

  function compressImageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(t('errImgCompressFail')));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error(t('errImgCompressFail')));
        img.onload = () => {
          const maxDims = [960, 720, 560, 420, 320];
          const qualities = [0.80, 0.65, 0.50, 0.38];
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          for (const maxD of maxDims) {
            const scale = Math.min(1, maxD / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            for (const q of qualities) {
              const dataUrl = canvas.toDataURL('image/jpeg', q);
              if (dataUrl.length <= MAX_IMG_DATAURL_LEN) {
                resolve({
                  kind: 'image',
                  name: file.name || 'image.jpg',
                  mime: 'image/jpeg',
                  size: Math.round(dataUrl.length * 0.75),
                  origSize: file.size || 0,
                  width: w,
                  height: h,
                  data_url: dataUrl
                });
                return;
              }
            }
          }
          reject(new Error(t('errImgCompressFail')));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function prepareAttachmentFile(file) {
    if (!file) return;
    if (file.type && file.type.startsWith('image/')) {
      try {
        state.pendingFile = await compressImageToDataUrl(file);
        renderPendingFileBar();
      } catch (err) {
        toast(err.message || t('errImgCompressFail'));
      }
      return;
    }
    const isText = (file.type && (file.type.startsWith('text/') || file.type === 'application/json' || file.type === 'application/xml')) || TEXT_EXT_RE.test(file.name || '');
    if (!isText) {
      toast(t('errUnsupportedFile'));
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      toast(t('errFileTooLarge'));
      return;
    }
    try {
      const content = await file.text();
      state.pendingFile = {
        kind: 'doc',
        name: file.name || 'document.txt',
        mime: file.type || 'text/plain',
        size: file.size,
        content
      };
      renderPendingFileBar();
    } catch (_) {
      toast(t('errGeneric'));
    }
  }

  function clearPendingFile() {
    state.pendingFile = null;
    const inp = document.getElementById('socFileInput');
    if (inp) inp.value = '';
    renderPendingFileBar();
  }

  function renderPendingFileBar() {
    const bar = document.getElementById('socPendingFileBar');
    if (!bar) return;
    const f = state.pendingFile;
    if (!f) {
      bar.classList.add('ayn-soc-hidden');
      bar.innerHTML = '';
      return;
    }
    bar.classList.remove('ayn-soc-hidden');
    bar.innerHTML = `
      <div class="ayn-soc-pending-left">
        ${f.kind === 'image'
          ? `<img class="ayn-soc-pending-thumb" src="${esc(f.data_url)}" alt="" />`
          : `<span class="ayn-soc-pending-doc-ico">${ICON_FILE}</span>`}
        <div style="min-width:0;">
          <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(f.name)}</div>
          <div style="font-size:11.5px;color:var(--soc-ink-3);">${esc(formatBytes(f.size))}${f.kind === 'image' && f.width ? ` · ${f.width}×${f.height}` : ''}${f.kind === 'image' && f.origSize && f.origSize > f.size ? ` · ${esc(tv('compressedTag'))}` : ''}</div>
        </div>
      </div>
      <button type="button" id="socClearPendingFileBtn" class="ayn-soc-icon-btn is-sm" title="${esc(t('cancel'))}">${ICON_CLOSE}</button>
    `;
    bar.querySelector('#socClearPendingFileBtn')?.addEventListener('click', clearPendingFile);
  }

  function triggerDownloadFile(fileObj) {
    if (!fileObj) return;
    const a = document.createElement('a');
    if (fileObj.kind === 'image' && isSafeImageDataUrl(fileObj.data_url)) {
      a.href = fileObj.data_url;
      a.download = fileObj.name || 'image.jpg';
      a.click();
      return;
    }
    const blob = new Blob([String(fileObj.content || '')], { type: fileObj.mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = fileObj.name || 'document.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let previewingDoc = null;
  function openDocPreview(fileObj) {
    if (!fileObj) return;
    previewingDoc = fileObj;
    document.getElementById('socDocPreviewTitle').textContent = fileObj.name || 'document.txt';
    document.getElementById('socDocPreviewMeta').textContent = formatBytes(fileObj.size || (fileObj.content ? fileObj.content.length : 0));
    document.getElementById('socDocPreviewBody').textContent = String(fileObj.content || '');
    document.getElementById('socDocPreviewCopyBtn').title = t('copyTip');
    document.getElementById('socDocPreviewDlBtn').title = t('downloadTip');
    document.getElementById('socDocPreviewMask').classList.add('is-open');
  }

  let previewingImg = null;
  function openImgLightbox(fileObj) {
    if (!fileObj || !isSafeImageDataUrl(fileObj.data_url)) return;
    previewingImg = fileObj;
    document.getElementById('socLightboxImg').src = fileObj.data_url;
    document.getElementById('socLightboxName').textContent = fileObj.name || 'image.jpg';
    document.getElementById('socLightboxDlBtn').title = t('downloadTip');
    document.getElementById('socImgLightboxMask').classList.add('is-open');
  }

  function backToHub() {
    if (state.activeConvId) {
      const inp = document.getElementById('socChatInput');
      if (inp) setConvDraft(state.activeConvId, inp.value);
    }
    closeChatSearch();
    state.pendingNewInChat = 0;
    updateNewMsgPill();
    exitAiAskMode();
    clearReplyTarget();
    state.viewMode = 'hub';
    state.activeConvId = '';
    state.activeMessages = [];
    state.hasMoreMessages = false;
    state.oldestTs = null;
    clearPendingFile();
    renderSocialShell();
  }

  async function loadActiveConversationPage(reset = true) {
    if (!state.actorId || !state.activeConvId || !globalScope.SocialIDB) {
      state.activeMessages = [];
      state.hasMoreMessages = false;
      state.oldestTs = null;
      renderChat(true);
      return;
    }
    const beforeTs = reset ? null : state.oldestTs;
    const page = await globalScope.SocialIDB.getMessagesPage(state.actorId, state.activeConvId, getPageSize(), beforeTs);
    if (reset) {
      state.activeMessages = mergeActiveAiJobs(state.activeConvId, page.items);
    } else {
      const seen = new Set(state.activeMessages.map((m) => m.msg_id));
      state.activeMessages = mergeActiveAiJobs(
        state.activeConvId,
        page.items.filter((m) => !seen.has(m.msg_id)).concat(state.activeMessages)
      );
    }
    state.hasMoreMessages = page.hasMore;
    state.oldestTs = state.activeMessages.length ? state.activeMessages[0].ts : null;
    renderChat(reset);
    if (reset && typeof globalScope.__aynSocResumePendingAi === 'function') {
      globalScope.__aynSocResumePendingAi(state.activeConvId);
    }
  }

  function renderChat(scrollToBottom = true) {
    const c = state.activeConvId ? (state.convs.find((x) => x.conv_id === state.activeConvId) || null) : null;
    if (!c) { backToHub(); return; }

    const titleEl = document.getElementById('socChatTitle');
    const subEl = document.getElementById('socChatSub');
    const headAv = document.getElementById('socChatHeadAvatar');
    const stream = document.getElementById('socChatStream');
    const dock = document.getElementById('socChatDock');
    const statusWrap = document.getElementById('socChatStatusWrap');

    // 在聊天框体内展示屏蔽 / 被屏蔽 / 对方已删除状态横幅
    const convStatus = getConvStatus(c);
    const peerCt = (c.kind === 'dm' && c.peer) ? state.contacts.find((x) => x.actor_id === c.peer.actor_id) : null;
    if (convStatus !== 'active') {
      if (dock) dock.classList.add('ayn-soc-hidden');
      if (statusWrap) {
        statusWrap.classList.remove('ayn-soc-hidden');
        const msgText = convStatus === 'blocked'
          ? t('bannerBlockedByMe')
          : convStatus === 'blocked_by_peer'
            ? t('bannerBlockedByPeer')
            : t('bannerDeletedByPeer');
        const actionHtml = convStatus === 'blocked'
          ? `<button type="button" class="ayn-soc-btn ayn-soc-btn-sm" id="socBannerUnblockBtn">${esc(t('unblock'))}</button>`
          : convStatus === 'deleted_by_peer'
            ? `<button type="button" class="ayn-soc-btn ayn-soc-btn-sm" id="socBannerRemoveBtn" style="color:var(--soc-danger);">${esc(t('removeAllBtn'))}</button>`
            : '';
        statusWrap.innerHTML = `
          <div class="ayn-soc-status-banner">
            <div class="ayn-soc-status-banner-left">
              <span class="ayn-soc-status-banner-icon">${ICON_BLOCK}</span>
              <span>${esc(msgText)}</span>
            </div>
            ${actionHtml}
          </div>
        `;
        statusWrap.querySelector('#socBannerUnblockBtn')?.addEventListener('click', () => {
          if (peerCt) toggleBlockContact(peerCt, statusWrap);
        });
        statusWrap.querySelector('#socBannerRemoveBtn')?.addEventListener('click', () => {
          if (peerCt) {
            const dn = displayNameFor(peerCt.actor_id, peerCt.profile);
            deleteContactAndHistory(peerCt, c.conv_id, dn, statusWrap);
          }
        });
      }
    } else {
      if (dock) dock.classList.remove('ayn-soc-hidden');
      if (statusWrap) {
        statusWrap.classList.add('ayn-soc-hidden');
        statusWrap.innerHTML = '';
      }
    }

    const title = c.kind === 'group' ? c.title : displayNameFor(c.peer?.actor_id, c.peer);
    if (headAv) {
      const headKey = c.kind === 'group'
        ? 'g:' + t('groupBadge')
        : 'p:' + resolveAvatarSrc(c.peer?.avatar, title, c.peer?.actor_id);
      if (headAv.dataset.avatarKey !== headKey) {
        headAv.dataset.avatarKey = headKey;
        headAv.innerHTML = c.kind === 'group'
          ? `<span class="ayn-soc-avatar is-xs is-group">${esc(t('groupBadge'))}</span>`
          : renderAvatarHtml(c.peer?.avatar, title, 'is-xs', c.peer?.actor_id);
      }
    }
    titleEl.textContent = title;
    const note = c.peer ? state.notes[c.peer.actor_id] : null;
    if (c.kind === 'group') {
      subEl.textContent = `${t('members', { n: c.participants.length })}${c.announcement ? ' · ' + c.announcement : ''}`;
    } else {
      const peerObj = c.peer || (peerCt && peerCt.profile) || null;
      const handleHtml = renderHandleHtml(peerObj?.handle || '', peerObj, null, 'is-compact');
      subEl.innerHTML = `${handleHtml}${note && note.tag ? `<span class="ayn-soc-sub-sep"> · ${esc(note.tag)}</span>` : ''}`;
    }

    const scroll = document.getElementById('socChatScroll');
    const prevHeight = scroll.scrollHeight;
    const prevScrollTop = scroll.scrollTop;
    stream.innerHTML = '';

    if (state.hasMoreMessages) {
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'ayn-soc-btn ayn-soc-btn-sm ayn-soc-load-more';
      moreBtn.textContent = t('loadMore');
      moreBtn.addEventListener('click', () => loadActiveConversationPage(false));
      stream.appendChild(moreBtn);
    }

    if (!state.activeMessages.length) {
      stream.innerHTML = `<div class="ayn-soc-chat-empty"><span>${esc(t('emptyChatReady'))}</span></div>`;
      return;
    }

    const authUserForChat = getAuthUser() || {};
    const myChatAvatar = state.me?.avatar || '';
    const myChatName = state.me?.display_name || authUserForChat.username || 'Me';
    const myChatSeed = authUserForChat.uid || authUserForChat.id || authUserForChat.sub || state.actorId || '';
    const peerProfileObj = c.peer || (peerCt && peerCt.profile) || null;

    const aiQaPairs = buildAiQaPairs(state.activeMessages);
    let lastDayKey = '';
    let prevSender = '';
    let prevAiKind = '';
    let prevTs = 0;
    let prevWasRecalled = true;
    state.activeMessages.forEach((m) => {
      // Pure friend stream: hide all user AI questions & older AI replies (kept in AI History modal)
      const aiKind = getInlineAiKind(m);
      if (aiKind) return;

      let dayChanged = false;
      if (m.ts) {
        const dk = getLocalDayKey(m.ts);
        if (dk && dk !== lastDayKey) {
          lastDayKey = dk;
          dayChanged = true;
          const divEl = document.createElement('div');
          divEl.className = 'ayn-soc-date-divider';
          divEl.innerHTML = `<span>${esc(formatDateDivider(m.ts))}</span>`;
          stream.appendChild(divEl);
        }
      }
      const isAiAsk = false;
      const curAiKind = '';
      const isMe = m.from_actor === state.actorId;
      if (m.recalled) {
        prevSender = '';
        prevAiKind = '';
        prevTs = 0;
        prevWasRecalled = true;
        const recRow = document.createElement('div');
        recRow.className = 'ayn-soc-recalled-row';
        recRow.setAttribute('data-msg-id', String(m.msg_id || ''));
        const recByMe = (m.recalled_by || m.from_actor) === state.actorId;
        recRow.textContent = recByMe ? t('recalledByMe') : t('recalledByPeer');
        stream.appendChild(recRow);
        return;
      }

      const curTs = Number(m.ts || 0);
      const isGrouped = Boolean(
        !dayChanged &&
        !prevWasRecalled &&
        !isAiAsk &&
        !prevAiKind &&
        prevSender &&
        m.from_actor === prevSender &&
        curTs && prevTs &&
        Math.abs(curTs - prevTs) <= 180000
      );
      prevSender = m.from_actor || '';
      prevAiKind = curAiKind;
      prevTs = curTs;
      prevWasRecalled = false;

      const row = document.createElement('div');
      row.className = 'ayn-soc-msg ' + (isMe ? 'is-me' : 'is-peer') + (isAiAsk ? ' is-ai-ask' : '') + (isGrouped ? ' is-grouped' : '') + (m._pending ? ' is-pending' : '') + (m._failed ? ' is-failed' : '');
      if (m.msg_id) row.setAttribute('data-msg-id', String(m.msg_id));

      // 双方头像（连续消息自动隐藏重复头像以保持清爽节奏）
      const avWrap = document.createElement('div');
      avWrap.className = 'ayn-soc-msg-av';
      if (!isGrouped) {
        if (isMe) {
          avWrap.innerHTML = renderAvatarHtml(myChatAvatar, myChatName, 'is-msg', myChatSeed);
        } else if (c.kind === 'group') {
          const senderCt = state.contacts.find((x) => x.actor_id === m.from_actor);
          const sProf = senderCt && senderCt.profile ? senderCt.profile : null;
          avWrap.innerHTML = renderAvatarHtml(sProf?.avatar, m.sender_name || sProf?.display_name || m.from_actor, 'is-msg', m.from_actor);
        } else {
          avWrap.innerHTML = renderAvatarHtml(peerProfileObj?.avatar, title, 'is-msg', peerProfileObj?.actor_id || m.from_actor);
        }
      }
      row.appendChild(avWrap);

      const bodyCol = document.createElement('div');
      bodyCol.className = 'ayn-soc-msg-body';

      if (c.kind === 'group' && !isMe && !isGrouped) {
        const s = document.createElement('div');
        s.className = 'ayn-soc-msg-sender';
        s.textContent = m.sender_name || m.from_actor;
        bodyCol.appendChild(s);
      }
      const isDecryptErr = Boolean(
        m.text && (
          m.text === t('decryptFailedMsg') ||
          /^\[(?:Unable to decrypt|无法解密|無法解密|復号できません|복호화 불가|Déchiffrement impossible|No se pudo descifrar).*\]$/i.test(String(m.text))
        )
      );
      const b = document.createElement('div');
      b.className = 'ayn-soc-bubble' + (isDecryptErr ? ' is-decrypt-failed' : '');
      if (isAiAsk) {
        const askHead = document.createElement('div');
        askHead.className = 'ayn-soc-ai-ask-head';
        askHead.innerHTML = `<span class="ayn-soc-ai-ask-label">${ICON_BOT}<span>${esc(t('aiAskTip'))}</span></span><span class="ayn-soc-private-badge">${ICON_EYE_OFF}<span>${esc(tv('aiPrivateBadge'))}</span></span>`;
        b.appendChild(askHead);
      }
      const inlineAiQuote = isAiAsk ? getInlineAiQuote(m) : null;
      if (inlineAiQuote) {
        const qBox = document.createElement('div');
        qBox.className = 'ayn-soc-ai-inline-quote';
        qBox.innerHTML = `<div class="ayn-soc-ai-inline-quote-who">${esc(tv('aiQuotePrefix'))}${inlineAiQuote.sender ? ' ' + esc(inlineAiQuote.sender) : ''}</div><div>${esc(inlineAiQuote.text)}</div>`;
        if (inlineAiQuote.msg_id) {
          qBox.style.cursor = 'pointer';
          qBox.addEventListener('click', (ev) => {
            ev.stopPropagation();
            jumpToMessageById(inlineAiQuote.msg_id);
          });
        }
        b.appendChild(qBox);
      }
      if (m.file && m.file.kind === 'image' && isSafeImageDataUrl(m.file.data_url)) {
        const imgEl = document.createElement('img');
        imgEl.className = 'ayn-soc-msg-img';
        imgEl.src = m.file.data_url;
        imgEl.alt = m.file.name || '';
        imgEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openImgLightbox(m.file);
        });
        b.appendChild(imgEl);
        if (m.text) {
          const cap = document.createElement('div');
          cap.className = 'ayn-soc-msg-caption';
          renderSafeTextWithLinks(cap, m.text);
          b.appendChild(cap);
        }
      } else if (m.file && m.file.kind === 'doc') {
        const card = document.createElement('div');
        card.className = 'ayn-soc-file-card';
        card.innerHTML = `
          <span class="ayn-soc-file-card-ico">${ICON_FILE}</span>
          <div class="ayn-soc-file-card-meta">
            <div class="ayn-soc-file-card-name">${esc(m.file.name || 'document.txt')}</div>
            <div class="ayn-soc-file-card-size ayn-soc-num">${esc(formatBytes(m.file.size || (m.file.content ? m.file.content.length : 0)))}</div>
          </div>
          <div class="ayn-soc-file-card-acts">
            <button type="button" class="ayn-soc-icon-btn is-sm" data-doc-act="preview" title="${esc(t('previewTip'))}">${ICON_EYE}</button>
            <button type="button" class="ayn-soc-icon-btn is-sm" data-doc-act="download" title="${esc(t('downloadTip'))}">${ICON_DOWNLOAD}</button>
          </div>
        `;
        card.querySelector('[data-doc-act="preview"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openDocPreview(m.file);
        });
        card.querySelector('[data-doc-act="download"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          triggerDownloadFile(m.file);
        });
        b.appendChild(card);
        if (m.text) {
          const cap = document.createElement('div');
          cap.className = 'ayn-soc-msg-caption';
          renderSafeTextWithLinks(cap, m.text);
          b.appendChild(cap);
        }
      } else {
        const txtEl = document.createElement('div');
        txtEl.className = 'ayn-soc-msg-text';
        if (isDecryptErr) {
          txtEl.textContent = m.text || '';
          b.appendChild(txtEl);
          const hintRow = document.createElement('div');
          hintRow.className = 'ayn-soc-decrypt-actions';
          const hintTxt = document.createElement('span');
          hintTxt.textContent = tv('decryptHint');
          hintRow.appendChild(hintTxt);
          if (c.kind === 'dm') {
            const refBtn = document.createElement('button');
            refBtn.type = 'button';
            refBtn.className = 'ayn-soc-decrypt-retry';
            refBtn.textContent = tv('refreshKeyBtn');
            refBtn.addEventListener('click', async (ev) => {
              ev.stopPropagation();
              refBtn.disabled = true;
              try {
                if (c.peer && c.peer.actor_id) delete state.peerKeyCache[c.peer.actor_id];
                await resolvePeerEncPubKey(state.activeConvId, { forceRefresh: true });
                toast(tv('keyRefreshed'));
              } catch (err) {
                toast(errText(err));
              } finally {
                refBtn.disabled = false;
              }
            });
            hintRow.appendChild(refBtn);
          }
          b.appendChild(hintRow);
        } else {
          renderSafeTextWithLinks(txtEl, m.text || '');
          b.appendChild(txtEl);
        }
      }
      if (m.quote && !m.quote._ai_inline) {
        const q = document.createElement('div');
        q.className = 'ayn-soc-quote';
        q.textContent = `${m.quote.author || ''} @${m.quote.handle || ''}：${m.quote.text || ''}`;
        b.appendChild(q);
      }
      b.addEventListener('click', () => {
        const sel = globalScope.getSelection ? String(globalScope.getSelection()) : '';
        if (sel.length > 0) return;
        const already = row.classList.contains('is-selected');
        stream.querySelectorAll('.ayn-soc-msg.is-selected').forEach((el) => el.classList.remove('is-selected'));
        if (!already) row.classList.add('is-selected');
      });

      const bubbleWrap = document.createElement('div');
      bubbleWrap.className = 'ayn-soc-bubble-wrap';

      const topActs = document.createElement('div');
      topActs.className = 'ayn-soc-msg-top-acts';
      topActs.setAttribute('role', 'toolbar');

      const aiBtn = document.createElement('button');
      aiBtn.type = 'button';
      aiBtn.className = 'ayn-soc-msg-ai';
      aiBtn.title = t('aiAskTip');
      aiBtn.setAttribute('aria-label', t('aiAskTip'));
      aiBtn.innerHTML = ICON_BOT;
      aiBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        row.classList.remove('is-selected');
        const askSenderName = isMe ? myChatName : (c.kind === 'group' ? (m.sender_name || m.from_actor) : title);
        enterAiAskMode(m, askSenderName);
      });
      topActs.appendChild(aiBtn);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ayn-soc-msg-act is-danger';
      delBtn.title = t('deleteMsgTip');
      delBtn.setAttribute('aria-label', t('deleteMsgTip'));
      delBtn.innerHTML = ICON_TRASH;
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        row.classList.remove('is-selected');
        deleteLocalMessage(m);
      });
      topActs.appendChild(delBtn);

      bubbleWrap.appendChild(topActs);
      bubbleWrap.appendChild(b);
      bodyCol.appendChild(bubbleWrap);

      if (m.reply_to && m.reply_to.snippet) {
        const rq = document.createElement('button');
        rq.type = 'button';
        rq.className = 'ayn-soc-reply-ref';
        const rSender = m.reply_to.sender ? `${m.reply_to.sender}: ` : '';
        rq.textContent = rSender + m.reply_to.snippet;
        rq.addEventListener('click', (ev) => {
          ev.stopPropagation();
          jumpToMessageById(m.reply_to.msg_id);
        });
        bodyCol.appendChild(rq);
      }

      const foot = document.createElement('div');
      foot.className = 'ayn-soc-msg-foot';
      if (m._pending) {
        const stEl = document.createElement('span');
        stEl.className = 'ayn-soc-msg-status is-sending';
        stEl.textContent = tv('sending');
        foot.appendChild(stEl);
      } else if (m._failed) {
        const stEl = document.createElement('span');
        stEl.className = 'ayn-soc-msg-status is-failed';
        stEl.textContent = tv('sendFailed');
        foot.appendChild(stEl);
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'ayn-soc-msg-retry-btn';
        retryBtn.textContent = tv('retrySend');
        retryBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (globalScope.__aynSocRetryMsg) globalScope.__aynSocRetryMsg(m);
        });
        foot.appendChild(retryBtn);
      } else if (m.ts) {
        if (isAiAsk) {
          const pv = document.createElement('span');
          pv.className = 'ayn-soc-private-badge is-foot';
          pv.innerHTML = `${ICON_EYE_OFF}<span>${esc(tv('aiLocalFootBadge'))}</span>`;
          foot.appendChild(pv);
        }
        const tm = document.createElement('span');
        tm.className = 'ayn-soc-msg-time ayn-soc-num';
        tm.textContent = fmtTime(m.ts);
        foot.appendChild(tm);
      }
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ayn-soc-msg-copy';
      copyBtn.title = t('copyTip');
      copyBtn.setAttribute('aria-label', t('copyTip'));
      copyBtn.innerHTML = ICON_COPY;
      copyBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const fullText = (m.quote && !m.quote._ai_inline)
          ? `${m.text || ''}\n> ${m.quote.author || ''} @${m.quote.handle || ''}：${m.quote.text || ''}`
          : (m.text || '');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(fullText);
          } else {
            const ta = document.createElement('textarea');
            ta.value = fullText;
            ta.style.cssText = 'position:fixed;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
          }
          toast(t('toastCopied'));
        } catch (_) {}
      });
      foot.appendChild(copyBtn);

      if (!isAiAsk) {
        const senderNameForReply = isMe ? myChatName : (c.kind === 'group' ? (m.sender_name || m.from_actor) : title);
        const replyBtn = document.createElement('button');
        replyBtn.type = 'button';
        replyBtn.className = 'ayn-soc-msg-act';
        replyBtn.title = t('replyTip');
        replyBtn.setAttribute('aria-label', t('replyTip'));
        replyBtn.innerHTML = ICON_REPLY;
        replyBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          setReplyTarget(m, senderNameForReply);
        });
        foot.appendChild(replyBtn);
      }

      if (isMe && !isAiAsk && m.ts && (Date.now() - Number(m.ts) <= RECALL_WINDOW_MS)) {
        const recallBtn = document.createElement('button');
        recallBtn.type = 'button';
        recallBtn.className = 'ayn-soc-msg-act';
        recallBtn.title = t('recallTip');
        recallBtn.setAttribute('aria-label', t('recallTip'));
        recallBtn.innerHTML = ICON_RECALL;
        recallBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          recallOwnMessage(m);
        });
        foot.appendChild(recallBtn);
      }

      bodyCol.appendChild(foot);
      row.appendChild(bodyCol);
      stream.appendChild(row);
    });

    // Render AT MOST ONE latest private AI response (hidden if user clicked "Hide" until next question)
    if (!isAiResponseHidden(state.activeConvId) && aiQaPairs.length > 0) {
      const latestPair = aiQaPairs[aiQaPairs.length - 1];
      const m = latestPair.replyMsg;
      const aiState = m._aiState || 'done';

      const row = document.createElement('div');
      row.className = 'ayn-soc-msg is-peer is-ai-reply';
      if (m.msg_id) row.setAttribute('data-msg-id', String(m.msg_id));

      const avWrap = document.createElement('div');
      avWrap.className = 'ayn-soc-msg-av';
      avWrap.innerHTML = `<span class="ayn-soc-avatar is-msg is-ai-av">${ICON_BOT}</span>`;
      row.appendChild(avWrap);

      const bodyCol = document.createElement('div');
      bodyCol.className = 'ayn-soc-msg-body';

      const b = document.createElement('div');
      b.className = 'ayn-soc-bubble is-ai-reply-bubble';

      const headEl = document.createElement('div');
      headEl.className = 'ayn-soc-ai-reply-head';
      headEl.innerHTML = `
        <div class="ayn-soc-ai-head-left">
          <span class="ayn-soc-ai-reply-brand">${esc(tv('aiRespBrand'))}</span>
          <span class="ayn-soc-private-badge">${ICON_EYE_OFF}<span>${esc(tv('aiPrivateBadge'))}</span></span>
        </div>
        <div class="ayn-soc-ai-head-acts">
          <button type="button" class="ayn-soc-ai-head-btn ayn-soc-num" data-ai-head="history">${ICON_HISTORY}<span>${esc(tv('aiHistoryBtn'))} (${aiQaPairs.length})</span></button>
          <button type="button" class="ayn-soc-ai-head-btn" data-ai-head="hide">${esc(tv('aiHideBtn'))}</button>
        </div>
      `;
      headEl.querySelector('[data-ai-head="history"]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openAiHistoryModal();
      });
      headEl.querySelector('[data-ai-head="hide"]')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setAiResponseHidden(state.activeConvId, true);
        renderChat('preserve');
        toast(tv('aiHiddenToast'));
      });
      b.appendChild(headEl);

      if (latestPair.question || latestPair.quoteText) {
        const ctxEl = document.createElement('div');
        ctxEl.className = 'ayn-soc-ai-prompt-ctx';
        ctxEl.innerHTML =
          (latestPair.question ? `<div class="ayn-soc-ai-prompt-q">${esc(tv('aiAskLabel'))}${esc(latestPair.question)}</div>` : '') +
          (latestPair.quoteText ? `<div class="ayn-soc-ai-prompt-ref">${esc(tv('aiQuotePrefix'))}${latestPair.quoteSender ? ' ' + esc(latestPair.quoteSender) : ''}: ${esc(latestPair.quoteText)}</div>` : '');
        if (latestPair.quoteMsgId) {
          ctxEl.style.cursor = 'pointer';
          ctxEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            jumpToMessageById(latestPair.quoteMsgId);
          });
        }
        b.appendChild(ctxEl);
      }

      const contentHost = document.createElement('div');
      contentHost.className = 'ayn-soc-ai-reply-content md-content';
      if (aiState === 'thinking') {
        contentHost.innerHTML = '<div class="ios-typing-dots" aria-label="Thinking"><span></span><span></span><span></span></div>';
      } else if (aiState === 'streaming') {
        contentHost.innerHTML = renderAiMarkdownSafe(m.text || '') + '<span class="ayn-soc-ai-cursor"></span>';
      } else {
        contentHost.innerHTML = renderAiMarkdownSafe(m.text || t('aiFailed'));
      }
      b.appendChild(contentHost);

      if (aiState === 'done' || aiState === 'error') {
        const acts = document.createElement('div');
        acts.className = 'ayn-soc-ai-reply-acts';

        if (m.text && aiState === 'done') {
          const fillBtn = document.createElement('button');
          fillBtn.type = 'button';
          fillBtn.className = 'ayn-soc-ai-chip-btn is-primary';
          fillBtn.textContent = tv('aiFillReply');
          fillBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            exitAiAskMode();
            const inp = document.getElementById('socChatInput');
            if (inp) {
              inp.value = String(m.text || '').trim();
              autoResizeSocChatInput();
              inp.focus();
            }
            toast(tv('aiFilledToast'));
          });
          acts.appendChild(fillBtn);

          const cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.className = 'ayn-soc-ai-chip-btn';
          cpBtn.textContent = t('copyTip');
          cpBtn.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            try {
              await navigator.clipboard.writeText(String(m.text || ''));
              toast(t('toastCopied'));
            } catch (_) {}
          });
          acts.appendChild(cpBtn);

          const fuBtn = document.createElement('button');
          fuBtn.type = 'button';
          fuBtn.className = 'ayn-soc-ai-chip-btn';
          fuBtn.textContent = tv('aiFollowUp');
          fuBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            enterAiAskMode(m, tv('aiAssistantName'));
          });
          acts.appendChild(fuBtn);
        }

        b.appendChild(acts);

        b.addEventListener('click', (ev) => {
          if (ev.target && ev.target.closest('button, a')) return;
          const sel = globalScope.getSelection ? String(globalScope.getSelection()) : '';
          if (sel.length > 0) return;
          const already = row.classList.contains('is-selected');
          stream.querySelectorAll('.ayn-soc-msg.is-selected').forEach((el) => el.classList.remove('is-selected'));
          if (!already) row.classList.add('is-selected');
        });
      }

      const bubbleWrap = document.createElement('div');
      bubbleWrap.className = 'ayn-soc-bubble-wrap';
      if (aiState === 'done' || aiState === 'error') {
        const topActs = document.createElement('div');
        topActs.className = 'ayn-soc-msg-top-acts';
        topActs.setAttribute('role', 'toolbar');
        if (m.text && aiState === 'done') {
          const aiBtn = document.createElement('button');
          aiBtn.type = 'button';
          aiBtn.className = 'ayn-soc-msg-ai';
          aiBtn.title = tv('aiFollowUp');
          aiBtn.setAttribute('aria-label', tv('aiFollowUp'));
          aiBtn.innerHTML = ICON_BOT;
          aiBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            row.classList.remove('is-selected');
            enterAiAskMode(m, tv('aiAssistantName'));
          });
          topActs.appendChild(aiBtn);
        }
        const hideTopBtn = document.createElement('button');
        hideTopBtn.type = 'button';
        hideTopBtn.className = 'ayn-soc-msg-act';
        hideTopBtn.title = tv('aiHideBtn');
        hideTopBtn.setAttribute('aria-label', tv('aiHideBtn'));
        hideTopBtn.innerHTML = ICON_EYE_OFF;
        hideTopBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          row.classList.remove('is-selected');
          setAiResponseHidden(state.activeConvId, true);
          renderChat('preserve');
          toast(tv('aiHiddenToast'));
        });
        topActs.appendChild(hideTopBtn);
        bubbleWrap.appendChild(topActs);
      }
      bubbleWrap.appendChild(b);
      bodyCol.appendChild(bubbleWrap);

      const foot = document.createElement('div');
      foot.className = 'ayn-soc-msg-foot';
      foot.innerHTML = `<span class="ayn-soc-private-badge is-foot">${ICON_EYE_OFF}<span>${esc(tv('aiLatestFoot'))}</span></span>` +
        (m.ts ? `<span class="ayn-soc-msg-time ayn-soc-num">${esc(fmtTime(m.ts))}</span>` : '');
      bodyCol.appendChild(foot);

      row.appendChild(bodyCol);
      stream.appendChild(row);
    }

    if (scrollToBottom === 'preserve') {
      scroll.scrollTop = Math.min(prevScrollTop, Math.max(0, scroll.scrollHeight - scroll.clientHeight));
    } else if (scrollToBottom) {
      scroll.scrollTop = scroll.scrollHeight;
    } else {
      scroll.scrollTop = Math.max(0, prevScrollTop + (scroll.scrollHeight - prevHeight));
    }
  }

  // ---------- 6. 公共空间渲染 ----------
  function renderFeed() {
    const ready = isSocialReady();
    const pubGate = document.getElementById('socPubGate');
    const pubContent = document.getElementById('socPubContent');
    if (pubGate && pubContent) {
      pubGate.classList.toggle('ayn-soc-hidden', ready);
      pubContent.classList.toggle('ayn-soc-hidden', !ready);
      if (!ready) { pubGate.innerHTML = renderGateHtml('public'); return; }
    }

    const list = document.getElementById('socFeedList');
    if (!list) return;
    if (state.postsLoading && !state.posts.length) {
      list.innerHTML = `<div class="ayn-soc-loading-row"><span class="ayn-soc-spin is-lg"></span><span>${esc(t('loadingList'))}</span></div>`;
      return;
    }
    if (!state.posts.length) {
      list.innerHTML = `<div style="padding:28px 0;text-align:center;font-size:13px;color:var(--soc-ink-3);">${esc(t('emptyFeed'))}</div>`;
      return;
    }
    list.innerHTML = '';
    state.posts.forEach((p) => {
      const el = document.createElement('article');
      el.className = 'ayn-soc-post';
      el.innerHTML = `
        ${renderAvatarHtml(p.author_avatar, p.author_name || p.author_handle, 'is-sm', p.author_actor)}
        <div style="flex:1;min-width:0;">
          <div style="display:flex;justify-content:space-between;align-items:baseline;">
            <div>
              <span style="font-size:14px;font-weight:600;">${esc(p.author_name || p.author_handle)}</span>
              <span style="font-size:12px;color:var(--soc-ink-3);margin-left:6px;">@${esc(p.author_handle)} · #${esc(topicLabel(p.topic))}</span>
            </div>
            <span class="ayn-soc-num" style="font-size:11.5px;color:var(--soc-ink-3);">${fmtTime(p.created_at)}</span>
          </div>
          <div class="ayn-soc-post-body"></div>
          <div class="ayn-soc-post-acts">
            <button type="button" class="ayn-soc-act" data-like="${esc(p.post_id)}" title="${esc(t('like'))}">${ICON_HEART}<span class="ayn-soc-num">${p.likes_count || 0}</span></button>
            <button type="button" class="ayn-soc-act" data-fwd="${esc(p.post_id)}" title="${esc(t('quote'))}">${ICON_OUTBOX}</button>
            <button type="button" class="ayn-soc-act" data-mem="${esc(p.post_id)}" title="${esc(t('saveMem'))}">${ICON_MEM}</button>
          </div>
        </div>
      `;
      el.querySelector('.ayn-soc-post-body').textContent = p.text;
      el.querySelector('[data-like]').addEventListener('click', async () => {
        if (!requireSocialReady()) return;
        try {
          const res = await globalScope.SocialAPI.togglePostLike(p.post_id);
          p.likes_count = res.likes_count;
          renderFeed();
        } catch (err) { toast(errText(err)); }
      });
      el.querySelector('[data-fwd]').addEventListener('click', () => { if (requireSocialReady()) openForwardModal(p); });
      el.querySelector('[data-mem]').addEventListener('click', () => {
        globalScope.dispatchEvent(new CustomEvent('ayn-social-save-memory', { detail: p }));
        toast(t('toastSavedMem'));
      });
      list.appendChild(el);
    });
  }

  function updateBadges() {
    const reqCount = isSocialReady() ? state.requests.incoming.length : 0;
    const msgUnread = isSocialReady()
      ? Object.keys(state.unreadByConv).reduce((sum, cid) => {
          if (isConvMuted(cid)) return sum;
          return sum + (Number(state.unreadByConv[cid]) || 0);
        }, 0)
      : 0;
    const dot = document.getElementById('socMsgNavDot');
    if (dot) dot.classList.toggle('hidden', reqCount === 0 && msgUnread === 0);
  }

  function renderAll() {
    applyI18nLabels();
    applySpaceVisibility();
    syncUnifiedProfileAvatar();
    updateBadges();
    renderSocialShell();
    renderFeed();
  }

  // ---------- 7. 数据同步与轻量轮询 ----------
  async function syncHealth() {
    try {
      const h = await globalScope.SocialAPI.health();
      if (h && h.stage) state.stage = h.stage;
      if (h && Number(h.max_contacts) > 0) state.maxContacts = Number(h.max_contacts);
      applySpaceVisibility();
    } catch (_) {}
  }

  function syncAuthedData(opts = {}) {
    if (!isSocialReady()) { renderAll(); return Promise.resolve(); }
    if (state.syncInFlight && state.syncPromise) return state.syncPromise;
    state.syncInFlight = true;
    const run = (async () => {

    const isFirst = !state.hasSyncedOnce;
    if (isFirst) {
      state.initialSyncing = true;
      renderSocialShell();
    }

    try {
      const authUser = getAuthUser();
      const uid = authUser && (authUser.actor_id || authUser.uid || authUser.id || authUser.sub);
      if (uid && !state.actorId) state.actorId = String(authUser.actor_id || `act_hum_${uid}`);

      if (state.actorId && globalScope.SocialIDB && !state.contacts.length) {
        state.contacts = await globalScope.SocialIDB.getContacts(state.actorId).catch(() => []);
      }

      if (!state.me && state.actorId) {
        const profRes = await globalScope.SocialAPI.getProfileByActor(state.actorId).catch(() => null);
        if (profRes && profRes.profile) {
          state.me = profRes.profile;
          if (profRes.profile.actor_id) state.actorId = profRes.profile.actor_id;
        } else if (authUser && authUser.username) {
          const initRes = await globalScope.SocialAPI.updateProfile({
            handle: authUser.username,
            display_name: authUser.username
          }).catch(() => null);
          if (initRes && initRes.profile) {
            state.me = initRes.profile;
            if (initRes.profile.actor_id) state.actorId = initRes.profile.actor_id;
          }
        }
      }

      if (state.actorId && state.me && globalScope.SocialAPI && typeof globalScope.SocialAPI.ensureE2EEKeys === 'function') {
        try {
          const myKeys = await globalScope.SocialAPI.ensureE2EEKeys(state.actorId);
          if (myKeys && myKeys.enc_pub_jwk && myKeys.sign_pub_jwk) {
            const needPaidSync = isPaidHandleObj(authUser) && (!isPaidHandleObj(state.me) || (!getPaidUnlockedAt(state.me) && Boolean(getPaidUnlockedAt(authUser))));
            const needPub = !state.me.enc_pub_jwk || state.me.enc_pub_jwk.x !== myKeys.enc_pub_jwk.x
              || !state.me.sign_pub_jwk || state.me.sign_pub_jwk.x !== myKeys.sign_pub_jwk.x
              || needPaidSync;
            if (needPub && state.me.handle) {
              const pubRes = await globalScope.SocialAPI.updateProfile({
                handle: state.me.handle,
                enc_pub_jwk: myKeys.enc_pub_jwk,
                sign_pub_jwk: myKeys.sign_pub_jwk
              }).catch(() => null);
              if (pubRes && pubRes.profile) state.me = pubRes.profile;
            }
          }
        } catch (_) {}
      }

      const [reqs, convsRes, contactsRes, notesRes, pulled] = await Promise.all([
        globalScope.SocialAPI.getFriendRequests().catch(() => ({ incoming: [], outgoing: [] })),
        globalScope.SocialAPI.getConversations().catch(() => ({ convs: [] })),
        globalScope.SocialAPI.getContacts().catch(() => null),
        globalScope.SocialAPI.getNotes().catch(() => ({ notes: {} })),
        globalScope.SocialAPI.pullInbox().catch(() => ({ messages: [] }))
      ]);

      state.requests = { incoming: reqs.incoming || [], outgoing: reqs.outgoing || [] };
      state.convs = convsRes.convs || [];
      state.notes = notesRes.notes || {};
      if (contactsRes && Number(contactsRes.max_contacts) > 0) state.maxContacts = Number(contactsRes.max_contacts);
      if (contactsRes && Array.isArray(contactsRes.contacts)) {
        state.contacts = contactsRes.contacts;
        if (state.actorId && globalScope.SocialIDB) {
          globalScope.SocialIDB.saveContacts(state.actorId, state.contacts).catch(() => {});
        }
      }

      let gotNewForActive = false;
      if (pulled.messages && pulled.messages.length && state.actorId && globalScope.SocialIDB) {
        const ackIds = [];
        const byConv = {};
        for (const envMsg of pulled.messages) {
          const decoded = await globalScope.SocialAPI.decryptEnvelope(envMsg, state.actorId);
          if (decoded && decoded.type === 'recall' && decoded.target_msg_id) {
            if (typeof globalScope.SocialIDB.markMessageRecalled === 'function') {
              await globalScope.SocialIDB.markMessageRecalled(state.actorId, envMsg.conv_id, decoded.target_msg_id, envMsg.from_actor);
            }
            if (envMsg.conv_id === state.activeConvId && state.activeSpace === 'messages' && state.viewMode === 'chat') {
              gotNewForActive = true;
            }
            ackIds.push(envMsg.msg_id || envMsg.key);
            continue;
          }
          if (!byConv[envMsg.conv_id]) byConv[envMsg.conv_id] = [];
          byConv[envMsg.conv_id].push({
            msg_id: envMsg.msg_id,
            from_actor: envMsg.from_actor,
            sender_name: decoded.sender_name || '',
            text: decoded._decrypt_failed ? t('decryptFailedMsg') : (decoded.text || ''),
            quote: decoded.quote || null,
            reply_to: decoded.reply_to || null,
            file: decoded.file || null,
            ts: envMsg.ts
          });
          if (envMsg.conv_id === state.activeConvId && state.activeSpace === 'messages' && state.viewMode === 'chat') {
            gotNewForActive = true;
          } else if (envMsg.from_actor !== state.actorId) {
            state.unreadByConv[envMsg.conv_id] = (state.unreadByConv[envMsg.conv_id] || 0) + 1;
          }
          ackIds.push(envMsg.msg_id || envMsg.key);
        }
        await Promise.all(
          Object.keys(byConv).map((cid) => globalScope.SocialIDB.appendMessages(state.actorId, cid, byConv[cid]))
        );
        if (ackIds.length) await globalScope.SocialAPI.ackInbox(ackIds).catch(() => {});
      }

      if (state.actorId && globalScope.SocialIDB) {
        state.convMetas = await globalScope.SocialIDB.getAllConvMetas(state.actorId).catch(() => ({}));
      }

      state.networkError = false;
      state.hasSyncedOnce = true;
      state.initialSyncing = false;
      syncUnifiedProfileAvatar();
      updateBadges();
      renderSocialShell();
      renderChatTopBanner();

      if (state.activeSpace === 'messages' && state.viewMode === 'chat' && state.activeConvId && (gotNewForActive || opts.forceReloadChat)) {
        await loadActiveConversationPage(true);
      }
    } catch (_) {
      state.networkError = true;
      state.initialSyncing = false;
      renderSocialShell();
      renderChatTopBanner();
    } finally {
      state.syncInFlight = false;
      state.syncPromise = null;
    }
    })();
    state.syncPromise = run;
    return run;
  }

  async function pollInboxOnly() {
    if (!isSocialReady() || state.syncInFlight || !state.actorId) return;
    state.syncInFlight = true;
    try {
      let pulled = null;
      try {
        pulled = await globalScope.SocialAPI.pullInbox();
        if (state.networkError) {
          state.networkError = false;
          renderChatTopBanner();
        }
      } catch (_) {
        if (!state.networkError) {
          state.networkError = true;
          renderChatTopBanner();
        }
        return;
      }
      if (!pulled || !Array.isArray(pulled.messages) || !pulled.messages.length) return;

      const ackIds = [];
      const byConv = {};
      let gotNewForActive = false;
      let hasUnknownConv = false;
      const knownConvs = new Set(state.convs.map((c) => c.conv_id));

      for (const envMsg of pulled.messages) {
        const decoded = await globalScope.SocialAPI.decryptEnvelope(envMsg, state.actorId);
        if (decoded && decoded.type === 'recall' && decoded.target_msg_id) {
          if (globalScope.SocialIDB && typeof globalScope.SocialIDB.markMessageRecalled === 'function') {
            await globalScope.SocialIDB.markMessageRecalled(state.actorId, envMsg.conv_id, decoded.target_msg_id, envMsg.from_actor);
          }
          if (envMsg.conv_id === state.activeConvId && state.activeSpace === 'messages' && state.viewMode === 'chat') {
            gotNewForActive = true;
          }
          ackIds.push(envMsg.msg_id || envMsg.key);
          continue;
        }
        if (!byConv[envMsg.conv_id]) byConv[envMsg.conv_id] = [];
        if (!knownConvs.has(envMsg.conv_id)) hasUnknownConv = true;
        byConv[envMsg.conv_id].push({
          msg_id: envMsg.msg_id,
          from_actor: envMsg.from_actor,
          sender_name: decoded.sender_name || '',
          text: decoded._decrypt_failed ? t('decryptFailedMsg') : (decoded.text || ''),
          quote: decoded.quote || null,
          reply_to: decoded.reply_to || null,
          file: decoded.file || null,
          ts: envMsg.ts
        });
        if (envMsg.conv_id === state.activeConvId && state.activeSpace === 'messages' && state.viewMode === 'chat') {
          gotNewForActive = true;
        } else if (envMsg.from_actor !== state.actorId) {
          state.unreadByConv[envMsg.conv_id] = (state.unreadByConv[envMsg.conv_id] || 0) + 1;
        }
        ackIds.push(envMsg.msg_id || envMsg.key);
      }

      if (globalScope.SocialIDB) {
        await Promise.all(
          Object.keys(byConv).map((cid) => globalScope.SocialIDB.appendMessages(state.actorId, cid, byConv[cid]))
        );
        state.convMetas = await globalScope.SocialIDB.getAllConvMetas(state.actorId).catch(() => state.convMetas);
      }
      if (ackIds.length) await globalScope.SocialAPI.ackInbox(ackIds).catch(() => {});

      if (hasUnknownConv) {
        const convsRes = await globalScope.SocialAPI.getConversations().catch(() => null);
        if (convsRes && Array.isArray(convsRes.convs)) state.convs = convsRes.convs;
      }

      updateBadges();
      if (state.viewMode === 'hub') renderDirectory();
      if (gotNewForActive) {
        const scrollEl = document.getElementById('socChatScroll');
        const nearBottom = isChatNearBottom(scrollEl);
        if (nearBottom) {
          state.pendingNewInChat = 0;
          await loadActiveConversationPage(true);
          updateNewMsgPill();
        } else {
          const addedCount = (byConv[state.activeConvId] || []).length;
          if (addedCount > 0) {
            const seen = new Set(state.activeMessages.map((x) => x.msg_id));
            const fresh = byConv[state.activeConvId].filter((x) => !seen.has(x.msg_id));
            if (fresh.length) {
              state.activeMessages = state.activeMessages.concat(fresh);
              state.pendingNewInChat = (state.pendingNewInChat || 0) + fresh.length;
              renderChat('preserve');
              updateNewMsgPill();
            }
          } else {
            await loadActiveConversationPage(true);
          }
        }
      }
    } finally {
      state.syncInFlight = false;
    }
  }

  function resetPollTimer() {
    if (state.pollTimer) clearInterval(state.pollTimer);
    const ms = state.activeSpace === 'messages'
      ? (Number(cfg().activePollIntervalMs) || 6000)
      : (Number(cfg().pollIntervalMs) || 20000);
    state.pollTimer = setInterval(() => {
      if (isSocialReady() && document.visibilityState === 'visible') pollInboxOnly();
    }, ms);
  }

  async function syncPosts() {
    if (!isSocialReady()) { renderFeed(); return; }
    state.postsLoading = true;
    renderFeed();
    try {
      const res = await globalScope.SocialAPI.getPosts(state.filterTopic);
      state.posts = res.posts || [];
    } catch (_) {
    } finally {
      state.postsLoading = false;
      renderFeed();
    }
  }

  // ---------- 8. 弹窗交互 ----------
  async function handleRespondRequest(reqObj, action) {
    if (!requireSocialReady()) return;
    if (action === 'accept' && state.contacts.length >= state.maxContacts) {
      toast(t('errContactLimit', { max: state.maxContacts }));
      return;
    }
    const reqId = typeof reqObj === 'string' ? reqObj : reqObj.req_id;
    await withGlobalBusy(action === 'accept' ? t('busyAccept') : t('busyIgnore'), async () => {
      try {
        await globalScope.SocialAPI.respondFriendRequest(reqId, action);
        toast(action === 'accept' ? t('toastAccepted') : t('toastIgnored'));
        await syncAuthedData({ forceReloadChat: false });
      } catch (err) { toast(errText(err)); }
    });
  }

  function openEditProfileModal() {
    if (!requireSocialReady()) return;
    const me = state.me || {};
    const authUser = getAuthUser() || {};
    const rawAv = String(me.avatar || '');
    state.editAvatarDraft = (rawAv.startsWith('data:image/') || rawAv.startsWith('https://')) ? rawAv : '';
    document.getElementById('socEditHandle').value = authUser.username || me.handle || '';
    document.getElementById('socEditName').value = me.display_name || authUser.username || '';
    document.getElementById('socEditBio').value = me.bio || '';
    document.getElementById('socEditStatus').value = me.status_text || '';
    refreshAvatarEditor();
    document.getElementById('socEditProfileMask').classList.add('is-open');
  }

  function refreshAvatarEditor() {
    const authUser = getAuthUser() || {};
    const uidSeed = authUser.uid || authUser.id || authUser.sub || state.actorId || '';
    document.getElementById('socAvatarPreview').innerHTML = renderAvatarHtml(
      state.editAvatarDraft,
      document.getElementById('socEditName').value || authUser.username || 'A',
      'is-lg',
      uidSeed
    );
  }

  function openContactNoteModal(ct) {
    if (!requireSocialReady() || !ct) return;
    const p = ct.profile || {};
    const note = state.notes[ct.actor_id] || ct.note || {};
    state.editingContactTargetId = ct.actor_id;
    const title = document.getElementById('socDrawerTitle');
    const body = document.getElementById('socDrawerBody');
    document.getElementById('socClearConvBtn')?.classList.add('ayn-soc-hidden');
    title.textContent = `${t('note')} · @${p.handle || ''}`;
    body.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        ${renderAvatarHtml(p.avatar, p.display_name || p.handle, '', ct.actor_id)}
        <div>
          <div style="font-size:14px;font-weight:600;">${esc(p.display_name || p.handle)}</div>
          <div style="font-size:12px;color:var(--soc-ink-2);">${esc(p.bio || '')}</div>
        </div>
      </div>
      <div class="ayn-soc-field"><label>${esc(t('remarkLabel'))}</label><input id="socNoteRemark" class="ayn-soc-input" value="${esc(note.remark_name || '')}" /></div>
      <div class="ayn-soc-field"><label>${esc(t('tagLabel'))}</label><input id="socNoteTag" class="ayn-soc-input" value="${esc(note.tag || '')}" placeholder="${esc(t('tagPh'))}" /></div>
      <div class="ayn-soc-field"><label>${esc(t('memoField'))}</label><textarea id="socNoteMemo" class="ayn-soc-textarea" rows="3">${esc(note.memo || '')}</textarea></div>
    `;
    document.getElementById('socDrawerMask').classList.add('is-open');
  }

  function openDrawerModal() {
    if (!requireSocialReady()) return;
    const c = state.convs.find((x) => x.conv_id === state.activeConvId);
    if (!c) return;
    state.editingContactTargetId = '';
    document.getElementById('socClearConvBtn')?.classList.remove('ayn-soc-hidden');
    const title = document.getElementById('socDrawerTitle');
    const body = document.getElementById('socDrawerBody');
    if (c.kind === 'group') {
      title.textContent = t('groupSettings');
      body.innerHTML = `
        <div class="ayn-soc-field"><label>${esc(t('groupName'))}</label><input id="socGrpTitle" class="ayn-soc-input" value="${esc(c.title)}" /></div>
        <div class="ayn-soc-field"><label>${esc(t('groupAnn'))}</label><textarea id="socGrpAnn" class="ayn-soc-textarea" rows="3">${esc(c.announcement || '')}</textarea></div>
      `;
    } else {
      const peer = c.peer || {};
      const note = state.notes[peer.actor_id] || {};
      title.textContent = `${t('note')} · @${peer.handle || ''}`;
      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;">
          ${renderAvatarHtml(peer.avatar, peer.display_name || peer.handle, '', peer.actor_id)}
          <div>
            <div style="font-size:14px;font-weight:600;">${esc(peer.display_name || peer.handle)}</div>
            <div style="font-size:12px;color:var(--soc-ink-2);">${esc(peer.bio || '')}</div>
          </div>
        </div>
        <div class="ayn-soc-field"><label>${esc(t('remarkLabel'))}</label><input id="socNoteRemark" class="ayn-soc-input" value="${esc(note.remark_name || '')}" /></div>
        <div class="ayn-soc-field"><label>${esc(t('tagLabel'))}</label><input id="socNoteTag" class="ayn-soc-input" value="${esc(note.tag || '')}" placeholder="${esc(t('tagPh'))}" /></div>
        <div class="ayn-soc-field"><label>${esc(t('memoField'))}</label><textarea id="socNoteMemo" class="ayn-soc-textarea" rows="3">${esc(note.memo || '')}</textarea></div>
      `;
    }
    document.getElementById('socDrawerMask').classList.add('is-open');
  }

  let currentNewTab = 'friend';
  function renderNewConvTab() {
    document.querySelectorAll('[data-soc-newtab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.socNewtab === currentNewTab);
    });
    const body = document.getElementById('socNewFormBody');
    if (currentNewTab === 'friend') {
      body.innerHTML = `
        <div class="ayn-soc-field"><label>${esc(t('peerHandleLabel'))}</label><input id="socAddHandle" class="ayn-soc-input" placeholder="${esc(t('peerHandlePh'))}" /></div>
        <div class="ayn-soc-field"><label>${esc(t('verifyNoteLabel'))}</label><input id="socAddNote" class="ayn-soc-input" placeholder="${esc(t('verifyNotePh'))}" /></div>
      `;
    } else {
      const activeContacts = state.contacts.filter((ct) => ct.status !== 'blocked');
      const pickerHtml = activeContacts.length
        ? activeContacts.map((ct) => {
            const p = ct.profile || {};
            const n = state.notes[ct.actor_id] || ct.note || {};
            const label = n.remark_name || p.display_name || p.handle || ct.actor_id;
            return `<label class="ayn-soc-member-opt"><input type="checkbox" name="socGrpMember" value="${esc(ct.actor_id)}" /><span>${esc(label)}</span><span style="font-size:11.5px;color:var(--soc-ink-3);">@${esc(p.handle || '')}</span></label>`;
          }).join('')
        : `<div style="font-size:12px;color:var(--soc-ink-3);">${esc(t('noPickMembers'))}</div>`;
      body.innerHTML = `
        <div class="ayn-soc-field"><label>${esc(t('groupName'))}</label><input id="socCreateGrpTitle" class="ayn-soc-input" placeholder="${esc(t('groupNamePh'))}" /></div>
        <div class="ayn-soc-field"><label>${esc(t('groupAnn'))}</label><input id="socCreateGrpAnn" class="ayn-soc-input" /></div>
        <div class="ayn-soc-field"><label>${esc(t('pickMembers'))}</label><div class="ayn-soc-member-picker">${pickerHtml}</div></div>
      `;
    }
  }

  function openForwardModal(post) {
    if (!requireSocialReady()) return;
    const list = document.getElementById('socForwardList');
    const modal = document.getElementById('socForwardModal');
    list.innerHTML = '';
    if (!state.convs.length) {
      list.innerHTML = `<div style="font-size:12.5px;color:var(--soc-ink-3);padding:8px 0;">${esc(t('noForwardConv'))}</div>`;
    }
    state.convs.forEach((c) => {
      const title = c.kind === 'group' ? c.title : displayNameFor(c.peer?.actor_id, c.peer);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ayn-soc-btn';
      btn.style.justifyContent = 'space-between';
      btn.innerHTML = `<span>${esc(title)}</span><span style="font-size:11.5px;color:var(--soc-ink-3);">${esc(c.kind === 'group' ? t('groups') : t('contacts'))}</span>`;
      btn.addEventListener('click', async () => {
        await withContainerBusy(modal, t('busyForward'), async () => {
          try {
            const payload = {
              sender_name: state.me?.display_name || state.me?.handle || '',
              text: t('sharedPost'),
              quote: { author: post.author_name || post.author_handle, handle: post.author_handle, text: post.text }
            };
            const peerEncPubJwk = await resolvePeerEncPubKey(c.conv_id);
        const res = await globalScope.SocialAPI.sendMessage(c.conv_id, payload, 'post_quote', { peerEncPubJwk, myActorId: state.actorId });
            await globalScope.SocialIDB.appendMessage(state.actorId, c.conv_id, {
              msg_id: res.msg_id,
              from_actor: state.actorId,
              ...payload,
              ts: res.ts
            });
            document.getElementById('socForwardMask').classList.remove('is-open');
            if (globalScope.UI && typeof globalScope.UI.switchOsSpace === 'function') globalScope.UI.switchOsSpace('messages');
            else openSpace('messages');
            await enterChat(c.conv_id);
            toast(t('toastForwarded', { name: title }));
          } catch (err) { toast(errText(err)); }
        });
      });
      list.appendChild(btn);
    });
    document.getElementById('socForwardMask').classList.add('is-open');
  }

  function bindDomEvents() {
    // 付费专属标志高对比度悬浮/点击提示
    let paidTipAnchor = null;
    let paidTipPinned = false;
    function hidePaidTip(force = false) {
      if (paidTipPinned && !force) return;
      paidTipPinned = false;
      paidTipAnchor = null;
      const tipEl = document.getElementById('aynSocPaidTip');
      if (tipEl) {
        tipEl.classList.remove('is-open', 'is-bottom');
        tipEl.setAttribute('aria-hidden', 'true');
      }
    }
    function showPaidTip(anchorEl, pin = false) {
      const tipEl = document.getElementById('aynSocPaidTip');
      if (!tipEl || !anchorEl) return;
      const titleStr = anchorEl.getAttribute('data-paid-title') || '';
      const subStr = anchorEl.getAttribute('data-paid-sub') || '';
      if (!titleStr) return;
      paidTipAnchor = anchorEl;
      if (pin) paidTipPinned = true;
      tipEl.innerHTML = `
        <span class="ayn-soc-paid-tip-ico">${ICON_PAID_BOT}</span>
        <span class="ayn-soc-paid-tip-body">
          <span class="ayn-soc-paid-tip-title">${esc(titleStr)}</span>
          ${subStr ? `<span class="ayn-soc-paid-tip-date ayn-soc-num">${esc(subStr)}</span>` : ''}
        </span>
      `;
      tipEl.classList.remove('is-bottom');
      tipEl.style.left = '-9999px';
      tipEl.style.top = '-9999px';
      tipEl.classList.add('is-open');
      tipEl.setAttribute('aria-hidden', 'false');

      const rect = anchorEl.getBoundingClientRect();
      const tipRect = tipEl.getBoundingClientRect();
      const margin = 10;
      let placeBottom = rect.top - tipRect.height - 10 < margin;
      let top = placeBottom ? (rect.bottom + 9) : (rect.top - tipRect.height - 9);
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      const maxLeft = window.innerWidth - tipRect.width - margin;
      if (left < margin) left = margin;
      if (left > maxLeft) left = Math.max(margin, maxLeft);
      const arrowX = Math.max(14, Math.min(tipRect.width - 14, (rect.left + rect.width / 2) - left));
      tipEl.style.setProperty('--tip-arrow-x', `${Math.round(arrowX)}px`);
      tipEl.style.left = `${Math.round(left)}px`;
      tipEl.style.top = `${Math.round(top)}px`;
      tipEl.classList.toggle('is-bottom', placeBottom);
    }

    const rootEl = document.getElementById('aynSocRoot');
    if (rootEl) {
      rootEl.addEventListener('mouseover', (e) => {
        const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
        if (badge && badge !== paidTipAnchor) showPaidTip(badge, false);
      });
      rootEl.addEventListener('mouseout', (e) => {
        const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
        if (badge && (!e.relatedTarget || !badge.contains(e.relatedTarget))) hidePaidTip(false);
      });
      rootEl.addEventListener('focusin', (e) => {
        const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
        if (badge) showPaidTip(badge, false);
      });
      rootEl.addEventListener('focusout', (e) => {
        const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
        if (badge) hidePaidTip(true);
      });
      rootEl.addEventListener('click', (e) => {
        const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
        if (badge) {
          e.stopPropagation();
          if (paidTipPinned && paidTipAnchor === badge) hidePaidTip(true);
          else showPaidTip(badge, true);
          return;
        }
        if (paidTipPinned) hidePaidTip(true);
      });
      rootEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { hidePaidTip(true); return; }
        if (e.key === 'Enter' || e.key === ' ') {
          const badge = e.target.closest('.ayn-soc-paid-handle[data-paid-title]');
          if (badge) {
            e.preventDefault();
            e.stopPropagation();
            if (paidTipPinned && paidTipAnchor === badge) hidePaidTip(true);
            else showPaidTip(badge, true);
          }
        }
      });
      rootEl.addEventListener('scroll', () => { if (paidTipAnchor) hidePaidTip(true); }, true);
    }
    window.addEventListener('resize', () => { if (paidTipAnchor) hidePaidTip(true); });
    window.addEventListener('offline', () => { renderChatTopBanner(); });
    window.addEventListener('online', () => {
      state.networkError = false;
      renderChatTopBanner();
      if (isSocialReady()) pollInboxOnly();
    });


    document.addEventListener('click', (e) => {
      if (e.target.closest('[data-soc-open-auth]')) { openAuthModal(); return; }
    });

    // Esc 键：若有弹窗先关弹窗，否则在聊天页自动返回通讯录
    document.getElementById('socConfirmCancelBtn')?.addEventListener('click', () => closeConfirmDialog(false));
    document.getElementById('socConfirmOkBtn')?.addEventListener('click', () => closeConfirmDialog(true));

    // 点击遮罩空白处关闭弹窗（正在异步加载中则禁止误触关闭）
    document.querySelectorAll('.ayn-soc-mask').forEach((mask) => {
      mask.addEventListener('click', (e) => {
        if (e.target !== mask) return;
        if (mask.querySelector('.ayn-soc-busy-overlay')) return;
        if (mask.id === 'socConfirmMask') closeConfirmDialog(false);
        else mask.classList.remove('is-open');
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (globalBusyCount > 0) return;
      const rowMenu = document.getElementById('socContactMenuPopover');
      if (rowMenu && rowMenu.classList.contains('is-open')) { closeContactRowMenu(); return; }
      const confirmMask = document.getElementById('socConfirmMask');
      if (confirmMask && confirmMask.classList.contains('is-open')) {
        closeConfirmDialog(false);
        return;
      }
      const openMask = document.querySelector('.ayn-soc-mask.is-open');
      if (openMask) {
        if (!openMask.querySelector('.ayn-soc-busy-overlay')) openMask.classList.remove('is-open');
        return;
      }
      if (state.activeSpace === 'messages' && state.viewMode === 'chat') {
        const searchBar = document.getElementById('socChatSearchBar');
        if (searchBar && !searchBar.classList.contains('ayn-soc-hidden')) {
          if (typeof closeChatSearch === 'function') closeChatSearch();
          return;
        }
        const selectedRow = document.querySelector('#socChatStream .ayn-soc-msg.is-selected');
        if (selectedRow) {
          selectedRow.classList.remove('is-selected');
          return;
        }
        if (state.aiAskTarget) {
          exitAiAskMode();
          return;
        }
        if (state.replyTarget) {
          clearReplyTarget();
          return;
        }
        backToHub();
      }
    });

    document.getElementById('socBackHubBtn').addEventListener('click', backToHub);
    document.getElementById('socChatScroll')?.addEventListener('click', (e) => {
      if (!e.target.closest('.ayn-soc-msg')) {
        document.querySelectorAll('#socChatStream .ayn-soc-msg.is-selected').forEach((el) => el.classList.remove('is-selected'));
      }
    });
    document.getElementById('socSearchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderDirectory();
    });
    document.querySelectorAll('[data-soc-close]').forEach((btn) => {
      btn.addEventListener('click', () => document.getElementById(btn.dataset.socClose)?.classList.remove('is-open'));
    });



    document.getElementById('socE2eeBtn')?.addEventListener('click', () => {
      toast(t('e2eeToast'));
    });

    document.addEventListener('click', (e) => {
      const pop = document.getElementById('socContactMenuPopover');
      if (pop && pop.classList.contains('is-open') && !pop.contains(e.target) && !e.target.closest('[data-row-more]')) {
        closeContactRowMenu();
      }
    });
    document.querySelector('.ayn-soc-hub-scroll')?.addEventListener('scroll', closeContactRowMenu, { passive: true });

    document.getElementById('socAiAskForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById('socAiAskInput');
      const prompt = (inp && inp.value.trim()) || '';
      if (!prompt) return;
      if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || typeof LLM.call !== 'function') {
        toast(t('aiNoModel'));
        return;
      }
      const modal = document.getElementById('socAiAskModal');
      await withContainerBusy(modal, t('aiThinking'), async () => {
        try {
          const active = Store.getActiveProviderConfig();
          const reply = await LLM.call({
            providerId: active.providerId,
            config: active.config,
            tier: 'fast',
            system: 'You are Ayuni, a concise and helpful assistant embedded inside a private chat. Answer directly in the user’s language based on the quoted chat message.',
            messages: [{ role: 'user', content: `Quoted chat message:\n---\n${aiContextText}\n---\n\nUser request: ${prompt}` }],
            json: false,
            timeoutMs: 30000
          });
          aiLastReply = String(reply || '').trim();
          document.getElementById('socAiReplyBox').textContent = aiLastReply || t('aiFailed');
          document.getElementById('socAiReplyWrap')?.classList.remove('ayn-soc-hidden');
        } catch (err) {
          toast(err && err.message ? err.message : t('aiFailed'));
        }
      });
    });

    document.getElementById('socAiHistoryClearBtn')?.addEventListener('click', () => {
      clearAllAiHistoryForActiveConv();
    });

    document.getElementById('socAiCopyBtn')?.addEventListener('click', async () => {
      if (!aiLastReply) return;
      try {
        await navigator.clipboard.writeText(aiLastReply);
        toast(t('toastCopied'));
      } catch (_) {}
    });

    document.getElementById('socAiInsertBtn')?.addEventListener('click', () => {
      if (!aiLastReply) return;
      const chatInp = document.getElementById('socChatInput');
      if (chatInp) {
        chatInp.value = aiLastReply;
        autoResizeSocChatInput();
        chatInp.focus();
      }
      document.getElementById('socAiAskMask')?.classList.remove('is-open');
    });

    document.getElementById('socAttachBtn')?.addEventListener('click', () => {
      if (!requireSocialReady()) return;
      document.getElementById('socFileInput')?.click();
    });
    document.getElementById('socFileInput')?.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) await prepareAttachmentFile(f);
      e.target.value = '';
    });
    document.getElementById('socChatInput')?.addEventListener('input', (e) => {
      autoResizeSocChatInput();
      if (!state.activeConvId) return;
      const val = e.target.value;
      const cid = state.activeConvId;
      clearTimeout(socDraftTimer);
      socDraftTimer = setTimeout(() => setConvDraft(cid, val), 180);
    });
    document.getElementById('socChatInput')?.addEventListener('paste', async (e) => {
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.kind === 'file') {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            await prepareAttachmentFile(f);
            break;
          }
        }
      }
    });
    const chatViewEl = document.getElementById('socChatView');
    if (chatViewEl) {
      chatViewEl.addEventListener('dragover', (e) => {
        if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
          e.preventDefault();
          chatViewEl.classList.add('is-drag-over');
        }
      });
      chatViewEl.addEventListener('dragleave', () => chatViewEl.classList.remove('is-drag-over'));
      chatViewEl.addEventListener('drop', async (e) => {
        chatViewEl.classList.remove('is-drag-over');
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) {
          e.preventDefault();
          await prepareAttachmentFile(f);
        }
      });
    }
    document.getElementById('socDocPreviewCopyBtn')?.addEventListener('click', async () => {
      if (!previewingDoc) return;
      try {
        await navigator.clipboard.writeText(String(previewingDoc.content || ''));
        toast(t('toastCopied'));
      } catch (_) {}
    });
    document.getElementById('socDocPreviewDlBtn')?.addEventListener('click', () => triggerDownloadFile(previewingDoc));
    document.getElementById('socLightboxDlBtn')?.addEventListener('click', () => triggerDownloadFile(previewingImg));

    async function dispatchOptimisticMessage(convId, tempMsg, payload, previewTxt, isFileCard) {
      try {
        const peerEncPubJwk = await resolvePeerEncPubKey(convId);
        const res = await globalScope.SocialAPI.sendMessage(convId, payload, isFileCard ? 'file_card' : 'text', { peerEncPubJwk, myActorId: state.actorId });
        const confirmed = { msg_id: res.msg_id, from_actor: state.actorId, ...payload, ts: res.ts };
        await globalScope.SocialIDB.appendMessage(state.actorId, convId, confirmed);
        state.convMetas[convId] = { last_text: previewTxt, last_ts: res.ts };
        if (state.activeConvId === convId) {
          const idx = state.activeMessages.indexOf(tempMsg);
          if (idx >= 0) state.activeMessages[idx] = confirmed;
          else state.activeMessages.push(confirmed);
          const nearBtm = isChatNearBottom(document.getElementById('socChatScroll'));
          renderChat(nearBtm ? true : 'preserve');
        }
        if (res.delivered_to === 0) toast(t('toastNoPeer'));
      } catch (err) {
        tempMsg._pending = false;
        tempMsg._failed = true;
        toast(errText(err));
        if (state.activeConvId === convId) renderChat('preserve');
      }
    }

    function retryOptimisticMessage(failedMsg) {
      if (!failedMsg || !failedMsg._failed || !state.activeConvId || !requireSocialReady()) return;
      failedMsg._failed = false;
      failedMsg._pending = true;
      renderChat('preserve');
      const payload = {
        sender_name: failedMsg.sender_name || state.me?.display_name || state.me?.handle || '',
        text: failedMsg.text || '',
        reply_to: failedMsg.reply_to || null,
        file: failedMsg.file || null
      };
      const previewTxt = failedMsg.file
        ? (failedMsg.file.kind === 'image' ? (failedMsg.text ? `[Image] ${failedMsg.text}` : `[Image] ${failedMsg.file.name}`) : `[File] ${failedMsg.file.name}`)
        : (failedMsg.text || '');
      dispatchOptimisticMessage(state.activeConvId, failedMsg, payload, previewTxt, !!failedMsg.file);
    }
    globalScope.__aynSocRetryMsg = retryOptimisticMessage;

    async function runInlineAiReplyJob(job) {
      if (!job || !job.convId || !job.actorId || !job.replyMsgId || !job.prompt) return;
      if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || (typeof LLM.callStream !== 'function' && typeof LLM.call !== 'function')) {
        removePendingAiJob(job.replyMsgId);
        return;
      }

      const convId = job.convId;
      const actorId = job.actorId;
      const target = job.target || {};
      const replyMeta = {
        _ai_inline_reply: true,
        ask_msg_id: job.askMsgId || '',
        question: job.prompt || '',
        quote_msg_id: target.msg_id || '',
        quote_sender: target.sender || '',
        quote_text: target.snippet || ''
      };
      const replyMsg = {
        msg_id: job.replyMsgId,
        from_actor: '__ayuni_local_ai__',
        local_only: true,
        ai_kind: 'reply',
        quote: replyMeta,
        text: '',
        ts: Number(job.replyTs) || Date.now(),
        _aiState: 'thinking'
      };

      registerActiveAiJob(convId, replyMsg);
      savePendingAiJob(job);

      if (state.activeConvId === convId) {
        state.activeMessages = mergeActiveAiJobs(convId, state.activeMessages);
        renderChat(true);
      }

      const active = Store.getActiveProviderConfig();
      const sysPrompt = 'You are Ayuni, a concise and helpful private assistant embedded inside the user\'s social chat. Answer directly in the user\'s language based on the quoted chat message. Keep formatting clean with Markdown when helpful.';
      const userPrompt = `Quoted chat message${target.sender ? ' (from ' + target.sender + ')' : ''}:\n---\n${target.fullContext || target.snippet || ''}\n---\n\nUser request: ${job.prompt}`;
      const llmOpts = {
        providerId: active.providerId,
        config: active.config,
        tier: 'fast',
        system: sysPrompt,
        messages: [{ role: 'user', content: userPrompt }],
        json: false,
        maxTokens: 1200,
        timeoutMs: 35000
      };

      let finalReply = '';
      let streamRaf = 0;
      const flushStreamingDom = () => {
        streamRaf = 0;
        if (state.activeConvId !== convId || state.activeSpace !== 'messages' || state.viewMode !== 'chat') return;
        const sc = document.getElementById('socChatScroll');
        const nearBtm = isChatNearBottom(sc);
        const rowEl = document.querySelector(`#socChatStream [data-msg-id="${CSS.escape(replyMsg.msg_id)}"]`);
        const host = rowEl && rowEl.querySelector('.ayn-soc-ai-reply-content');
        if (host) {
          host.innerHTML = renderAiMarkdownSafe(replyMsg.text || '') + '<span class="ayn-soc-ai-cursor"></span>';
          if (nearBtm && sc) sc.scrollTop = sc.scrollHeight;
        } else {
          state.activeMessages = mergeActiveAiJobs(convId, state.activeMessages);
          renderChat(nearBtm ? true : 'preserve');
        }
      };

      try {
        if (typeof LLM.callStream === 'function') {
          const streamed = await LLM.callStream(llmOpts, (_delta, full) => {
            replyMsg._aiState = 'streaming';
            replyMsg.text = String(full || '');
            if (!streamRaf) streamRaf = requestAnimationFrame(flushStreamingDom);
          });
          if (streamRaf) { cancelAnimationFrame(streamRaf); streamRaf = 0; }
          finalReply = String(streamed || replyMsg.text || '').trim();
        } else {
          const res = await LLM.call(llmOpts);
          finalReply = String(res || '').trim();
        }
        replyMsg.text = finalReply || t('aiFailed');
        replyMsg._aiState = finalReply ? 'done' : 'error';
      } catch (err) {
        if (streamRaf) { cancelAnimationFrame(streamRaf); streamRaf = 0; }
        const msg = (err && err.message) ? err.message : t('aiFailed');
        replyMsg.text = msg;
        replyMsg._aiState = 'error';
        if (state.activeSpace === 'messages' && state.activeConvId === convId) toast(msg);
      }

      const persistedReply = {
        msg_id: replyMsg.msg_id,
        from_actor: '__ayuni_local_ai__',
        local_only: true,
        ai_kind: 'reply',
        quote: replyMeta,
        text: replyMsg.text,
        ts: replyMsg.ts
      };
      if (globalScope.SocialIDB && typeof globalScope.SocialIDB.appendMessage === 'function') {
        await globalScope.SocialIDB.appendMessage(actorId, convId, persistedReply).catch(() => {});
      }
      removePendingAiJob(replyMsg.msg_id);
      unregisterActiveAiJob(convId, replyMsg.msg_id);

      if (state.activeConvId === convId) {
        const idx = state.activeMessages.findIndex((x) => x.msg_id === replyMsg.msg_id);
        if (idx >= 0) state.activeMessages[idx] = replyMsg;
        else {
          state.activeMessages.push(replyMsg);
          state.activeMessages.sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
        }
        const sc = document.getElementById('socChatScroll');
        const nearBtm = isChatNearBottom(sc);
        renderChat(nearBtm ? true : 'preserve');
      }
    }

    function resumePendingAiJobsForConv(convId) {
      if (!convId || !state.actorId) return;
      const now = Date.now();
      const stored = readPendingAiJobsStorage();
      const fresh = stored.filter((j) => j && (now - (Number(j.createdAt) || 0) < 600000));
      if (fresh.length !== stored.length) writePendingAiJobsStorage(fresh);

      fresh.forEach((job) => {
        if (job.convId !== convId || job.actorId !== state.actorId) return;
        const alreadyInFlight = (state.activeAiJobs[convId] || []).some((x) => x.msg_id === job.replyMsgId);
        if (alreadyInFlight) return;
        const alreadyPersisted = state.activeMessages.some((x) => x.msg_id === job.replyMsgId);
        if (alreadyPersisted) {
          removePendingAiJob(job.replyMsgId);
          return;
        }
        runInlineAiReplyJob(job);
      });
    }
    globalScope.__aynSocResumePendingAi = resumePendingAiJobsForConv;

    async function submitInlineAiAsk(promptText) {
      const prompt = String(promptText || '').trim();
      const target = state.aiAskTarget;
      const convId = state.activeConvId;
      const actorId = state.actorId;
      if (!prompt || !target || !convId || !actorId) return;
      if (typeof Store === 'undefined' || !Store.hasActiveApiKey || !Store.hasActiveApiKey() || typeof LLM === 'undefined' || (typeof LLM.callStream !== 'function' && typeof LLM.call !== 'function')) {
        toast(t('aiNoModel'));
        return;
      }

      const input = document.getElementById('socChatInput');
      if (input) {
        input.value = '';
        autoResizeSocChatInput();
      }
      exitAiAskMode();
      setAiResponseHidden(convId, false);

      const now = Date.now();
      const aiQuoteObj = {
        _ai_inline: true,
        msg_id: target.msg_id || '',
        sender: target.sender || '',
        text: target.snippet || ''
      };
      const askMsg = {
        msg_id: 'ai_q_' + now + '_' + Math.random().toString(36).slice(2, 6),
        from_actor: actorId,
        local_only: true,
        ai_kind: 'ask',
        ai_quote: aiQuoteObj,
        quote: aiQuoteObj,
        text: prompt,
        ts: now
      };
      const replyMsgId = 'ai_r_' + (now + 1) + '_' + Math.random().toString(36).slice(2, 6);

      // Strictly local-only: saved ONLY to SocialIDB for this social conversation.
      // NEVER sent via SocialAPI, NEVER written to main stage AppState.turns or MemoryVault.
      state.activeMessages.push(askMsg);
      if (globalScope.SocialIDB && typeof globalScope.SocialIDB.appendMessage === 'function') {
        await globalScope.SocialIDB.appendMessage(actorId, convId, askMsg).catch(() => {});
      }

      runInlineAiReplyJob({
        convId,
        actorId,
        askMsgId: askMsg.msg_id,
        replyMsgId,
        replyTs: now + 1,
        prompt,
        target: {
          msg_id: target.msg_id || '',
          sender: target.sender || '',
          snippet: target.snippet || '',
          fullContext: target.fullContext || target.snippet || ''
        },
        createdAt: now
      });
    }
    globalScope.__aynSocSubmitInlineAi = submitInlineAiAsk;

    function submitSocialChatMessage() {
      if (!requireSocialReady()) return;
      const input = document.getElementById('socChatInput');
      if (!input) return;
      const text = input.value.trim();
      if (state.aiAskTarget) {
        if (text) submitInlineAiAsk(text);
        return;
      }
      const fileObj = state.pendingFile;
      const convId = state.activeConvId;
      if ((!text && !fileObj) || !convId) return;

      const payload = {
        sender_name: state.me?.display_name || state.me?.handle || '',
        text,
        reply_to: state.replyTarget ? { ...state.replyTarget } : null,
        file: fileObj || null
      };
      const previewTxt = fileObj
        ? (fileObj.kind === 'image' ? (text ? `[Image] ${text}` : `[Image] ${fileObj.name}`) : `[File] ${fileObj.name}`)
        : text;

      const tempMsg = {
        msg_id: 'tmp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
        from_actor: state.actorId,
        ...payload,
        ts: Date.now(),
        _pending: true,
        _failed: false
      };

      // Optimistic UI: append immediately & keep composer unlocked for consecutive messages
      state.activeMessages.push(tempMsg);
      state.pendingNewInChat = 0;
      input.value = '';
      autoResizeSocChatInput();
      setConvDraft(convId, '');
      clearReplyTarget();
      clearPendingFile();
      renderChat(true);
      updateNewMsgPill();
      input.focus();

      dispatchOptimisticMessage(convId, tempMsg, payload, previewTxt, !!fileObj);
    }

    document.getElementById('socChatInput')?.addEventListener('keydown', (e) => {
      const imeActive = (globalScope.AynImeGuard && typeof globalScope.AynImeGuard.isActiveComposing === 'function')
        ? globalScope.AynImeGuard.isActiveComposing(e)
        : (e.isComposing || e.keyCode === 229 || e.which === 229 || e.key === 'Process');
      if (imeActive) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (globalScope.AynImeGuard && typeof globalScope.AynImeGuard.isRecentComposition === 'function' && globalScope.AynImeGuard.isRecentComposition(e.target)) {
          return;
        }
        submitSocialChatMessage();
      }
    });

    document.getElementById('socChatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      submitSocialChatMessage();
    });

    document.getElementById('socNewMsgPill')?.addEventListener('click', () => {
      const sc = document.getElementById('socChatScroll');
      if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' });
      state.pendingNewInChat = 0;
      updateNewMsgPill();
    });

    document.getElementById('socChatScroll')?.addEventListener('scroll', () => {
      if (state.pendingNewInChat > 0 && isChatNearBottom(document.getElementById('socChatScroll'))) {
        state.pendingNewInChat = 0;
        updateNewMsgPill();
      }
    });

    document.getElementById('socChatSearchBtn')?.addEventListener('click', async () => {
      const bar = document.getElementById('socChatSearchBar');
      if (!bar) return;
      if (state.chatSearchOpen) {
        closeChatSearch();
        return;
      }
      state.chatSearchOpen = true;
      bar.classList.remove('ayn-soc-hidden');
      const inp = document.getElementById('socChatSearchInput');
      if (inp) {
        inp.placeholder = tv('searchChatPh');
        inp.focus();
      }
      // Load older local pages up to 300 messages if available so search covers recent local history
      if (state.hasMoreMessages && state.actorId && state.activeConvId && globalScope.SocialIDB) {
        try {
          const wide = await globalScope.SocialIDB.getMessagesPage(state.actorId, state.activeConvId, 300, null);
          if (wide && Array.isArray(wide.items) && wide.items.length > state.activeMessages.length) {
            state.activeMessages = wide.items;
            state.hasMoreMessages = wide.hasMore;
            state.oldestTs = state.activeMessages.length ? state.activeMessages[0].ts : null;
            renderChat('preserve');
          }
        } catch (_) {}
      }
    });
    document.getElementById('socChatSearchInput')?.addEventListener('input', (e) => runChatSearch(e.target.value));
    document.getElementById('socChatSearchInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); stepChatSearch(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Escape') { e.preventDefault(); closeChatSearch(); }
    });
    document.getElementById('socChatSearchPrev')?.addEventListener('click', () => stepChatSearch(-1));
    document.getElementById('socChatSearchNext')?.addEventListener('click', () => stepChatSearch(1));
    document.getElementById('socChatSearchClose')?.addEventListener('click', closeChatSearch);

    document.getElementById('socResetAvatarBtn')?.addEventListener('click', () => {
      state.editAvatarDraft = '';
      refreshAvatarEditor();
    });

    document.getElementById('socAvatarFile').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          canvas.width = 256;
          canvas.height = 256;
          const ctx = canvas.getContext('2d');
          const size = Math.min(img.width, img.height);
          ctx.drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 256, 256);
          state.editAvatarDraft = canvas.toDataURL('image/jpeg', 0.82);
          refreshAvatarEditor();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('socSaveProfileBtn').addEventListener('click', async () => {
      if (!requireSocialReady()) return;
      const modal = document.getElementById('socEditProfileModal');
      await withContainerBusy(modal, t('busySaveProfile'), async () => {
        try {
          const authUser = getAuthUser();
          const res = await globalScope.SocialAPI.updateProfile({
            handle: authUser.username,
            display_name: document.getElementById('socEditName').value.trim(),
            bio: document.getElementById('socEditBio').value.trim(),
            status_text: document.getElementById('socEditStatus').value.trim(),
            avatar: state.editAvatarDraft
          });
          state.me = res.profile;
          document.getElementById('socEditProfileMask').classList.remove('is-open');
          renderAll();
          toast(t('toastProfileSaved'));
        } catch (err) { toast(errText(err)); }
      });
    });

    document.getElementById('socOpenDrawerBtn').addEventListener('click', openDrawerModal);
    document.getElementById('socClearConvBtn').addEventListener('click', async () => {
      if (!state.actorId || !state.activeConvId) return;
      if (!(await openConfirmDialog({ title: t('confirmClearConvTitle'), message: t('confirmClearConv'), confirmText: t('clearCta') }))) return;
      const modal = document.getElementById('socDrawerModal');
      await withGlobalBusy(t('busyClear'), async () => {
        await globalScope.SocialIDB.clearConversation(state.actorId, state.activeConvId);
        delete state.convMetas[state.activeConvId];
        state.activeMessages = [];
        state.hasMoreMessages = false;
        document.getElementById('socDrawerMask').classList.remove('is-open');
        renderChat(true);
        toast(t('toastClearedConv'));
      });
    });

    document.getElementById('socSaveDrawerBtn').addEventListener('click', async () => {
      if (!requireSocialReady()) return;
      const targetContactId = state.editingContactTargetId;
      const c = !targetContactId ? state.convs.find((x) => x.conv_id === state.activeConvId) : null;
      if (!targetContactId && !c) return;
      const modal = document.getElementById('socDrawerModal');
      const isGrp = Boolean(c && c.kind === 'group');
      await withContainerBusy(modal, t('busySaveNote'), async () => {
        try {
          if (isGrp) {
            const res = await globalScope.SocialAPI.updateConversation(c.conv_id, {
              title: document.getElementById('socGrpTitle').value.trim(),
              announcement: document.getElementById('socGrpAnn').value.trim()
            });
            Object.assign(c, res.conv);
            toast(t('toastGroupUpdated'));
          } else {
            const peerId = targetContactId || (c && c.peer && c.peer.actor_id);
            if (peerId) {
              const noteBody = {
                remark_name: document.getElementById('socNoteRemark').value.trim(),
                tag: document.getElementById('socNoteTag').value.trim(),
                memo: document.getElementById('socNoteMemo').value.trim()
              };
              const res = await globalScope.SocialAPI.updateNote(peerId, noteBody);
              state.notes[peerId] = res.note;
              toast(t('toastNoteSaved'));
            }
          }
          state.editingContactTargetId = '';
          document.getElementById('socDrawerMask').classList.remove('is-open');
          renderSocialShell();
        } catch (err) { toast(errText(err)); }
      });
    });

    document.querySelectorAll('[data-soc-newtab]').forEach((btn) => {
      btn.addEventListener('click', () => { currentNewTab = btn.dataset.socNewtab; renderNewConvTab(); });
    });
    document.getElementById('socConfirmNewBtn').addEventListener('click', async () => {
      if (!requireSocialReady()) return;
      const modal = document.getElementById('socNewConvModal');
      const label = currentNewTab === 'friend' ? t('busySendReq') : t('busyCreateGroup');
      await withContainerBusy(modal, label, async () => {
        try {
          if (currentNewTab === 'friend') {
            if (state.contacts.length >= state.maxContacts) {
              toast(t('errContactLimit', { max: state.maxContacts }));
              return;
            }
            await globalScope.SocialAPI.sendFriendRequest(
              document.getElementById('socAddHandle').value.trim(),
              document.getElementById('socAddNote').value.trim()
            );
            toast(t('toastReqSent'));
          } else {
            const picked = Array.from(document.querySelectorAll('input[name="socGrpMember"]:checked')).map((el) => el.value);
            await globalScope.SocialAPI.createGroup(
              document.getElementById('socCreateGrpTitle').value.trim(),
              picked,
              document.getElementById('socCreateGrpAnn').value.trim()
            );
            toast(t('toastGroupCreated'));
          }
          document.getElementById('socNewConvMask').classList.remove('is-open');
          await syncAuthedData({ forceReloadChat: false });
        } catch (err) { toast(errText(err)); }
      });
    });

    document.querySelectorAll('[data-soc-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filterTopic = btn.dataset.socTopic;
        document.querySelectorAll('[data-soc-topic]').forEach((b) => b.classList.toggle('is-active', b === btn));
        syncPosts();
      });
    });
    document.querySelectorAll('[data-soc-ptopic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.postTopic = btn.dataset.socPtopic;
        document.querySelectorAll('[data-soc-ptopic]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });
    document.getElementById('socPostForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireSocialReady()) return;
      const form = document.getElementById('socPostForm');
      const input = document.getElementById('socPostInput');
      const text = input.value.trim();
      if (!text) return;
      await withContainerBusy(form, t('busyPost'), async () => {
        try {
          await globalScope.SocialAPI.createPost(text, state.postTopic);
          input.value = '';
          await syncPosts();
          toast(t('toastPosted'));
        } catch (err) { toast(errText(err)); }
      });
    });
  }

  function openSpace(space) {
    state.activeSpace = space;
    document.getElementById('space-messages')?.classList.toggle('is-active', space === 'messages');
    document.getElementById('space-public')?.classList.toggle('is-active', space === 'public');
    resetPollTimer();
    if (space === 'messages') {
      if (isSocialReady() && !state.hasSyncedOnce) {
        state.viewMode = 'hub';
        renderSocialShell();
        withGlobalBusy(t('loadingSync'), async () => {
          await syncAuthedData({ forceReloadChat: false });
        });
      } else {
        // 保持上一次停留的页面状态：若切走前在聊天窗体，切回时保持在原聊天页面
        if (state.viewMode === 'chat' && state.activeConvId) {
          state.unreadByConv[state.activeConvId] = 0;
          updateBadges();
          renderSocialShell();
          loadActiveConversationPage(true);
        } else {
          state.viewMode = 'hub';
          renderSocialShell();
        }
        if (isSocialReady()) syncAuthedData({ forceReloadChat: state.viewMode === 'chat' });
      }
    }
    if (space === 'public') {
      renderFeed();
      if (isSocialReady()) syncPosts();
    }
  }

  function closeSocialSpaces() { openSpace(null); }

  function init() {
    if (Number(cfg().maxContacts) > 0) state.maxContacts = Number(cfg().maxContacts);
    applySpaceVisibility();
    if (cfg().enabled === false) return;

    mountDom();
    if (globalScope.SocialIDB) globalScope.SocialIDB.open().catch(() => {});

    if (isAuthLoading()) {
      setTimeout(() => {
        if (isAuthLoading()) { state.authBootTimeout = true; renderAll(); }
      }, 6000);
    }

    globalScope.addEventListener('ayn-lang-changed', () => renderAll());
    if (typeof MutationObserver !== 'undefined') {
      const langObs = new MutationObserver(() => renderAll());
      langObs.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    }

    globalScope.addEventListener('ayn-auth-open', () => {
      setTimeout(() => syncUnifiedProfileAvatar(), 60);
    });

    globalScope.addEventListener('ayn-auth-changed', () => {
      state.authBootTimeout = true;
      state.me = null;
      state.hasSyncedOnce = false;
      state.unreadByConv = {};
      state.peerKeyCache = {};
      state.viewMode = 'hub';
      if (isSocialReady()) {
        syncAuthedData({ forceReloadChat: false });
      } else {
        state.actorId = null;
        state.convs = [];
        state.contacts = [];
        state.activeConvId = '';
        state.activeMessages = [];
        state.requests = { incoming: [], outgoing: [] };
        renderAll();
      }
    });

    syncHealth().then(() => {
      if (isSocialReady()) syncAuthedData({ forceReloadChat: false });
      else renderAll();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && isSocialReady()) {
        pollInboxOnly();
      }
    });

    resetPollTimer();
  }

  globalScope.AyuniSocialUI = {
    openSpace,
    closeSocialSpaces,
    backToHub,
    openEditProfileModal,
    setSpaceVisibility: (patch) => {
      if (!globalScope.AYN_SOCIAL_CONFIG) globalScope.AYN_SOCIAL_CONFIG = {};
      if (!globalScope.AYN_SOCIAL_CONFIG.spaces) globalScope.AYN_SOCIAL_CONFIG.spaces = {};
      Object.assign(globalScope.AYN_SOCIAL_CONFIG.spaces, patch || {});
      applySpaceVisibility();
    },
    syncNow: () => syncAuthedData({ forceReloadChat: true })
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
