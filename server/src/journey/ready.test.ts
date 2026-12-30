import { afterEach, expect, it, vi } from 'vitest';
import { env } from '../config/env';
import { assertJourneyReady } from './ready';

afterEach(() => {
  vi.unstubAllEnvs();
});

it('refuses production startup without journey secrets or https origins', () => {
  const previous = {
    nodeEnv: env.nodeEnv,
    isProduction: env.isProduction,
    origins: env.clientOrigins,
  };
  env.nodeEnv = 'production';
  env.isProduction = true;
  env.clientOrigins = ['https://yerushalmi.ai'];
  vi.stubEnv('JOURNEY_DATABASE_URL', '');
  vi.stubEnv('JOURNEY_SUPABASE_URL', 'https://example.supabase.co');
  vi.stubEnv('JOURNEY_PUBLISHABLE_KEY', 'publishable');
  vi.stubEnv('JOURNEY_SERVICE_ROLE_KEY', 'service-role');
  vi.stubEnv('JOURNEY_LINK_SECRET', 'short');
  try {
    expect(() => assertJourneyReady()).toThrow(/JOURNEY_DATABASE_URL/);
    vi.stubEnv('JOURNEY_DATABASE_URL', 'postgres://localhost/db');
    expect(() => assertJourneyReady()).toThrow(/JOURNEY_LINK_SECRET/);
    vi.stubEnv('JOURNEY_LINK_SECRET', 'x'.repeat(32));
    env.clientOrigins = ['http://localhost:4200'];
    expect(() => assertJourneyReady()).toThrow(/CLIENT_ORIGIN/);
    env.clientOrigins = ['https://yerushalmi.ai'];
    expect(() => assertJourneyReady()).not.toThrow();
    vi.stubEnv('JOURNEY_RELEASE', 'public');
    vi.stubEnv('JOURNEY_MAIL', 'disabled');
    expect(() => assertJourneyReady()).toThrow(/JOURNEY_MAIL/);
    vi.stubEnv('JOURNEY_RELEASE', 'pilot');
    vi.stubEnv('JOURNEY_PILOT_EMAIL', '');
    expect(() => assertJourneyReady()).toThrow(/JOURNEY_PILOT_EMAIL/);
    vi.stubEnv('PROJECT_STORAGE', 'r2');
    vi.stubEnv('JOURNEY_PRIVATE_BUCKET', env.r2.bucketName);
    vi.stubEnv('JOURNEY_R2_ACCESS_KEY_ID', env.r2.accessKeyId);
    vi.stubEnv('JOURNEY_R2_SECRET_ACCESS_KEY', '');
    expect(() => assertJourneyReady()).toThrow(
      /JOURNEY_PRIVATE_BUCKET.*JOURNEY_R2_ACCESS_KEY_ID.*JOURNEY_R2_SECRET_ACCESS_KEY/,
    );
  } finally {
    env.nodeEnv = previous.nodeEnv;
    env.isProduction = previous.isProduction;
    env.clientOrigins = previous.origins;
  }
});
