import { probe } from '../journey/probe';
import { db } from '../journey/db';
import { Router } from 'express';
import { getHealth } from '../controllers/health.controller';

export const healthRouter = Router();

healthRouter.get('/health', getHealth);
let checking: Promise<void> | undefined;
healthRouter.get('/ready', async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    checking ??= probe(db).finally(() => {
      checking = undefined;
    });
    await checking;
    res.sendStatus(200);
  } catch {
    res.sendStatus(503);
  }
});
