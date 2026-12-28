import { createApp } from './app';
import { drain } from './journey/jobs';
import { env } from './config/env';
import { logger } from './utils/logger';

const app = createApp();
setInterval(drain, 60000).unref();

app.listen(env.port, () => {
  logger.info('YERUSHALMI.AI API server started', {
    port: env.port,
    nodeEnv: env.nodeEnv,
    clientOrigins: env.clientOrigins,
    storageProvider: env.storageProvider,
    emailConfigured: env.isEmailConfigured,
  });
});
