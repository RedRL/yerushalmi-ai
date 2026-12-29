// Local-only entry point, excluded from the production TypeScript build.
// `--mail` runs the production-like local pilot: real email delivery, local data.
import { PGlite, type Transaction } from '@electric-sql/pglite';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Pool, PoolClient } from 'pg';
import express, { type Request } from 'express';
import cors from 'cors';
import { config as loadDotenv } from 'dotenv';

async function main() {
  if (process.env.NODE_ENV === 'production') throw Error('Development only');
  const mail = process.argv.includes('--mail');
  const origin = mail ? 'http://localhost:4221' : 'http://localhost:4220';
  const port = mail ? 44222 : 44221;
  if (mail) loadDotenv();
  Object.assign(process.env, {
    NODE_ENV: 'development', CLIENT_ORIGIN: origin, STORAGE_PROVIDER: 'mock',
    JOURNEY_DATABASE_URL: '', JOURNEY_SUPABASE_URL: '', JOURNEY_PUBLISHABLE_KEY: '',
    JOURNEY_RELEASE: 'off', JOURNEY_LOCAL_PILOT: '', PROJECT_STORAGE: 'mock',
    ...(mail ? { JOURNEY_MAIL: 'enabled' } : { JOURNEY_MAIL: 'disabled', RESEND_API_KEY: '' }),
  });
  const { env } = await import('../src/config/env');
  if (mail && !env.isEmailConfigured) throw Error('Set RESEND_API_KEY, CONTACT_EMAIL and EMAIL_FROM in server/.env');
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
  const db = adapter(sql) as unknown as Pool;

  async function send(message: Record<string, unknown>) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + env.resendApiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.emailFrom, ...message }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error('Resend rejected local message', { status: response.status });
      throw new Failure(response.status === 429 ? 429 : 503);
    }
  }

  const archiveOrigin = 'http://localhost:' + port;
  const deliver = mail
    ? (await import('../src/journey/jobs')).localDrain({ db, archiveOrigin })
    : undefined;
  if (deliver) setInterval(() => void deliver(), 60000).unref();
  const otp = mail ? readFileSync('../supabase/otp.html', 'utf8') : '';

  const codes = new Map<string, { code: string; expires: number; sent: number; tries: number }>();
  const sessions = new Map<string, { id: string; email: string; expires: number }>();
  const sessionName = mail ? 'localPilotSession' : 'demoSession';
  const cookie = (req: Request) =>
    req.headers.cookie?.match(new RegExp('(?:^|; *)' + sessionName + '=([\\w-]+)'))?.[1] ?? '';
  const routes = createJourney({
    db,
    transaction: fn => sql.transaction(tx => fn(adapter(tx) as unknown as PoolClient)),
    drain: deliver ?? (async () => {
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
    }),
    async login(req, res) {
      const address = email.parse(req.body.email);
      if (req.body.code === undefined) {
        if (mail) {
          const previous = codes.get(address);
          if (previous && Date.now() - previous.sent < 30000) throw new Failure(429);
          const code = String(randomInt(10000000, 100000000));
          await send({
            to: [address],
            subject: 'קוד כניסה / Sign-in code',
            html: otp.replace('{{ .Token }}', code),
            text: '\u200Fקוד הכניסה לאזור האישי: ' + code + '\nYour sign-in code: ' + code,
          });
          codes.set(address, { code, expires: Date.now() + 600000, sent: Date.now(), tries: 0 });
          console.info('Local sign-in code sent');
          return;
        }
        const code = String(randomInt(100000, 1000000));
        codes.set(address, { code, expires: Date.now() + 600000, sent: Date.now(), tries: 0 });
        res.json({ demoCode: code });
        return;
      }
      const challenge = codes.get(address);
      if (!challenge || challenge.expires < Date.now() || challenge.tries >= 5) throw new Failure(401);
      if (challenge.code !== req.body.code) {
        challenge.tries++;
        throw new Failure(401);
      }
      codes.delete(address);
      const result = await sql.query<{ id: string; email: string }>(
        'insert into auth.users(email) values($1) on conflict(email) do update set email=excluded.email returning id,email',
        [address],
      );
      const key = randomUUID();
      sessions.set(key, { ...result.rows[0], expires: Date.now() + 3600000 });
      res.cookie(sessionName, key, { httpOnly: true, sameSite: 'strict', path: '/api', ...(mail ? { maxAge: 3600000 } : {}) });
    },
    async user(req) {
      const account = sessions.get(cookie(req));
      if (!account || (mail && account.expires < Date.now())) throw new Failure(401);
      return { id: account.id, email: account.email };
    },
    async logout(req, res) {
      sessions.delete(cookie(req));
      res.clearCookie(sessionName, { path: '/api' });
    },
  });
  const app = express();
  app.use(cors({ origin, credentials: true, maxAge: 7200 }), express.json({ limit: '1mb' }));
  const { contactMessageSchema } = await import('../src/schemas/contact.schema');
  app.post('/api/contact-messages', async (req, res) => {
    const parsed = contactMessageSchema.safeParse(req.body);
    if (req.get('origin') !== origin || !parsed.success) {
      res.sendStatus(400);
      return;
    }
    if (mail) {
      const { buildContactEmailHtml } = await import('../src/services/contact-email-template');
      try {
        await send({
          to: [env.contactEmail],
          reply_to: parsed.data.email,
          subject: `הודעה חדשה מ-${parsed.data.name} | YERUSHALMI.AI`,
          html: buildContactEmailHtml(parsed.data, new Date()),
        });
      } catch {
        res.sendStatus(503);
        return;
      }
    }
    res.json({
      success: true,
      data: { messageId: randomUUID(), email: mail ? { delivered: true, provider: 'resend' } : { delivered: false, provider: 'dev-log' } },
    });
  });
  if (mail) {
    const { sendArchive } = await import('../src/journey/production');
    app.get('/api/production/:id.zip', async (req, res) => {
      res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
      if (!['localhost', '127.0.0.1'].includes(req.hostname) || !/^[0-9a-f-]{36}$/i.test(req.params.id)) {
        res.sendStatus(403);
        return;
      }
      await sendArchive(db, req.params.id, res);
    });
  }
  app.use('/api', healthRouter, routes);
  app.use(errorHandler);
  app.listen(port, '127.0.0.1', () =>
    console.log(mail ? `Local pilot with email delivery ready on localhost:${port}` : 'Local demo ready on localhost:44221'),
  );
}
void main();
