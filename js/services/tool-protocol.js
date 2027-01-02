'use strict';

/* ============================================================================
 * Ayn Native Tool Calling Protocol Registry (js/services/tool-protocol.js)
 * 声明式能力词典：本地只声明「有哪些私有数据与工具 + 调用结构 + 灵动岛记账策略」
 * 意图理解与步骤规划 100% 交由大模型通过原生 Tool Calling 自主完成
 * ============================================================================ */
(function initToolProtocol(globalScope) {
  function tpLang7() {
    try {
      if (typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.resolveLangBucket) {
        return LinuxSandboxAPI.resolveLangBucket();
      }
      const lc = (typeof getLangCode === 'function') ? String(getLangCode() || '') : '';
      const s = lc.toLowerCase();
      if (s.indexOf('zh-tw') === 0 || s.indexOf('zh-hk') === 0 || s.indexOf('zh-hant') === 0) return 'zh-TW';
      if (s.indexOf('zh') === 0) return 'zh-CN';
      if (s.indexOf('ja') === 0) return 'ja';
      if (s.indexOf('ko') === 0) return 'ko';
      if (s.indexOf('fr') === 0) return 'fr';
      if (s.indexOf('es') === 0) return 'es';
      return 'en';
    } catch (_) {
      return 'en';
    }
  }

  const TP_I18N = {
    'zh-CN': {
      schedUnavail: '日程存储暂不可用。',
      schedActive: '你当前有 {n} 项待办提醒。',
      schedNone: '当前没有待办或提醒。',
      schedDefaultTitle: '新日程',
      schedDone: '已完成 {n} 项待办。',
      schedNotFound: '未找到匹配的待办事项。',
      schedDeleted: '已删除 {n} 项待办。',
      memoUnavail: '备忘录存储暂不可用。',
      memoDefaultTag: '备忘',
      memoFound: '找到 {n} 条备忘记录。',
      memoNotFound: '没有找到相关备忘录。',
      memoDeleted: '已删除 {n} 条备忘录。',
      memoCleared: '已清空 {n} 条备忘录。',
      bmUnavail: '书签存储暂不可用。',
      bmSavedMd: '已收藏 **{n}** 条书签：\n',
      bmSavedSpoken: '已保存 {n} 条书签。',
      bmNoUrl: '未识别到有效的书签网址。',
      taskUnavail: '后台任务引擎暂不可用。',
      taskAppended: '已将补充要求追加到当前后台任务中。',
      taskStarted: '已在后台启动任务 **{title}**，可在顶部灵动岛查看进度。',
      nickAck: '好的，以后就叫你 **{nick}**。',
      toolErr: '工具执行异常：{msg}',
      gateNeedLogin: '请先登录并注册用户名，即可解锁 Linux 沙箱任务。',
      gateNeedUsername: '请先注册用户名，即可解锁 Linux 沙箱任务。'
    },
    'zh-TW': {
      schedUnavail: '日程儲存暫不可用。',
      schedActive: '你目前有 {n} 項待辦提醒。',
      schedNone: '目前沒有待辦或提醒。',
      schedDefaultTitle: '新日程',
      schedDone: '已完成 {n} 項待辦。',
      schedNotFound: '未找到符合的待辦事項。',
      schedDeleted: '已刪除 {n} 項待辦。',
      memoUnavail: '備忘錄儲存暫不可用。',
      memoDefaultTag: '備忘',
      memoFound: '找到 {n} 則備忘記錄。',
      memoNotFound: '沒有找到相關備忘錄。',
      memoDeleted: '已刪除 {n} 則備忘錄。',
      memoCleared: '已清空 {n} 則備忘錄。',
      bmUnavail: '書籤儲存暫不可用。',
      bmSavedMd: '已收藏 **{n}** 筆書籤：\n',
      bmSavedSpoken: '已儲存 {n} 筆書籤。',
      bmNoUrl: '未識別到有效的書籤網址。',
      taskUnavail: '背景任務引擎暫不可用。',
      taskAppended: '已將補充要求追加到目前背景任務中。',
      taskStarted: '已在背景啟動任務 **{title}**，可在頂部靈動島查看進度。',
      nickAck: '好的，以後就叫你 **{nick}**。',
      toolErr: '工具執行異常：{msg}',
      gateNeedLogin: '請先登入並註冊用戶名，即可解鎖 Linux 沙箱任務。',
      gateNeedUsername: '請先註冊用戶名，即可解鎖 Linux 沙箱任務。'
    },
    'en': {
      schedUnavail: 'Schedule store unavailable.',
      schedActive: 'You have {n} active schedule items.',
      schedNone: 'You have no upcoming schedules or reminders.',
      schedDefaultTitle: 'Reminder',
      schedDone: 'Marked {n} todo complete.',
      schedNotFound: 'No matching todo found.',
      schedDeleted: 'Removed {n} schedule item(s).',
      memoUnavail: 'Memo store unavailable.',
      memoDefaultTag: 'Memo',
      memoFound: 'Found {n} matching memo items.',
      memoNotFound: 'No matching memos found.',
      memoDeleted: 'Deleted {n} memo(s).',
      memoCleared: 'Cleared {n} memos.',
      bmUnavail: 'Bookmark store unavailable.',
      bmSavedMd: 'Saved **{n}** bookmark(s):\n',
      bmSavedSpoken: 'Saved {n} bookmark(s).',
      bmNoUrl: 'No valid URL found to bookmark.',
      taskUnavail: 'Background task engine unavailable.',
      taskAppended: 'Appended your note to the running background task.',
      taskStarted: 'Started **{title}** in the background. You can track progress in the top Activity Island.',
      nickAck: "Got it, I'll call you **{nick}**.",
      toolErr: 'Tool error: {msg}',
      gateNeedLogin: 'Sign in and register a username to unlock Linux Sandbox tasks.',
      gateNeedUsername: 'Register a username to unlock Linux Sandbox tasks.'
    },
    'ja': {
      schedUnavail: 'スケジュール保存機能が利用できません。',
      schedActive: '現在 {n} 件の予定・リマインダーがあります。',
      schedNone: '予定やリマインダーはありません。',
      schedDefaultTitle: 'リマインダー',
      schedDone: '{n} 件のタスクを完了にしました。',
      schedNotFound: '一致するタスクが見つかりませんでした。',
      schedDeleted: '{n} 件の予定を削除しました。',
      memoUnavail: 'メモ保存機能が利用できません。',
      memoDefaultTag: 'メモ',
      memoFound: '{n} 件のメモが見つかりました。',
      memoNotFound: '関連するメモが見つかりませんでした。',
      memoDeleted: '{n} 件のメモを削除しました。',
      memoCleared: '{n} 件のメモをすべて削除しました。',
      bmUnavail: 'ブックマーク保存機能が利用できません。',
      bmSavedMd: '**{n}** 件のブックマークを保存しました：\n',
      bmSavedSpoken: '{n} 件のブックマークを保存しました。',
      bmNoUrl: '有効なブックマークURLが見つかりませんでした。',
      taskUnavail: 'バックグラウンドタスクエンジンが利用できません。',
      taskAppended: '実行中のバックグラウンドタスクに補足を追加しました。',
      taskStarted: 'バックグラウンドで **{title}** を開始しました。上部のアクティビティから進捗を確認できます。',
      nickAck: '了解しました、これからは **{nick}** と呼びますね。',
      toolErr: 'ツール実行エラー：{msg}',
      gateNeedLogin: 'ログインしてユーザー名を登録すると、Linux サンドボックスタスクが利用できます。',
      gateNeedUsername: 'ユーザー名を登録すると、Linux サンドボックスタスクが利用できます。'
    },
    'ko': {
      schedUnavail: '일정 저장소를 사용할 수 없습니다.',
      schedActive: '현재 {n}개의 일정/알림이 있습니다.',
      schedNone: '예정된 일정이나 알림이 없습니다.',
      schedDefaultTitle: '새 일정',
      schedDone: '{n}개의 할 일을 완료했습니다.',
      schedNotFound: '일치하는 할 일을 찾지 못했습니다.',
      schedDeleted: '{n}개의 일정을 삭제했습니다.',
      memoUnavail: '메모 저장소를 사용할 수 없습니다.',
      memoDefaultTag: '메모',
      memoFound: '{n}개의 메모를 찾았습니다.',
      memoNotFound: '일치하는 메모를 찾지 못했습니다.',
      memoDeleted: '{n}개의 메모를 삭제했습니다.',
      memoCleared: '{n}개의 메모를 모두 비웠습니다.',
      bmUnavail: '북마크 저장소를 사용할 수 없습니다.',
      bmSavedMd: '**{n}**개의 북마크를 저장했습니다:\n',
      bmSavedSpoken: '{n}개의 북마크를 저장했습니다.',
      bmNoUrl: '유효한 북마크 URL을 찾지 못했습니다.',
      taskUnavail: '백그라운드 작업 엔진을 사용할 수 없습니다.',
      taskAppended: '실행 중인 백그라운드 작업에 추가 요청을 반영했습니다.',
      taskStarted: '백그라운드에서 **{title}** 작업을 시작했습니다. 상단에서 진행 상황을 확인할 수 있습니다.',
      nickAck: '알겠습니다. 앞으로 **{nick}**님이라고 부를게요.',
      toolErr: '도구 실행 오류: {msg}',
      gateNeedLogin: '로그인 후 사용자 이름을 등록하면 Linux 샌드박스 작업을 사용할 수 있습니다.',
      gateNeedUsername: '사용자 이름을 등록하면 Linux 샌드박스 작업을 사용할 수 있습니다.'
    },
    'fr': {
      schedUnavail: 'Stockage des rappels indisponible.',
      schedActive: 'Vous avez {n} rappel(s) actif(s).',
      schedNone: 'Vous n’avez aucun rappel à venir.',
      schedDefaultTitle: 'Rappel',
      schedDone: '{n} tâche(s) marquée(s) comme terminée(s).',
      schedNotFound: 'Aucune tâche correspondante trouvée.',
      schedDeleted: '{n} rappel(s) supprimé(s).',
      memoUnavail: 'Stockage des mémos indisponible.',
      memoDefaultTag: 'Mémo',
      memoFound: '{n} mémo(s) trouvé(s).',
      memoNotFound: 'Aucun mémo correspondant trouvé.',
      memoDeleted: '{n} mémo(s) supprimé(s).',
      memoCleared: '{n} mémo(s) effacé(s).',
      bmUnavail: 'Stockage des favoris indisponible.',
      bmSavedMd: '**{n}** favori(s) enregistré(s) :\n',
      bmSavedSpoken: '{n} favori(s) enregistré(s).',
      bmNoUrl: 'Aucune URL valide détectée pour les favoris.',
      taskUnavail: 'Moteur de tâches en arrière-plan indisponible.',
      taskAppended: 'Votre note a été ajoutée à la tâche en cours.',
      taskStarted: 'Tâche **{title}** lancée en arrière-plan. Suivez sa progression en haut.',
      nickAck: 'Compris, je vous appellerai **{nick}**.',
      toolErr: 'Erreur d’outil : {msg}',
      gateNeedLogin: 'Connectez-vous et enregistrez un nom d’utilisateur pour débloquer les tâches du Sandbox Linux.',
      gateNeedUsername: 'Enregistrez un nom d’utilisateur pour débloquer les tâches du Sandbox Linux.'
    },
    'es': {
      schedUnavail: 'Almacenamiento de agenda no disponible.',
      schedActive: 'Tienes {n} recordatorio(s) activo(s).',
      schedNone: 'No tienes recordatorios próximos.',
      schedDefaultTitle: 'Recordatorio',
      schedDone: '{n} tarea(s) marcada(s) como completada(s).',
      schedNotFound: 'No se encontró ninguna tarea coincidente.',
      schedDeleted: '{n} elemento(s) de agenda eliminado(s).',
      memoUnavail: 'Almacenamiento de notas no disponible.',
      memoDefaultTag: 'Nota',
      memoFound: 'Se encontraron {n} nota(s).',
      memoNotFound: 'No se encontraron notas coincidentes.',
      memoDeleted: '{n} nota(s) eliminada(s).',
      memoCleared: 'Se borraron {n} nota(s).',
      bmUnavail: 'Almacenamiento de marcadores no disponible.',
      bmSavedMd: 'Se guardaron **{n}** marcador(es):\n',
      bmSavedSpoken: 'Se guardaron {n} marcador(es).',
      bmNoUrl: 'No se encontró ninguna URL válida para guardar.',
      taskUnavail: 'Motor de tareas en segundo plano no disponible.',
      taskAppended: 'Se añadió tu nota a la tarea en ejecución.',
      taskStarted: 'Se inició **{title}** en segundo plano. Puedes seguir el progreso en la parte superior.',
      nickAck: 'Entendido, te llamaré **{nick}**.',
      toolErr: 'Error de herramienta: {msg}',
      gateNeedLogin: 'Inicia sesión y registra un nombre de usuario para desbloquear las tareas de Linux Sandbox.',
      gateNeedUsername: 'Registra un nombre de usuario para desbloquear las tareas de Linux Sandbox.'
    }
  };

  function tpTr(key, vars) {
    const pack = TP_I18N[tpLang7()] || TP_I18N.en;
    let out = (pack && pack[key] !== undefined) ? pack[key] : ((TP_I18N.en && TP_I18N.en[key]) || key);
    if (vars && typeof vars === 'object') {
      Object.keys(vars).forEach(function (k) {
        out = out.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
      });
    }
    return out;
  }

  function safeStr(v, maxLen) {
    const s = String(v === undefined || v === null ? '' : v).trim();
    return maxLen ? s.slice(0, maxLen) : s;
  }

  function getEnabledRealtimeServices() {
    const allowed = ['weather', 'fx', 'crypto', 'stock'];
    if (typeof ServiceRegistry === 'undefined' || !ServiceRegistry.getEnabled) {
      return allowed.slice();
    }
    const enabled = ServiceRegistry.getEnabled().map(function (s) { return String(s.id || '').toLowerCase(); });
    return allowed.filter(function (id) { return enabled.indexOf(id) >= 0; });
  }

  function isWebSearchEnabled() {
    if (typeof ServiceRegistry === 'undefined' || !ServiceRegistry.getById) return true;
    const srv = ServiceRegistry.getById('web_search');
    return !srv || srv.enabled !== false;
  }

  function supportsImageGeneration() {
    try {
      const pid = (typeof Store !== 'undefined' && Store.getActiveProviderConfig)
        ? ((Store.getActiveProviderConfig() || {}).providerId || '')
        : '';
      return pid === 'openai' || pid === 'gemini';
    } catch (_) {
      return false;
    }
  }

  const TOOLS = [
    {
      name: 'manage_schedule',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'schedule',
      getSpec: function () {
        return {
          name: 'manage_schedule',
          description: 'Manage the user\'s local todos, one-shot reminders, and recurring scheduled automations (cron). Use op="add" to create a reminder/todo/recurring schedule, op="query" to view active todos/schedules, op="complete" to mark one/specific/all todos done, and op="delete" to remove/cancel specific reminders or todos. For relative times like "10 minutes later" or "tomorrow 3pm", compute exact local dueIso from the current local device time.',
          parameters: {
            type: 'object',
            properties: {
              op: {
                type: 'string',
                enum: ['add', 'query', 'complete', 'delete'],
                description: 'Operation to perform on local schedules/todos.'
              },
              kind: {
                type: 'string',
                enum: ['todo', 'cron'],
                description: 'For op="add": "todo" for one-shot date/time reminder, "cron" for recurring automation.'
              },
              title: {
                type: 'string',
                description: 'For op="add": concise self-contained title of the reminder/todo/task.'
              },
              dueIso: {
                type: 'string',
                description: 'For op="add" (kind="todo"): exact local ISO timestamp YYYY-MM-DDTHH:MM:SS computed from current local time.'
              },
              recurrence: {
                type: 'string',
                enum: ['', 'daily', 'weekdays', 'weekly', 'interval'],
                description: 'For op="add" (kind="cron"): recurrence pattern.'
              },
              timeOfDay: {
                type: 'string',
                description: 'For op="add" (kind="cron"): HH:MM 24-hour time (default "09:30").'
              },
              intervalMin: {
                type: 'number',
                description: 'For op="add" (recurrence="interval"): interval in minutes.'
              },
              service: {
                type: 'string',
                enum: ['reminder', 'stock', 'weather', 'fx', 'crypto'],
                description: 'For op="add": automation service type (default "reminder").'
              },
              keyword: {
                type: 'string',
                description: 'For op="complete" or op="delete": concise core search term matching the target todo title.'
              },
              index: {
                type: 'number',
                description: 'For op="complete" or op="delete": 1-based item index if the user referred to a numbered item.'
              },
              all: {
                type: 'boolean',
                description: 'For op="complete": true if the user wants to mark ALL active todos complete.'
              }
            },
            required: ['op']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof ScheduleStore === 'undefined') {
          return { ok: false, mutated: false, text: tpTr('schedUnavail') };
        }
        const a = args && typeof args === 'object' ? args : {};
        const op = safeStr(a.op).toLowerCase();
        const userText = (ctx && ctx.userText) || '';

        if (op === 'query') {
          const allScheds = ScheduleStore.getAll ? ScheduleStore.getAll() : [];
          const activeScheds = allScheds.filter(function (s) { return s.status !== 'done' && !s.done; });
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleBubbleMd)
            ? IntentRouter.formatScheduleBubbleMd(activeScheds)
            : (activeScheds.length ? ('Active schedules: ' + activeScheds.length) : 'No active schedules.');
          const spoken = activeScheds.length
            ? (tpTr('schedActive', { n: activeScheds.length }))
            : (tpTr('schedNone'));
          return { ok: true, mutated: false, text: md, spoken: spoken };
        }

        if (op === 'add') {
          let dueAt = 0;
          if (a.dueIso) {
            const ts = Date.parse(String(a.dueIso));
            if (!isNaN(ts)) dueAt = ts;
          }
          const isCron = a.kind === 'cron' || !!(a.recurrence && String(a.recurrence).trim() !== '');
          const title = safeStr(a.title || userText, 60) || tpTr('schedDefaultTitle');
          const savedSched = ScheduleStore.add({
            kind: isCron ? 'cron' : 'todo',
            title: title,
            dueAt: isCron ? 0 : dueAt,
            recurrence: isCron ? safeStr(a.recurrence || 'daily') : '',
            timeOfDay: safeStr(a.timeOfDay || '09:30'),
            intervalMin: Number(a.intervalMin || 0),
            service: safeStr(a.service || 'reminder'),
            payload: {}
          });
          const timeLabel = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleTime)
            ? IntentRouter.formatScheduleTime(savedSched)
            : '';
          const ack = (typeof t === 'function')
            ? t('schedSavedAck', { title: savedSched.title, time: timeLabel ? (' (' + timeLabel + ')') : '' })
            : ('Scheduled **' + savedSched.title + '**' + (timeLabel ? (' (' + timeLabel + ')') : '') + '.');
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: true,
            text: ack,
            spoken: ack.replace(/\*\*/g, ''),
            islandCategory: 'schedule',
            islandTitle: savedSched.title
          };
        }

        if (op === 'complete') {
          let completedItems = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.title);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (a.all && ScheduleStore.completeAll) {
            completedItems = ScheduleStore.completeAll();
          } else if (idx > 0 && ScheduleStore.completeByIndex) {
            const doneOne = ScheduleStore.completeByIndex(idx);
            if (doneOne) completedItems = [doneOne];
          } else if (kw && ScheduleStore.completeByKeyword) {
            completedItems = ScheduleStore.completeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleCompleteBubbleMd)
            ? IntentRouter.formatScheduleCompleteBubbleMd(completedItems, queryDesc)
            : (completedItems.length ? tpTr('schedDone', { n: completedItems.length }) : tpTr('schedNotFound'));
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: completedItems.length > 0,
            text: md,
            spoken: completedItems.length
              ? (tpTr('schedDone', { n: completedItems.length }))
              : (tpTr('schedNotFound')),
            islandCategory: 'schedule',
            islandTitle: (typeof t === 'function' ? t('taskTitleCompleteTodo') : 'Complete Todo')
          };
        }

        if (op === 'delete') {
          let deletedScheds = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.title);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (idx > 0 && ScheduleStore.removeByIndex) {
            const delOne = ScheduleStore.removeByIndex(idx);
            if (delOne) deletedScheds = [delOne];
          } else if (kw && ScheduleStore.removeByKeyword) {
            deletedScheds = ScheduleStore.removeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatScheduleDeleteBubbleMd)
            ? IntentRouter.formatScheduleDeleteBubbleMd(deletedScheds, queryDesc)
            : (deletedScheds.length ? tpTr('schedDeleted', { n: deletedScheds.length }) : tpTr('schedNotFound'));
          if (typeof UI !== 'undefined' && UI.renderScheduleTab) UI.renderScheduleTab();
          return {
            ok: true,
            mutated: deletedScheds.length > 0,
            text: md,
            spoken: deletedScheds.length
              ? (tpTr('schedDeleted', { n: deletedScheds.length }))
              : (tpTr('schedNotFound')),
            islandCategory: 'schedule',
            islandTitle: (typeof t === 'function' ? t('taskTitleDeleteTodo') : 'Delete Todo')
          };
        }

        return { ok: false, mutated: false, text: '' };
      }
    },

    {
      name: 'manage_memo',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'memo',
      getSpec: function () {
        return {
          name: 'manage_memo',
          description: 'Manage the user\'s private local memos/notes (facts without reminder time such as WiFi passwords, parking spots, snippets, quick ideas). Use op="add" to save a memo, op="query" to search/list memos, op="delete" to remove specific memo(s) by keyword or 1-based index, and op="clear" to delete all memos.',
          parameters: {
            type: 'object',
            properties: {
              op: {
                type: 'string',
                enum: ['add', 'query', 'delete', 'clear'],
                description: 'Operation to perform on local memos.'
              },
              content: {
                type: 'string',
                description: 'For op="add": full self-contained memo text to store.'
              },
              tag: {
                type: 'string',
                description: 'For op="add": concise 1-word category tag (optional).'
              },
              keyword: {
                type: 'string',
                description: 'For op="query" or op="delete": concise search term (empty string lists all memos for query).'
              },
              index: {
                type: 'number',
                description: 'For op="delete": 1-based memo index if user referred to a numbered item.'
              }
            },
            required: ['op']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof MemoStore === 'undefined') {
          return { ok: false, mutated: false, text: tpTr('memoUnavail') };
        }
        const a = args && typeof args === 'object' ? args : {};
        const op = safeStr(a.op).toLowerCase();
        const userText = (ctx && ctx.userText) || '';

        if (op === 'add') {
          const content = safeStr(a.content || userText);
          const tag = safeStr(a.tag) || tpTr('memoDefaultTag');
          const savedMemo = MemoStore.add(content, tag);
          const ack = (typeof t === 'function')
            ? t('memoSavedAck', {
                content: savedMemo ? savedMemo.content : content,
                tag: (savedMemo && savedMemo.tag) ? (' `#' + savedMemo.tag + '`') : ''
              })
            : ('Saved memo: ' + content);
          return {
            ok: true,
            mutated: true,
            text: ack,
            spoken: ack.replace(/[`*]/g, ''),
            islandCategory: 'memo',
            islandTitle: (savedMemo ? savedMemo.content : content).slice(0, 28)
          };
        }

        if (op === 'query') {
          const kw = safeStr(a.keyword);
          const matched = MemoStore.search ? MemoStore.search(kw) : MemoStore.getAll();
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoBubbleMd)
            ? IntentRouter.formatMemoBubbleMd(matched, kw)
            : (matched.length ? ('Found ' + matched.length + ' memo(s).') : 'No memos found.');
          const spoken = matched.length
            ? (tpTr('memoFound', { n: matched.length }))
            : (tpTr('memoNotFound'));
          return { ok: true, mutated: false, text: md, spoken: spoken };
        }

        if (op === 'delete') {
          let deleted = [];
          const idx = Number(a.index || 0);
          const kw = safeStr(a.keyword || a.content);
          const queryDesc = kw || (idx > 0 ? ('#' + idx) : '');
          if (idx > 0 && MemoStore.removeByIndex) {
            const one = MemoStore.removeByIndex(idx);
            if (one) deleted = [one];
          } else if (kw && MemoStore.removeByKeyword) {
            deleted = MemoStore.removeByKeyword(kw);
          }
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoDeleteBubbleMd)
            ? IntentRouter.formatMemoDeleteBubbleMd(deleted, queryDesc)
            : (deleted.length ? tpTr('memoDeleted', { n: deleted.length }) : tpTr('memoNotFound'));
          return {
            ok: true,
            mutated: deleted.length > 0,
            text: md,
            spoken: deleted.length
              ? (tpTr('memoDeleted', { n: deleted.length }))
              : (tpTr('memoNotFound')),
            islandCategory: 'memo',
            islandTitle: (typeof t === 'function' ? t('taskTitleDeleteMemo') : 'Delete Memo')
          };
        }

        if (op === 'clear') {
          const count = MemoStore.clear ? MemoStore.clear() : 0;
          const md = (typeof IntentRouter !== 'undefined' && IntentRouter.formatMemoClearBubbleMd)
            ? IntentRouter.formatMemoClearBubbleMd(count)
            : tpTr('memoCleared', { n: count });
          return {
            ok: true,
            mutated: count > 0,
            text: md,
            spoken: tpTr('memoCleared', { n: count }),
            islandCategory: 'memo',
            islandTitle: (typeof t === 'function' ? t('taskTitleClearMemos') : 'Clear Memos')
          };
        }

        return { ok: false, mutated: false, text: '' };
      }
    },

    {
      name: 'save_bookmark',
      mode: 'direct',
      islandRecord: 'write_only',
      category: 'bookmark',
      isEnabled: function (ctx) {
        return !!(ctx && ctx.isSilentText) || /https?:\/\/|www\./i.test((ctx && ctx.userText) || '');
      },
      getSpec: function () {
        return {
          name: 'save_bookmark',
          description: 'Save one or more web URLs into the user\'s local Bookmarks collection (text chat mode). Automatically fetches page title and organizes a concise tag if not provided.',
          parameters: {
            type: 'object',
            properties: {
              urls: {
                type: 'array',
                items: { type: 'string' },
                description: 'One or more http(s) URLs to bookmark.'
              },
              title: {
                type: 'string',
                description: 'Optional custom title for the bookmark (when saving a single URL).'
              },
              tag: {
                type: 'string',
                description: 'Optional concise 1-level category tag.'
              },
              note: {
                type: 'string',
                description: 'Optional short note or description.'
              }
            },
            required: ['urls']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof BookmarkStore === 'undefined') {
          return { ok: false, mutated: false, text: tpTr('bmUnavail') };
        }
        const a = args && typeof args === 'object' ? args : {};
        const rawUrls = Array.isArray(a.urls) ? a.urls : (a.url ? [a.url] : []);
        const userText = (ctx && ctx.userText) || '';
        const urls = rawUrls.map(function (u) {
          return BookmarkStore.normalizeUrl ? BookmarkStore.normalizeUrl(u) : safeStr(u);
        }).filter(Boolean);

        if (urls.length > 1 && typeof IntentRouter !== 'undefined' && IntentRouter.handleBookmarkCommand) {
          const addedBms = await IntentRouter.handleBookmarkCommand(urls.join(' ') + (a.tag ? (' #' + a.tag) : ''));
          if (addedBms && addedBms.length) {
            const ack = tpTr('bmSavedMd', { n: addedBms.length }) +
              addedBms.map(function (b) { return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`'; }).join('\n');
            return {
              ok: true,
              mutated: true,
              text: ack,
              spoken: tpTr('bmSavedSpoken', { n: addedBms.length }),
              islandCategory: 'bookmark',
              islandTitle: 'Bookmark (' + addedBms.length + ')'
            };
          }
        }

        const added = [];
        for (let i = 0; i < urls.length; i++) {
          const u = urls[i];
          let title = (urls.length === 1 && a.title) ? safeStr(a.title, 80) : '';
          let tag = safeStr(a.tag);
          const note = safeStr(a.note, 200);
          if (!title) {
            try { title = new URL(u).hostname.replace(/^www\./, ''); } catch (_) { title = u; }
          }
          if (!tag || /自动整理|自动生成|自动分类|auto/i.test(tag)) {
            if (typeof BookmarkStore.inferTagFromText === 'function') {
              try {
                tag = await BookmarkStore.inferTagFromText({ url: u, title: title, note: note, rawText: userText });
              } catch (_) {}
            }
            if (!tag && typeof IntentRouter !== 'undefined' && IntentRouter.inferBookmarkTag) {
              tag = IntentRouter.inferBookmarkTag(u, title, note);
            }
          }
          const saved = (typeof BookmarkStore.addFromChat === 'function')
            ? BookmarkStore.addFromChat({ url: u, title: title, tag: tag || 'web', note: note })
            : (BookmarkStore.add ? BookmarkStore.add({ url: u, title: title, tag: tag || 'web', note: note }) : null);
          if (saved) added.push(saved);
        }

        if (!added.length) {
          return { ok: false, mutated: false, text: tpTr('bmNoUrl') };
        }
        if (typeof UI !== 'undefined' && UI.renderBookmarksTab) UI.renderBookmarksTab();
        const md = tpTr('bmSavedMd', { n: added.length }) +
          added.map(function (b) { return '- [' + b.title + '](' + b.url + ') `#' + b.tag + '`'; }).join('\n');
        return {
          ok: true,
          mutated: true,
          text: md,
          spoken: tpTr('bmSavedSpoken', { n: added.length }),
          islandCategory: 'bookmark',
          islandTitle: added.length === 1 ? added[0].title : ('Bookmark (' + added.length + ')')
        };
      }
    },

    {
      name: 'web_search',
      mode: 'loopback',
      islandRecord: 'log_only',
      category: 'search',
      isEnabled: function () {
        return isWebSearchEnabled();
      },
      getSpec: function () {
        return {
          name: 'web_search',
          description: 'Run a fast, free public web search (zero API key) for quick factual lookups, recent events, latest software versions, or concise answers that do not require a multi-page background research report. For deep multi-source research, competitor reports, or long structured analyses, use dispatch_task instead.',
          parameters: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Concise, focused web search query.'
              },
              limit: {
                type: 'number',
                description: 'Number of results to fetch (1-8, default 6).'
              }
            },
            required: ['query']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        const q = safeStr(a.query || a.q);
        if (!q) return { ok: false, mutated: false, resultForModel: 'Missing search query.' };
        if (typeof RealtimeDataService === 'undefined' || !RealtimeDataService.executeQuery) {
          return { ok: false, mutated: false, resultForModel: 'Web search service unavailable.' };
        }
        const res = await RealtimeDataService.executeQuery({ service: 'web_search', query: q, limit: Number(a.limit) || 6 });
        return {
          ok: !!res.ok,
          mutated: false,
          resultForModel: res.ok ? res.contextLine : ('Web search returned no direct results: ' + (res.spokenFallback || 'empty') + '. Answer helpfully from verified knowledge and clearly note what could not be checked live.'),
          spokenFallback: res.spokenFallback || '',
          logTitle: 'Web Search: ' + q.slice(0, 28),
          logDetail: res.ok ? 'Fetched search results' : 'No live results'
        };
      }
    },

    {
      name: 'query_realtime',
      mode: 'loopback',
      islandRecord: 'log_only',
      category: 'realtime',
      isEnabled: function () {
        return getEnabledRealtimeServices().length > 0;
      },
      getSpec: function () {
        const enabled = getEnabledRealtimeServices();
        return {
          name: 'query_realtime',
          description: 'Fetch live real-time structured data for immediate broadcast/reply. Enabled services: ' + enabled.join(', ') + '. Do NOT use dispatch_task for simple weather, FX rate, crypto price, or stock quote lookups.',
          parameters: {
            type: 'object',
            properties: {
              service: {
                type: 'string',
                enum: enabled,
                description: 'Which live data service to call.'
              },
              city: {
                type: 'string',
                description: 'For service="weather": city name (e.g. "Shanghai", "Berlin").'
              },
              days: {
                type: 'number',
                description: 'For service="weather": forecast days (1-7, default 1).'
              },
              from: {
                type: 'string',
                description: 'For service="fx": source currency code (e.g. "USD").'
              },
              to: {
                type: 'string',
                description: 'For service="fx": target currency code (e.g. "CNY").'
              },
              amount: {
                type: 'number',
                description: 'For service="fx": amount to convert (default 1).'
              },
              coin: {
                type: 'string',
                description: 'For service="crypto": coin name or symbol (e.g. "bitcoin", "ETH").'
              },
              vs: {
                type: 'string',
                description: 'For service="crypto": quote currency (default "usd").'
              },
              symbols: {
                type: 'array',
                items: { type: 'string' },
                description: 'For service="stock": stock ticker symbols (e.g. ["AAPL", "NVDA"]).'
              }
            },
            required: ['service']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        if (typeof RealtimeDataService === 'undefined' || !RealtimeDataService.executeQuery) {
          return { ok: false, mutated: false, resultForModel: 'RealtimeDataService unavailable.' };
        }
        const res = await RealtimeDataService.executeQuery(a);
        const srv = safeStr(a.service || 'realtime');
        return {
          ok: !!res.ok,
          mutated: false,
          resultForModel: res.ok ? res.contextLine : ('Live lookup failed: ' + (res.spokenFallback || 'error')),
          spokenFallback: res.spokenFallback || '',
          logTitle: 'Query (' + srv + ')',
          logDetail: res.ok ? 'Live data fetched' : 'Lookup failed'
        };
      }
    },

    {
      name: 'dispatch_task',
      mode: 'async',
      islandRecord: 'async',
      category: 'task',
      getSpec: function () {
        const canImg = supportsImageGeneration();
        const sandboxRoutingNote = (typeof LinuxSandboxAPI !== 'undefined' && LinuxSandboxAPI.isConfigured && LinuxSandboxAPI.isConfigured())
          ? ' AUTONOMOUS SANDBOX ROUTING: The user does NOT need to mention "sandbox" or "code". Whenever the user asks for exact calculations/statistics, fetching public APIs/URLs/datasets, data cleaning, plotting data charts (line/bar/pie/trend), generating QR codes, converting document/media formats, or exporting downloadable files (Excel/XLSX, CSV, PDF, DOCX, ZIP, PNG), ALWAYS proactively call dispatch_task with category="sandbox" (works on ALL models, including DeepSeek/Claude/Ollama).'
          : '';
        const imgNote = canImg
          ? ' AI artwork/photo generation IS supported on the active provider: when the user asks for AI photography or artistic illustrations, call dispatch_task with category="image" and query="Generate image: <detailed prompt>". (For data charts or QR codes, use category="sandbox" instead.)'
          : ' AI artwork/photo generation is only supported on OpenAI GPT and Gemini: if asked for artistic illustrations or photos, politely suggest switching to GPT or Gemini; however, if asked for data charts, trend plots, QR codes, or downloadable files, ALWAYS use dispatch_task with category="sandbox".';
        return {
          name: 'dispatch_task',
          description: 'Dispatch a multi-step, long-running, or heavy background task to TaskBrain (such as competitor research, deep industry analysis, multi-source news digest, webpage reading, structured report writing, OR data analysis, API fetching, chart plotting, QR code generation, document conversion, and downloadable file export). Use action="new" for a new task, or action="append" if a background task is currently running and the user is adding a supplement to it. Combine prior conversation context into a self-contained "query".' + sandboxRoutingNote + imgNote,
          parameters: {
            type: 'object',
            properties: {
              action: {
                type: 'string',
                enum: ['new', 'append'],
                description: '"new" to queue a new background task; "append" to add a supplemental requirement to the currently running task.'
              },
              category: {
                type: 'string',
                enum: ['research', 'news', 'analysis', 'writing', 'image', 'sandbox', 'general'],
                description: 'Task category.'
              },
              title: {
                type: 'string',
                description: 'Concise task title (<= 24 chars).'
              },
              query: {
                type: 'string',
                description: 'Complete, self-contained task instruction resolving any pronouns or context from previous turns.'
              },
              note: {
                type: 'string',
                description: 'For action="append": brief supplemental requirement.'
              }
            },
            required: ['action', 'query']
          }
        };
      },
      execute: async function (args, ctx) {
        if (typeof TaskBrain === 'undefined' || !TaskBrain.enqueueOrAppend) {
          return { ok: false, mutated: false, text: tpTr('taskUnavail') };
        }
        const a = args && typeof args === 'object' ? args : {};
        const userText = (ctx && ctx.userText) || '';
        const action = safeStr(a.action || 'new').toLowerCase() === 'append' ? 'append' : 'new';
        const title = safeStr(a.title || a.query || userText, 32) || (typeof t === 'function' ? t('taskDefaultTitle') : 'Task');
        const query = safeStr(a.query || userText) || userText;
        const category = safeStr(a.category || 'general');

        const taskPayloadObj = {
          action: action,
          category: category,
          title: title,
          query: query,
          note: safeStr(a.note || '')
        };

        if (
          typeof LinuxSandboxAPI !== 'undefined' &&
          LinuxSandboxAPI.isSandboxTask &&
          LinuxSandboxAPI.isSandboxTask(taskPayloadObj) &&
          LinuxSandboxAPI.requiresUsernameForSandbox &&
          LinuxSandboxAPI.requiresUsernameForSandbox() &&
          !LinuxSandboxAPI.isSandboxReady()
        ) {
          LinuxSandboxAPI.stashPendingTask(taskPayloadObj);
          const accessState = LinuxSandboxAPI.getSandboxAccessState ? LinuxSandboxAPI.getSandboxAccessState() : 'need_login';
          const needUserOnly = accessState === 'need_username';
          return {
            ok: false,
            mutated: false,
            authGate: true,
            authGateReason: accessState,
            pendingPayload: taskPayloadObj,
            text: (LinuxSandboxAPI.tr
              ? LinuxSandboxAPI.tr(needUserOnly ? 'gateNeedUsername' : 'gateNeedLogin')
              : tpTr(needUserOnly ? 'gateNeedUsername' : 'gateNeedLogin'))
          };
        }

        TaskBrain.enqueueOrAppend({
          action: action,
          category: category,
          title: title,
          query: query,
          note: safeStr(a.note)
        });

        const ack = action === 'append'
          ? (tpTr('taskAppended'))
          : tpTr('taskStarted', { title: title });

        return {
          ok: true,
          mutated: true,
          text: ack,
          spoken: ack.replace(/\*\*/g, '')
        };
      }
    },

    {
      name: 'control_session',
      mode: 'direct',
      islandRecord: 'none',
      category: 'session',
      getSpec: function () {
        return {
          name: 'control_session',
          description: 'Control conversation session state or update the user\'s preferred nickname. Call ONLY when explicitly requested by the user: set_nickname (user asks to change how Ayuni addresses them), hold_result (postpone reading a task result), resume_result (read a held task result now), or end_session (user clearly wants to stop/end the entire conversation).',
          parameters: {
            type: 'object',
            properties: {
              action: {
                type: 'string',
                enum: ['set_nickname', 'hold_result', 'resume_result', 'end_session'],
                description: 'Session control action.'
              },
              nickname: {
                type: 'string',
                description: 'For action="set_nickname": the new preferred nickname.'
              }
            },
            required: ['action']
          }
        };
      },
      execute: async function (args) {
        const a = args && typeof args === 'object' ? args : {};
        const action = safeStr(a.action).toLowerCase();
        const flags = {};
        if (action === 'set_nickname') {
          const nick = safeStr(a.nickname, 40);
          if (nick && typeof UserProfile !== 'undefined' && UserProfile.applyExtraction) {
            UserProfile.applyExtraction({ identity: { nickname: nick } }, true);
            if (typeof UI !== 'undefined' && UI.renderProfileIfOpen) UI.renderProfileIfOpen();
          }
          flags.nicknameUpdated = nick;
          return {
            ok: true,
            mutated: false,
            silentDirect: true,
            flags: flags,
            text: nick ? (tpTr('nickAck', { nick: nick })) : ''
          };
        }
        if (action === 'hold_result') {
          flags.holdResult = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        if (action === 'resume_result') {
          flags.resumeResult = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        if (action === 'end_session') {
          flags.endSession = true;
          return { ok: true, mutated: false, silentDirect: true, flags: flags, text: '' };
        }
        return { ok: false, mutated: false, silentDirect: true, flags: flags, text: '' };
      }
    }
  ];

  if (typeof AyuniBlockTools !== 'undefined' && AyuniBlockTools.registerInto) {
    // Primary UI channel is ```ayn-ui fence; registerInto returns [] when gated.
    AyuniBlockTools.registerInto(TOOLS);
  }

  const TOOL_MAP = {};
  TOOLS.forEach(function (tool) { TOOL_MAP[tool.name] = tool; });

  const ToolProtocol = {
    getTool: function (name) {
      return TOOL_MAP[String(name || '').trim()] || null;
    },

    getActiveTools: function (ctx) {
      const out = [];
      for (let i = 0; i < TOOLS.length; i++) {
        const tool = TOOLS[i];
        if (typeof tool.isEnabled === 'function' && !tool.isEnabled(ctx || {})) continue;
        out.push(tool.getSpec(ctx || {}));
      }
      return out;
    },

    executeToolCall: async function (call, ctx) {
      const name = String((call && call.name) || '').trim();
      const tool = this.getTool(name);
      if (!tool) {
        return {
          id: (call && call.id) || ('call_' + Date.now()),
          name: name,
          mode: 'loopback',
          ok: false,
          mutated: false,
          resultForModel: 'Unknown tool: ' + name
        };
      }
      let res;
      try {
        res = await tool.execute((call && call.args) || {}, ctx || {});
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (typeof Logger !== 'undefined' && Logger.warn) {
          Logger.warn('protocol', 'Tool execution failed', { tool: name, error: msg });
        }
        res = {
          ok: false,
          mutated: false,
          text: tpTr('toolErr', { msg: msg }),
          resultForModel: 'Tool error: ' + msg
        };
      }

      try {
        if (typeof TaskBrain !== 'undefined') {
          if (tool.islandRecord === 'write_only' && res && res.mutated && TaskBrain.recordDirectTask) {
            TaskBrain.recordDirectTask({
              category: res.islandCategory || tool.category || 'general',
              title: res.islandTitle || name,
              query: (ctx && ctx.userText) || '',
              result: res.text || ''
            });
          } else if (tool.islandRecord === 'log_only' && TaskBrain.appendLog) {
            TaskBrain.appendLog(
              res && res.ok ? 'info' : 'warn',
              (res && res.logTitle) || name,
              tool.category || 'realtime',
              (res && res.logDetail) || (res && res.ok ? 'Completed' : 'Failed')
            );
            if (TaskBrain.persist) TaskBrain.persist();
          }
        }
      } catch (_) {}

      return Object.assign({
        id: call && call.id ? call.id : ('call_' + Date.now()),
        name: name,
        mode: tool.mode,
        islandRecord: tool.islandRecord
      }, res || {});
    }
  };

  globalScope.ToolProtocol = ToolProtocol;
})(typeof window !== 'undefined' ? window : globalThis);
