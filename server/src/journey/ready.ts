import { staffConfig } from './production';
import { env } from '../config/env';

const REQUIRED = [
  'JOURNEY_DATABASE_URL',
  'JOURNEY_SUPABASE_URL',
  'JOURNEY_PUBLISHABLE_KEY',
  'JOURNEY_SERVICE_ROLE_KEY',
  'JOURNEY_LINK_SECRET',
] as const;

/** Fail fast in production when the lead-first flow cannot run safely. */
export function assertJourneyReady() {
  if (!env.isProduction) return;
  const missing: string[] = REQUIRED.filter((key) => !process.env[key]?.trim());
  if (!['off', 'pilot', 'public'].includes(process.env.JOURNEY_RELEASE ?? 'off'))
    missing.push('JOURNEY_RELEASE');
  const base = process.env.JOURNEY_SUPABASE_URL;
  if (
    base &&
    (!URL.canParse(base) || new URL(base).protocol !== 'https:' || new URL(base).origin !== base)
  )
    missing.push('JOURNEY_SUPABASE_URL');
  const secret = process.env.JOURNEY_LINK_SECRET ?? '';
  if (Buffer.byteLength(secret) < 32 && !missing.includes('JOURNEY_LINK_SECRET'))
    missing.push('JOURNEY_LINK_SECRET');
  if (
    !env.clientOrigins.length ||
    env.clientOrigins.some(
      (origin) =>
        !URL.canParse(origin) ||
        new URL(origin).protocol !== 'https:' ||
        new URL(origin).origin !== origin,
    )
  )
    missing.push('CLIENT_ORIGIN');
  if (process.env.JOURNEY_MAIL === 'enabled' && (!staffConfig() || !env.isEmailConfigured))
    missing.push('STAFF_ORIGIN / Access / mail');
  if (process.env.PROJECT_STORAGE === 'r2' && env.storageProvider !== 'r2')
    missing.push('STORAGE_PROVIDER');
  if (process.env.PROJECT_STORAGE === 'r2') {
    const bucket = process.env.JOURNEY_PRIVATE_BUCKET?.trim();
    const key = process.env.JOURNEY_R2_ACCESS_KEY_ID?.trim();
    if (!bucket || bucket === env.r2.bucketName) missing.push('JOURNEY_PRIVATE_BUCKET');
    if (!key || key === env.r2.accessKeyId) missing.push('JOURNEY_R2_ACCESS_KEY_ID');
    if (!process.env.JOURNEY_R2_SECRET_ACCESS_KEY?.trim()) missing.push('JOURNEY_R2_SECRET_ACCESS_KEY');
  }
  if (process.env.JOURNEY_RELEASE === 'pilot' && !process.env.JOURNEY_PILOT_EMAIL?.includes('@'))
    missing.push('JOURNEY_PILOT_EMAIL');
  if (
    process.env.JOURNEY_RELEASE === 'public' &&
    (process.env.PROJECT_STORAGE !== 'r2' || process.env.JOURNEY_MAIL !== 'enabled')
  )
    missing.push('PROJECT_STORAGE / JOURNEY_MAIL');
  if (missing.length) throw Error('Missing production journey settings: ' + missing.join(', '));
}
