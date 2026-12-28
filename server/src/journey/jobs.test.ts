import { afterEach, expect, it, vi } from 'vitest';
import { drain } from './jobs';

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('./db', () => ({ db: { query } }));
vi.mock('./storage', () => ({ storage: { remove: vi.fn() } }));
vi.mock('../config/env', () => ({
  env: {
    isProduction: true,
    isEmailConfigured: true,
    clientOrigins: ['https://example.test'],
    emailFrom: 'test@example.test',
    contactEmail: 'private@example.test',
    resendApiKey: 'mock',
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
it('keeps failed mail queued and retries with the same key and a login URL without secrets', async () => {
  vi.stubEnv('JOURNEY_DATABASE_URL', 'mock');
  vi.stubEnv('JOURNEY_MAIL', 'enabled');
  const send = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  vi.stubGlobal('fetch', send);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const job = { kind: 'customer', id: 'mail-id', project: 'private-project' };
  const project = {
    product: 'premium', language: 'en', reference: '10001', name: 'Demo',
    email: 'demo@example.test', experience: 'weddings', estimate: 1380,
  };
  for (let i = 0; i < 2; i++) {
    query.mockResolvedValueOnce({ rows: [job] }).mockResolvedValueOnce({ rows: [project] });
  }
  await drain();
  expect(query).toHaveBeenCalledTimes(2);
  await drain();
  expect(query).toHaveBeenLastCalledWith('delete from journey.jobs where id=$1', ['mail-id']);
  for (const [, request] of send.mock.calls) {
    expect(request.headers['Idempotency-Key']).toEqual(job.id);
    const mail = JSON.parse(request.body);
    expect(mail.to).toEqual([project.email]);
    expect(mail.text).toContain('https://example.test/weddings/projects');
    expect(mail.text).toContain('Price ₪1380');
    expect(mail.text).toContain('35–45');
    expect(mail.text).toContain('Minimum 30');
    expect(mail.text).toContain('Maximum 50');
    expect(mail.text).not.toContain(job.project);
    expect(mail.text).not.toContain('private@example.test');
  }
});
