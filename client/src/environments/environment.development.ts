export const environment = {
  production: false,
  apiBaseUrl: typeof location !== 'undefined' && location.origin === 'http://localhost:4222'
    ? '/pilot-api'
    : typeof location !== 'undefined' && location.origin === 'http://localhost:4221'
    ? 'http://localhost:44222/api'
    : typeof location !== 'undefined' && location.origin === 'http://localhost:4220'
    ? 'http://localhost:44221/api'
    : typeof location !== 'undefined' && location.origin === 'http://localhost:4223'
    ? 'http://localhost:44223/api'
    : 'http://localhost:3000/api',
  analytics: {
    /** Local development must not send hits to the production properties. */
    enabled: false,
    ga4MeasurementId: 'G-19MVZL1CLB',
    metaPixelId: '1130418496478855',
    analyticsPolicy: 'consent-required' as const,
    marketingPolicy: 'consent-required' as const,
  },
};
