import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { Failure } from './failure';

const CODE = /^\d{4}$/;
const RESEND_MS = 30_000;
const MAX_TRIES = 5;

type Queryable = {
  query: (statement: string, args?: unknown[]) => Promise<{ rows: any[] }>;
};

function secret() {
  const value = process.env.JOURNEY_LINK_SECRET?.trim() ?? '';
  if (Buffer.byteLength(value) >= 32) return value;
  if (env.isProduction) throw new Failure(503);
  return 'local-development-login-code-secret';
}

function key() {
  return createHash('sha256').update(secret()).digest();
}

function digest(email: string, code: string) {
  return createHash('sha256').update(secret() + ':' + email + ':' + code).digest('hex');
}

function seal(code: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  const encrypted = Buffer.concat([cipher.update(code, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}

function open(sealed: string) {
  const bytes = Buffer.from(sealed, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key(), bytes.subarray(0, 12));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
}

function same(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function newLoginCode() {
  return String(randomInt(0, 10000)).padStart(4, '0');
}

export async function issueLoginCode(db: Queryable, email: string, { force = false } = {}) {
  const previous = (
    await db.query('select sent_at from journey.login_codes where email=$1', [email])
  ).rows[0];
  if (!force && previous && Date.now() - new Date(String(previous.sent_at)).getTime() < RESEND_MS)
    throw new Failure(429);
  const code = newLoginCode();
  await db.query(
    `insert into journey.login_codes(email,digest,sealed,expires,sent_at,tries)
     values($1,$2,$3,now() + interval '24 hours',$4,0)
     on conflict(email) do update set digest=excluded.digest, sealed=excluded.sealed,
       expires=excluded.expires, sent_at=excluded.sent_at, tries=0`,
    [email, digest(email, code), seal(code), new Date()],
  );
  return code;
}

export async function currentLoginCode(db: Queryable, email: string) {
  const row = (
    await db.query(
      'select sealed, expires from journey.login_codes where email=$1',
      [email],
    )
  ).rows[0];
  if (!row || new Date(String(row.expires)).getTime() < Date.now()) return '';
  try {
    const code = open(String(row.sealed));
    return CODE.test(code) ? code : '';
  } catch {
    return '';
  }
}

export async function verifyLoginCode(db: Queryable, email: string, code: string) {
  if (!CODE.test(code)) throw new Failure(401);
  const row = (
    await db.query(
      'select digest, expires, tries from journey.login_codes where email=$1',
      [email],
    )
  ).rows[0];
  if (!row || new Date(String(row.expires)).getTime() < Date.now() || Number(row.tries) >= MAX_TRIES)
    throw new Failure(401);
  if (!same(String(row.digest), digest(email, code))) {
    await db.query('update journey.login_codes set tries=tries+1 where email=$1', [email]);
    throw new Failure(401);
  }
  await db.query('delete from journey.login_codes where email=$1', [email]);
}

export { CODE as LOGIN_CODE };
