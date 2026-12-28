// Local-only entry point, excluded from the production TypeScript build.
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pool, PoolClient } from 'pg';
import express, { type Request } from 'express';
import cors from 'cors';

async function main() {
  if (process.env.NODE_ENV === 'production') throw Error('Development only');
  const origin = 'http://localhost:4220';
  Object.assign(process.env, {
    NODE_ENV: 'development', CLIENT_ORIGIN: origin, STORAGE_PROVIDER: 'mock',
    JOURNEY_DATABASE_URL: '', JOURNEY_SUPABASE_URL: '', JOURNEY_PUBLISHABLE_KEY: '',
    JOURNEY_MAIL: 'disabled', RESEND_API_KEY: '', PROJECT_STORAGE: 'mock',
  });
  const { createJourney } = await import('../src/journey/router');
  const { Failure } = await import('../src/journey/auth');
  const { email } = await import('../src/journey/model');
  const { storage } = await import('../src/journey/storage');
  const { healthRouter } = await import('../src/routes/health.routes');
  const { errorHandler } = await import('../src/middleware/error-handler');
  const sql = new PGlite();
  await sql.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key default gen_random_uuid(), email text unique);');
  await sql.exec(readFileSync('migrations/001_projects.sql', 'utf8'));
  await sql.exec(readFileSync('migrations/004_submission_receipt.sql', 'utf8'));
  function adapter(connection: PGlite | Transaction) {
    return {
      async query(statement: string, args?: unknown[]) {
        const r = await connection.query(statement, args);
        return { ...r, rowCount: r.affectedRows || r.rows.length };
      },
    };
  }
  const codes = new Map<string, { code: string; expires: number }>();
  const sessions = new Map<string, { id: string; email: string }>();
  const cookie = (req: Request) => req.headers.cookie?.match(/(?:^|; *)demoSession=([\w-]+)/)?.[1] ?? '';
  const routes = createJourney({
    db: adapter(sql) as unknown as Pool,
    transaction: fn => sql.transaction(tx => fn(adapter(tx) as unknown as PoolClient)),
    async drain() {
      const { rows } = await sql.query<{ id: string; kind: string; object_key: string }>(
        `update journey.jobs set due=now()+interval '5 minutes', attempts=attempts+1 where id in
 (select id from journey.jobs where due<=now() and attempts<12 and kind='delete' order by due limit 8) returning *`,
      );
      for (const job of rows) {
        try {
          await storage.remove(job.object_key);
          await sql.query('delete from journey.jobs where id=$1', [job.id]);
        } catch {
          console.error('Project cleanup pending retry');
        }
      }
    },
    async login(req, res) {
      const address = email.parse(req.body.email);
      if (req.body.code === undefined) {
        const code = String(randomInt(100000, 1000000));
        codes.set(address, { code, expires: Date.now() + 600000 });
        res.json({ demoCode: code });
        return;
      }
      const challenge = codes.get(address);
      if (!challenge || challenge.code !== req.body.code || challenge.expires < Date.now()) throw new Failure(401);
      codes.delete(address);
      const result = await sql.query<{ id: string; email: string }>(
        'insert into auth.users(email) values($1) on conflict(email) do update set email=excluded.email returning id,email',
        [address],
      );
      const key = randomUUID();
      sessions.set(key, result.rows[0]);
      res.cookie('demoSession', key, { httpOnly: true, sameSite: 'strict', path: '/api' });
    },
    async user(req) {
      const account = sessions.get(cookie(req));
      if (!account) throw new Failure(401);
      return account;
    },
    async logout(req, res) {
      sessions.delete(cookie(req));
      res.clearCookie('demoSession', { path: '/api' });
    },
  });
  const app = express();
  app.use(cors({ origin, credentials: true }), express.json({ limit: '1mb' }));
  const { contactMessageSchema } = await import('../src/schemas/contact.schema');
  app.post('/api/contact-messages', (req, res) => {
    if (req.get('origin') !== origin || !contactMessageSchema.safeParse(req.body).success) {
      res.sendStatus(400);
      return;
    }
    res.json({ success: true, data: { messageId: randomUUID(), email: { delivered: false, provider: 'dev-log' } } });
  });
  app.use('/api', healthRouter, routes);
  app.use(errorHandler);
  app.listen(44221, '127.0.0.1', () => console.log('Local demo ready on localhost:44221'));
}
void main();
