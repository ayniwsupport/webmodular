/* ============================================================================
 * Ayn 查询服务统一配置（集中管理所有外部服务端点 URL 与国际化 Key）
 * 修改此处即可替换任意服务的 API 地址（如自建代理或镜像端点）
 * ============================================================================ */
window.AYN_SERVICES_CONFIG = {
  endpoints: {
    weatherGeo: 'https://geocoding-api.open-meteo.com/v1/search',
    weatherForecast: 'https://api.open-meteo.com/v1/forecast',
    fxLatest: 'https://api.frankfurter.dev/v1/latest',
    cryptoPrice: 'https://api.coingecko.com/api/v3/simple/price'
  },
  services: [
    {
      id: 'weather',
      nameKey: 'srvWeatherName',
      descKey: 'srvWeatherDesc',
      kind: 'weather',
      enabled: true
    },
    {
      id: 'fx',
      nameKey: 'srvFxName',
      descKey: 'srvFxDesc',
      kind: 'fx',
      enabled: true
    },
    {
      id: 'crypto',
      nameKey: 'srvCryptoName',
      descKey: 'srvCryptoDesc',
      kind: 'crypto',
      enabled: true
    }
  ]
};
