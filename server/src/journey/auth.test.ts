import { afterEach, expect, it, vi } from 'vitest';
import { login, logout, user } from './auth';
import { env } from '../config/env';
import type { Request, Response } from 'express';

vi.mock('./db', () => ({
  db: {
    query: vi.fn(async (statement: string) => {
      if (statement.includes('select digest'))
        return { rows: [{ digest: 'nope', expires: new Date(Date.now() + 60000), tries: 0 }] };
      return { rows: [] };
    }),
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it('accepts only a four-digit code and clears the session cookie on logout', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.stubEnv('JOURNEY_PUBLISHABLE_KEY', 'local-test');
  vi.stubEnv('JOURNEY_SUPABASE_URL', 'http://localhost:54321');
  const previous = env.nodeEnv;
  env.nodeEnv = 'development';
  try {
    const req = { headers: {}, body: { email: 'demo@example.test' } } as Request;
    const res = { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response;
    await login(req, res);
    expect(res.cookie).not.toHaveBeenCalled();
    req.body.code = '123456';
    await expect(login(req, res)).rejects.toThrow();
    expect(res.cookie).not.toHaveBeenCalled();
    req.headers.cookie = 'journey=sample';
    fetch.mockResolvedValueOnce(Response.json({ email: 'demo@example.test' }));
    await expect(user(req)).rejects.toMatchObject({ status: 401 });
    fetch.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    await expect(user(req)).rejects.toMatchObject({ status: 401 });
    fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await logout(req, res);
    expect(res.clearCookie).toHaveBeenCalled();
  } finally {
    env.nodeEnv = previous;
  }
});
