import { db } from './journey/db';
import { probe } from './journey/probe';
import { createApp } from './app';
import { drain } from './journey/jobs';
import { assertJourneyReady } from './journey/ready';
import { env } from './config/env';
import { logger } from './utils/logger';

assertJourneyReady();
async function start() {
  if (env.isProduction && ['pilot', 'public'].includes(process.env.JOURNEY_RELEASE ?? ''))
    await probe(db);
  const app = createApp();
  setInterval(drain, 60000).unref();

  app.listen(env.port, () => {
    // Process overdue work immediately after a cold start.
    void drain();
    logger.info('YERUSHALMI.AI API server started', {
      port: env.port,
      nodeEnv: env.nodeEnv,
      clientOrigins: env.clientOrigins,
      storageProvider: env.storageProvider,
      emailConfigured: env.isEmailConfigured,
    });
  });
}
start().catch(async () => {
  console.error('Journey startup failed. Check database connectivity and grants.');
  process.exitCode = 1;
  await db.end();
});
