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
      defaultModel: 'gemini-helium',
      defaultTaskModel: 'gemini-4-carbon',
      presets: ['gemini-helium', 'gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      fastPresets: ['gemini-helium', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
      slowPresets: ['gemini-4-carbon', 'gemini-4-neon', 'gemini-helium'],
      defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      keyPlaceholder: 'AIza...'
    },
    anthropic: {
      id: 'anthropic',
      shortName: 'Anthropic',
      name: 'Anthropic (Claude API)',
      defaultModel: 'claude-sonnet-5-6',
      defaultTaskModel: 'claude-opus-5-6',
      presets: ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-fable-5-2', 'claude-haiku-5-5'],
      fastPresets: ['claude-sonnet-5-6', 'claude-haiku-5-5'],
      slowPresets: ['claude-opus-5-6', 'claude-fable-5-2', 'claude-sonnet-5-6'],
      defaultBaseUrl: 'https://api.anthropic.com/v1/messages',
      keyPlaceholder: 'sk-ant-...'
    },
    ollama: {
      id: 'ollama',
      shortName: 'Ollama',
      name: 'Ollama (本地模型)',
      noKeyRequired: true,
      defaultModel: 'qwen3:8b',
      defaultTaskModel: 'qwen3:14b',
      presets: ['qwen3:8b', 'qwen3:14b', 'gemma4:12b', 'deepseek-r1:8b', 'gpt-oss:20b', 'qwen2.5:7b'],
      fastPresets: ['qwen3:8b', 'qwen2.5:7b'],
      slowPresets: ['qwen3:14b', 'gemma4:12b', 'gpt-oss:20b', 'deepseek-r1:8b'],
      defaultBaseUrl: 'http://localhost:11434',
      keyPlaceholder: 'No API Key required for local Ollama'
    },
    openai: {
      id: 'openai',
      shortName: 'GPT',
      name: 'GPT (OpenAI API)',
      defaultModel: 'gpt-6.2-sol',
      defaultTaskModel: 'gpt-6.3-astra',
      presets: ['gpt-6.2-sol', 'gpt-6.3-astra', 'gpt-6.1-terra', 'gpt-6-luna'],
      fastPresets: ['gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6-luna'],
      slowPresets: ['gpt-6.3-astra', 'gpt-6.2-sol'],
      defaultBaseUrl: 'https://api.openai.com/v1/chat/completions',
      keyPlaceholder: 'sk-...'
    },
    qwen: {
      id: 'qwen',
      shortName: 'Qwen',
      name: 'Qwen (阿里云百炼 / Model Studio)',
      defaultModel: 'qwen3.7-plus',
      defaultTaskModel: 'qwen4-max',
      presets: ['qwen3.7-plus', 'qwen4-max', 'qwen3.8-max', 'qwen3.8-flash'],
      fastPresets: ['qwen3.7-plus', 'qwen3.8-flash'],
      slowPresets: ['qwen4-max', 'qwen3.8-max', 'qwen3.7-plus'],
      defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      keyPlaceholder: 'sk-...'
    },
    deepseek: {
      id: 'deepseek',
      shortName: 'DeepSeek',
      name: 'DeepSeek API',
      defaultModel: 'deepseek-flash',
      defaultTaskModel: 'deepseek-v4-pro',
      presets: ['deepseek-flash', 'deepseek-v4-pro'],
      fastPresets: ['deepseek-flash'],
      slowPresets: ['deepseek-v4-pro', 'deepseek-flash'],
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
