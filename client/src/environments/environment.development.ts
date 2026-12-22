export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:3000/api',
  analytics: {
    /** Local development must not send hits to the production properties. */
    enabled: false,
    ga4MeasurementId: 'G-19MVZL1CLB',
    metaPixelId: '1130418496478855',
    analyticsPolicy: 'consent-required' as const,
    marketingPolicy: 'consent-required' as const,
  },
};
