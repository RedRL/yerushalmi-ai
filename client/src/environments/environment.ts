export const environment = {
  production: true,
  // TODO: point this at the deployed API once api.yerushalmi.ai is provisioned.
  apiBaseUrl: 'https://api.yerushalmi.ai/api',
  analytics: {
    enabled: true,
    ga4MeasurementId: 'G-19MVZL1CLB',
    metaPixelId: '1130418496478855',
    /** Consent stays the default until notice-only use is confirmed as lawful. */
    analyticsPolicy: 'consent-required' as const,
    marketingPolicy: 'consent-required' as const,
  },
};
