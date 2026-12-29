import { expect, it, vi, afterEach } from 'vitest';
import { generateKeyPair, SignJWT } from 'jose';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { production } from './production';
import { storage, digest } from './storage';

const { query, resolveKey } = vi.hoisted(() => ({ query: vi.fn(), resolveKey: vi.fn() }));
vi.mock('./db', () => ({ db: { query } }));
vi.mock('jose', async (original) => ({
  ...(await original<typeof import('jose')>()),
  createRemoteJWKSet: () => resolveKey,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it('requires signed staff identity, rejects drafts and streams the chosen order without trusting filenames', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  resolveKey.mockResolvedValue(publicKey);
  const issuer = 'https://test.cloudflareaccess.com';
  vi.stubEnv('STAFF_ACCESS_ISSUER', issuer);
  vi.stubEnv('STAFF_ORIGIN', 'https://127.0.0.1');
  vi.stubEnv('STAFF_ACCESS_AUD', 'production');
  vi.stubEnv('STAFF_EMAIL', 'staff@example.test');
  const sign = (email: string, aud = 'production') =>
    new SignJWT({ email })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuer(issuer)
      .setSubject('operator')
      .setAudience(aud)
      .setExpirationTime('2m')
      .sign(privateKey);
  const id = randomUUID();
  const server = express().use(production).listen(0, '127.0.0.1');
  try {
    await new Promise<void>((r) => server.once('listening', r));
    const get = (token = '') =>
      fetch(
        'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/production/' + id + '.zip',
        { headers: { 'Cf-Access-Jwt-Assertion': token } },
      );
    expect((await get()).status).toBe(403);
    expect((await get(await sign('other@example.test'))).status).toBe(403);
    expect((await get(await sign('staff@example.test', 'other'))).status).toBe(403);
    expect(query).not.toHaveBeenCalled();
    const jwt = await sign('staff@example.test');
    query.mockResolvedValueOnce({ rows: [] });
    expect((await get(jwt)).status).toBe(404);
    expect(query.mock.calls[0][0]).toContain("p.status in ('ready','production','delivered')");
    const photos = await Promise.all(
      ['unsorted', 'first'].map(async (label) => {
        const photo = randomUUID(),
          key = 'journey/' + id + '/' + photo,
          bytes = Buffer.from(label + '-content');
        await storage.put(key, bytes, 'image/png');
        return {
          id: photo,
          object_key: key,
          digest: digest(bytes),
          mime: 'image/png',
          filename: '../' + label + '.png',
          shared: true,
          contributor: '=demo',
          note: 'family',
        };
      }),
    );
    query
      .mockResolvedValueOnce({
        rows: [{ reference: 102, data: { photoOrder: [photos[1].id], song: 'song text' } }],
      })
      .mockResolvedValueOnce({ rows: photos });
    const response = await get(jwt);
    expect(response.status).toBe(200);
    const zip = Buffer.from(await response.arrayBuffer());
    expect(zip.readUInt32LE(zip.length - 22)).toBe(0x06054b50);
    expect(zip.readUInt16LE(zip.length - 12)).toBe(5);
    const content = zip.toString();
    expect(content).toContain('Questionnaire.txt');
    expect(content).toContain('song text');
    expect(content).toContain('Photo-Order.csv');
    expect(content).toContain('"Photos/Order-001-of-001.png","1","../first.png","\'=demo"');
    expect(content).toContain('"Photos/Unordered-001.png","","../unsorted.png","\'=demo"');
    expect(content.indexOf('first-content')).toBeLessThan(content.indexOf('unsorted-content'));
  } finally {
    server.close();
  }
}, 15000);
