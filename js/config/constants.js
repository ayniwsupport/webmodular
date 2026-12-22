'use strict';

/* ============================================================================
       * 4. 常量、存储键与默认设置（模型服务商预设已抽离至 js/config/models-config.js）
       * ============================================================================ */
      const STORAGE_KEYS = {
        SCHEMA_VERSION: 'ayn_schema_version',
        SETTINGS: 'ayn_web_settings_v5',
        PROVIDERS: 'ayn_web_providers_v5',
        TURNS: 'ayn_web_turns_v5',
        MEMORIES: 'ayn_web_memories_v5',
        PROFILE: 'ayn_web_profile_v5',
        LOCK: 'ayn_web_lock_v1',
        LOGS: 'ayn_web_logs_v5',
        TASKS: 'ayn_web_tasks_v5',
        SKILLS: 'ayn_web_skills_v1',
        SERVICES: 'ayn_web_services_v1',
        BOOKMARKS: 'ayn_web_bookmarks_v1',
      };
      const CURRENT_SCHEMA_VERSION = 2;

      const TASK_SHORT_SPEAK_MAX_CHARS = 100;
      const TASK_SUMMARY_SOFT_MAX_CHARS = 200;
      const TASK_MAX_RESEARCH_ROUNDS = 4;

      const IDLE_PROMPT_SECONDS = 300;
      const AUTO_ARCHIVE_SECONDS = 600;
      const WORK_MODE_EXTRA_IDLE_SECONDS = 0;
      function getEffectiveAutoArchiveSeconds() {
        return 600;
      }
      const MAX_LOGS = 300;
      const LOG_WEIGHT = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };

      // 模型服务商元数据与默认预设由 js/config/models-config.js 统一提供
      const PROVIDERS_META = (typeof AyuniModelsConfig !== 'undefined' && typeof AyuniModelsConfig.getProvidersMeta === 'function')
        ? AyuniModelsConfig.getProvidersMeta()
        : ((typeof window !== 'undefined' && window.AYN_MODELS_CONFIG && window.AYN_MODELS_CONFIG.providers) || {});

      const PERSONAS_BASE = {
        friendly_concise: {
          id: 'friendly_concise',
          bargeIn: 'smart',
          bargeBias: 'balanced',
          patienceMs: 220,
        }
      };

      // 所有语义意图（喊停 / 附和 / 暂缓 / 恢复 / 改昵称）已 100% 交由大模型实时判定，零本地硬编码词表

      const DEFAULT_SETTINGS = {
        onboarded: false,
        persona: 'friendly_concise',
        personaLocked: false,
        voiceLocked: false,
        voiceName: '',
        rate: 1.0,
        language: 'zh-CN',
        alwaysListen: false,
        headphones: false,
        personaFreq: 'high',
        activeProvider: (typeof AyuniModelsConfig !== 'undefined' && typeof AyuniModelsConfig.getDefaultProvider === 'function')
          ? AyuniModelsConfig.getDefaultProvider()
          : 'gemini',
        theme: 'mono',
        lockPasswordRequired: true
      };
