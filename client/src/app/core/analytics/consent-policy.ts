export type ActivationPolicy = 'notice-only' | 'consent-required';
export type ConsentChoice = 'granted' | 'denied' | 'unset';

export interface ConsentChoices {
  analytics: ConsentChoice;
  marketing: ConsentChoice;
  noticeAcknowledged: boolean;
}

export interface ActivationConfig {
  analytics: ActivationPolicy;
  marketing: ActivationPolicy;
}

export function initialConsent(): ConsentChoices {
  return { analytics: 'unset', marketing: 'unset', noticeAcknowledged: false };
}

export function providerActive(
  enabled: boolean,
  policy: ActivationPolicy,
  choice: ConsentChoice,
): boolean {
  if (!enabled) return false;
  if (policy === 'notice-only') return true;
  return choice === 'granted';
}

/**
 * Acknowledgement of a notice is not consent. It only hides the notice.
 * Consent-required providers stay off until an explicit grant.
 */
export function acknowledgeNotice(choices: ConsentChoices): ConsentChoices {
  return { ...choices, noticeAcknowledged: true };
}

export function grantAll(choices: ConsentChoices): ConsentChoices {
  return { analytics: 'granted', marketing: 'granted', noticeAcknowledged: choices.noticeAcknowledged };
}

export function denyAll(choices: ConsentChoices): ConsentChoices {
  return { analytics: 'denied', marketing: 'denied', noticeAcknowledged: choices.noticeAcknowledged };
}

export function savePreferences(
  choices: ConsentChoices,
  config: ActivationConfig,
  analytics: boolean,
  marketing: boolean,
): ConsentChoices {
  return {
    analytics: config.analytics === 'consent-required' ? (analytics ? 'granted' : 'denied') : choices.analytics,
    marketing: config.marketing === 'consent-required' ? (marketing ? 'granted' : 'denied') : choices.marketing,
    noticeAcknowledged: choices.noticeAcknowledged,
  };
}

export type BannerMode = 'hidden' | 'notice' | 'consent';

export function bannerMode(enabledUi: boolean, config: ActivationConfig, choices: ConsentChoices): BannerMode {
  if (!enabledUi) return 'hidden';
  const analyticsNeedsChoice = config.analytics === 'consent-required' && choices.analytics === 'unset';
  const marketingNeedsChoice = config.marketing === 'consent-required' && choices.marketing === 'unset';
  if (analyticsNeedsChoice || marketingNeedsChoice) return 'consent';
  const anyNotice = config.analytics === 'notice-only' || config.marketing === 'notice-only';
  if (anyNotice && !choices.noticeAcknowledged) return 'notice';
  return 'hidden';
}

export function showConsentSettings(config: ActivationConfig): boolean {
  return config.analytics === 'consent-required' || config.marketing === 'consent-required';
}
