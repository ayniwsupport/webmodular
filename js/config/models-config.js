/* ============================================================================
 * Ayuni 大模型服务商与默认模型预设配置（纯代码独立维护）
 *
 * 维护说明：
 * - 修改 defaultProvider 可调整首次初始化默认激活的服务商（如 'gemini' / 'deepseek' / 'ollama'）。
 * - 修改 providers[id] 中的 defaultModel（对话快脑）、defaultTaskModel（任务慢脑）、
 *   fastPresets / slowPresets / presets 以及 defaultBaseUrl 即可统一更新预设。
 * - 修改 imageModels 可调整 OpenAI 与 Gemini 的生图默认模型。
 * ============================================================================ */
(function initAyuniModelsConfig(globalScope) {
  'use strict';

  const DEFAULT_PROVIDERS = {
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
      keyPlaceholder: 'AIza...'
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
      keyPlaceholder: 'sk-ant-...'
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
      keyPlaceholder: 'No API Key required for local Ollama'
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
      keyPlaceholder: 'sk-...'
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
      keyPlaceholder: 'sk-...'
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
      keyPlaceholder: 'sk-...'
    }
  };

  const DEFAULT_IMAGE_MODELS = {
    openai: ['gpt-image-1', 'dall-e-3'],
    gemini: 'gemini-2.5-flash-image'
  };

  function cloneProviderMap(baseMap, overrideMap) {
    const out = {};
    const keys = Object.keys(baseMap || {});
    keys.forEach(function (k) {
      const b = baseMap[k] || {};
      const o = (overrideMap && overrideMap[k]) || {};
      out[k] = Object.assign({}, b, o, {
        presets: Array.isArray(o.presets) ? o.presets.slice() : (Array.isArray(b.presets) ? b.presets.slice() : []),
        fastPresets: Array.isArray(o.fastPresets) ? o.fastPresets.slice() : (Array.isArray(b.fastPresets) ? b.fastPresets.slice() : []),
        slowPresets: Array.isArray(o.slowPresets) ? o.slowPresets.slice() : (Array.isArray(b.slowPresets) ? b.slowPresets.slice() : [])
      });
    });
    if (overrideMap && typeof overrideMap === 'object') {
      Object.keys(overrideMap).forEach(function (k) {
        if (!out[k] && overrideMap[k] && typeof overrideMap[k] === 'object') {
          out[k] = Object.assign({}, overrideMap[k]);
        }
      });
    }
    return out;
  }

  const userCfg = globalScope.AYN_MODELS_CONFIG || {};
  const cfg = {
    defaultProvider: String(userCfg.defaultProvider || 'gemini'),
    providers: cloneProviderMap(DEFAULT_PROVIDERS, userCfg.providers),
    imageModels: Object.assign({}, DEFAULT_IMAGE_MODELS, userCfg.imageModels || {})
  };

  globalScope.AYN_MODELS_CONFIG = cfg;

  const AyuniModelsConfig = {
    getDefaultProvider: function () {
      const c = globalScope.AYN_MODELS_CONFIG || cfg;
      const p = c.defaultProvider || 'gemini';
      return (c.providers && c.providers[p]) ? p : 'gemini';
    },

    getProvidersMeta: function () {
      const c = globalScope.AYN_MODELS_CONFIG || cfg;
      return c.providers || DEFAULT_PROVIDERS;
    },

    getProvider: function (providerId) {
      const map = this.getProvidersMeta();
      return (map && map[providerId]) ? map[providerId] : null;
    },

    getImageModels: function (providerId) {
      const c = globalScope.AYN_MODELS_CONFIG || cfg;
      const imgs = c.imageModels || DEFAULT_IMAGE_MODELS;
      if (providerId === 'openai') {
        return Array.isArray(imgs.openai) && imgs.openai.length ? imgs.openai.slice() : DEFAULT_IMAGE_MODELS.openai.slice();
      }
      if (providerId === 'gemini') {
        return String(imgs.gemini || DEFAULT_IMAGE_MODELS.gemini);
      }
      return imgs;
    }
  };

  globalScope.AyuniModelsConfig = AyuniModelsConfig;
})(window);
