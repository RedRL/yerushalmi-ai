import { afterEach, expect, it, vi } from 'vitest';
import { login, logout, user } from './auth';
import { env } from '../config/env';
import type { Request, Response } from 'express';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it('does not grant a session for an OTP request or a wrong code, verifies email and clears cookie', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.stubEnv('JOURNEY_PUBLISHABLE_KEY', 'local-test');
  vi.stubEnv('JOURNEY_SUPABASE_URL', 'http://localhost:54321');
  const previous = env.nodeEnv;
  env.nodeEnv = 'development';
  try {
    const req = { headers: {}, body: { email: 'demo@example.test' } } as Request;
    const res = { cookie: vi.fn(), clearCookie: vi.fn() } as unknown as Response;
    fetch.mockResolvedValueOnce(new Response('{}', { status: 422 }));
    await expect(login(req, res)).rejects.toMatchObject({ status: 401 });
    expect(res.cookie).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await login(req, res);
    expect(res.cookie).not.toHaveBeenCalled();
    req.body.code = '123456';
    fetch.mockResolvedValueOnce(new Response('{}', { status: 403 }));
    await expect(login(req, res)).rejects.toMatchObject({ status: 401 });
    fetch.mockResolvedValueOnce(Response.json({access_token:'',expires_in:60}));
    await expect(login(req,res)).rejects.toThrow();
    expect(res.cookie).not.toHaveBeenCalled();
    fetch.mockResolvedValueOnce(Response.json({ access_token: 'sample', expires_in: 3600 }));
    await login(req, res);
    expect(res.cookie).toHaveBeenCalledWith(
      'journey',
      'sample',
      expect.objectContaining({ httpOnly: true, sameSite: 'strict' }),
    );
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
