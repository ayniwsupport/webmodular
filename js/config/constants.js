'use strict';

/* ============================================================================
       * 4. 常量、五大模型厂商预设与多语种本地打断词库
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

      const PROVIDERS_META = {
        gemini: {
          id: 'gemini',
          shortName: 'Gemini',
          name: 'Gemini (Google AI Studio)',
          defaultModel: 'gemini-3.5-flash-lite',
          defaultTaskModel: 'gemini-4-carbon',
          presets: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-4-carbon'],
          fastPresets: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
          slowPresets: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen'],
          defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
          keyPlaceholder: 'AIza...',
        },
        anthropic: {
          id: 'anthropic',
          shortName: 'Anthropic',
          name: 'Anthropic (Claude API)',
          defaultModel: 'claude-haiku-5-5',
          defaultTaskModel: 'claude-sonnet-5-5',
          presets: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'],
          fastPresets: ['claude-haiku-5-5', 'claude-sonnet-5-5'],
          slowPresets: ['claude-sonnet-5-5', 'claude-opus-5-5'],
          defaultBaseUrl: 'https://api.anthropic.com/v1/messages',
          keyPlaceholder: 'sk-ant-...',
        },
        ollama: {
          id: 'ollama',
          shortName: 'Ollama',
          name: 'Ollama (本地模型)',
          noKeyRequired: true,
          defaultModel: 'qwen2.5:7b',
          defaultTaskModel: 'qwen2.5:14b',
          presets: ['qwen2.5:7b', 'qwen2.5:14b', 'llama3.2:3b', 'deepseek-r1:8b'],
          fastPresets: ['qwen2.5:7b', 'llama3.2:3b'],
          slowPresets: ['qwen2.5:14b', 'deepseek-r1:8b'],
          defaultBaseUrl: 'http://localhost:11434',
          keyPlaceholder: '本地无需 Key（可选填）',
        },
        openai: {
          id: 'openai',
          shortName: 'GPT',
          name: 'GPT (OpenAI API)',
          defaultModel: 'gpt-6-luna',
          defaultTaskModel: 'gpt-6.1-sol',
          presets: ['gpt-6-luna', 'gpt-6.1-sol', 'gpt-6-astra'],
          fastPresets: ['gpt-6-luna', 'gpt-6-astra'],
          slowPresets: ['gpt-6.1-sol', 'gpt-6-astra'],
          defaultBaseUrl: 'https://api.openai.com/v1/chat/completions',
          keyPlaceholder: 'sk-...',
        },
        qwen: {
          id: 'qwen',
          shortName: 'Qwen',
          name: 'Qwen (阿里云百炼 / Model Studio)',
          defaultModel: 'qwen3.8-flash',
          defaultTaskModel: 'qwen3.8-max',
          presets: ['qwen3.8-flash', 'qwen3.8-max', 'qwen3.7-plus'],
          fastPresets: ['qwen3.8-flash', 'qwen3.7-plus'],
          slowPresets: ['qwen3.8-max', 'qwen3.7-plus'],
          defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
          keyPlaceholder: 'sk-...',
        },
        deepseek: {
          id: 'deepseek',
          shortName: 'DeepSeek',
          name: 'DeepSeek API',
          defaultModel: 'deepseek-flash',
          defaultTaskModel: 'deepseek-v4-pro',
          presets: ['deepseek-flash', 'deepseek-chat', 'deepseek-v4-pro', 'deepseek-reasoner'],
          fastPresets: ['deepseek-flash', 'deepseek-chat'],
          slowPresets: ['deepseek-v4-pro', 'deepseek-reasoner'],
          defaultBaseUrl: 'https://api.deepseek.com/chat/completions',
          keyPlaceholder: 'sk-...',
        }
      };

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
        activeProvider: 'gemini',
        theme: 'mono',
        lockPasswordRequired: true
      };
