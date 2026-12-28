import type { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { email } from './model';
export class Failure extends Error {
  constructor(readonly status: number) {
    super();
  }
}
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
export async function login(req: Request, res: Response) {
  const address = email.parse(req.body.email);
  if (req.body.code === undefined) {
    await auth('otp', { email: address, create_user: true });
    return;
  }
  const token = z
    .string()
    .regex(/^\d{6,10}$/)
    .parse(req.body.code);
  const result = await auth('verify', { email: address, token, type: 'email' });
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
