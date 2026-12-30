import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { db } from './db';
import { email } from './model';
import { Failure } from './failure';
import { issueLoginCode, LOGIN_CODE, verifyLoginCode } from './codes';
import { signInMail } from './mail-html';
export { Failure };

async function auth(path: string, body?: object, token?: string) {
  const base = process.env.JOURNEY_SUPABASE_URL,
    key = process.env.JOURNEY_PUBLISHABLE_KEY;
  if (
    !key ||
    !base ||
    env.nodeEnv === 'test' ||
    (!env.isProduction && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
  )
    throw new Failure(503);
  const r = await fetch(base + '/auth/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 429) throw new Failure(429);
  if (path === 'otp' && r.ok) return {};
  if (!r.ok) throw new Failure(r.status >= 500 ? 503 : 401);
  return path === 'logout' ? {} : (r.json() as Promise<Record<string, unknown>>);
}
const options = { httpOnly: true, secure: env.isProduction, sameSite: 'strict' as const, path: '/api' };
const cookie = (req: Request) => req.headers.cookie?.match(/(?:^|; *)journey=([\w.-]+)/)?.[1];
async function admin(path: string, body: object) {
  const base = process.env.JOURNEY_SUPABASE_URL,
    key = process.env.JOURNEY_SERVICE_ROLE_KEY;
  if (
    !key ||
    !base ||
    (!env.isProduction && !/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(base))
  )
    throw new Failure(503);
  const r = await fetch(base + '/auth/v1/' + path, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (r.status === 429) throw new Failure(429);
  if (!r.ok) throw new Failure(r.status === 422 ? 422 : 503);
  return r.json() as Promise<Record<string, unknown>>;
}
async function sessionFor(address: string) {
  try {
    await admin('admin/users', { email: address, email_confirm: true });
  } catch (error) {
    if (!(error instanceof Failure) || error.status !== 422) throw error;
  }
  const link = await admin('admin/generate_link', { type: 'magiclink', email: address });
  const tokenHash = z.string().min(1).parse(link.hashed_token ?? (link.properties as { hashed_token?: string } | undefined)?.hashed_token);
  return auth('verify', { type: 'magiclink', token_hash: tokenHash });
}
async function sendSignInCode(address: string, code: string, language: string) {
  if (!env.isEmailConfigured || process.env.JOURNEY_MAIL !== 'enabled') {
    if (env.isProduction) throw new Failure(503);
    return;
  }
  const mail = signInMail(code, language === 'en');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.resendApiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.emailFrom,
      to: [address],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Failure(response.status === 429 ? 429 : 503);
}
export async function login(req: Request, res: Response) {
  const address = email.parse(req.body.email);
  if (req.body.code === undefined) {
    const code = await issueLoginCode(db, address);
    await sendSignInCode(address, code, req.body.language === 'en' ? 'en' : 'he');
    return;
  }
  const token = z.string().regex(LOGIN_CODE).parse(req.body.code);
  await verifyLoginCode(db, address, token);
  const result = await sessionFor(address);
  res.cookie('journey', z.string().min(1).parse(result.access_token), {
    ...options,
    maxAge: Math.min(z.number().int().positive().parse(result.expires_in), 3600) * 1000,
  });
}
export async function logout(req: Request, res: Response) {
  const token = cookie(req);
  res.clearCookie('journey', options);
  if (token) await auth('logout', {}, token).catch(() => {});
}
export async function user(req: Request) {
  const token = cookie(req);
  if (!token) throw new Failure(401);
  const u = await auth('user', undefined, token);
  if (!u.email_confirmed_at) throw new Failure(401);
  return { id: z.string().uuid().parse(u.id), email: email.parse(u.email) };
}
