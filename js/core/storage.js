'use strict';

/* ============================================================================
       * 2. 安全持久化封装
       * ============================================================================ */
      const memoryFallbackStorage = {};

      function safeGetItem(key) {
        try {
          return window.localStorage.getItem(key);
        } catch (e) {
          return Object.prototype.hasOwnProperty.call(memoryFallbackStorage, key)
            ? memoryFallbackStorage[key]
            : null;
        }
      }

      function safeSetItem(key, value) {
        memoryFallbackStorage[key] = value;
        try {
          window.localStorage.setItem(key, value);
        } catch (e) {
          /* 忽略隐私模式或配额异常 */
        }
      }
