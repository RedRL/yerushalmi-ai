import { createHash, timingSafeEqual } from 'node:crypto';

// Render stores only the verifier and the start of the test window.
export function localPilot() {
  const [digest, since] = (process.env.JOURNEY_LOCAL_PILOT ?? '').split('|');
  if (!/^[a-f0-9]{64}$/.test(digest) || !Number.isFinite(Date.parse(since))) return;
  return {
    since,
    accepts(key?: string) {
      return !!key && /^[a-f0-9]{64}$/.test(key) &&
        timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(digest, 'hex'));
    },
  };
}
