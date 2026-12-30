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
it('routes even the business notification to the pilot address during the pilot', async () => {
  vi.stubEnv('JOURNEY_DATABASE_URL', 'mock');
  vi.stubEnv('JOURNEY_MAIL', 'enabled');
  vi.stubEnv('JOURNEY_RELEASE', 'pilot');
  vi.stubEnv('JOURNEY_PILOT_EMAIL', 'pilot@example.test');
  const send = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', send);
  query.mockReset()
    .mockResolvedValueOnce({ rows: [{ id: 'test', kind: 'business', project: 'demo' }] })
    .mockResolvedValueOnce({ rows: [{ email: 'pilot@example.test', product: 'song_only', reference: '10001' }] })
    .mockResolvedValueOnce({ rows: [] });
  await drain();
  expect(JSON.parse(send.mock.calls[0][1].body).to).toEqual(['pilot@example.test']);
  expect(JSON.parse(send.mock.calls[0][1].body).subject).toBe('פנייה חדשה #10001');
  query.mockReset();
});
it('delivers a new local pilot receipt to the entered address with isolated RTL content', async () => {
  vi.stubEnv('JOURNEY_RELEASE', 'pilot');
  vi.stubEnv('JOURNEY_DATABASE_URL','mock');
  vi.stubEnv('JOURNEY_MAIL','enabled');
  vi.stubEnv('JOURNEY_PILOT_EMAIL','pilot@example.test');
  vi.stubEnv('JOURNEY_LOCAL_PILOT','a'.repeat(64)+'|2026-01-01T00:00:00Z');
  const send = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', send);
  query.mockReset().mockResolvedValueOnce({ rows: [{kind:'customer', project:'p',id:'j'}] })
    .mockResolvedValueOnce({rows:[{reference:42,language:'he',name:'<Test>',email:'other@example.test',
      experience:'clips', created_at:'2026-02-01',product:'premium',estimate:1380}]})
    .mockResolvedValueOnce({rows:[]});
  await drain();
  const mail = JSON.parse(send.mock.calls[0][1].body);
  expect(mail.to).toEqual(['other@example.test']);
  expect(mail.html).toContain('dir="rtl"');
  expect(mail.html).toContain('&lt;Test&gt;');
  expect(mail.html).toContain('http://localhost:4222/clips/projects');
  expect(mail.html).not.toMatch(/<Test>|production\/|x-local-pilot/);
});
it('keeps failed mail queued and retries with the same key and a login URL without secrets', async () => {
  vi.stubEnv('JOURNEY_DATABASE_URL', 'mock');
  vi.stubEnv('JOURNEY_MAIL', 'enabled');
  vi.stubEnv('JOURNEY_RELEASE', 'public');
  const send = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
  vi.stubGlobal('fetch', send);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const job = { kind: 'customer', id: 'mail-id', project: 'private-project' };
  const project = {
    product: 'premium',
    language: 'en',
    reference: '10001',
    name: 'Demo',
    email: 'demo@example.test',
    experience: 'weddings',
    estimate: 1380,
  };
  for (let i = 0; i < 2; i++) {
    query
      .mockResolvedValueOnce({ rows: [job] })
      .mockResolvedValueOnce({ rows: [project] })
      .mockResolvedValueOnce({ rows: [] });
  }
  await drain();
  expect(query).toHaveBeenCalledTimes(3);
  await drain();
  expect(query).toHaveBeenLastCalledWith('delete from journey.jobs where id=$1', ['mail-id']);
  for (const [, request] of send.mock.calls) {
    expect(request.headers['Idempotency-Key']).toEqual(job.id);
    const mail = JSON.parse(request.body);
    expect(mail.to).toEqual([project.email]);
    expect(mail.html).toContain('lang="en" dir="ltr"');
    expect(mail.html).not.toContain('localhost');
    expect(mail.text).toContain('https://example.test/weddings/projects');
    expect(mail.text).toContain('Price ₪1380');
    expect(mail.text).toContain('35–45');
    expect(mail.text).toContain('Minimum 30');
    expect(mail.text).toContain('Maximum 50');
    expect(mail.text).not.toContain(job.project);
    expect(mail.text).not.toContain('private@example.test');
  }
});
it('strips control characters from customer and questionnaire text in mail', async () => {
  vi.stubEnv('JOURNEY_DATABASE_URL', 'mock');
  vi.stubEnv('JOURNEY_MAIL', 'enabled');
  vi.stubEnv('JOURNEY_RELEASE', 'public');
  const send = vi.fn().mockResolvedValue({ ok: true });
  vi.stubGlobal('fetch', send);
  vi.stubEnv('STAFF_ACCESS_ISSUER', 'https://test.cloudflareaccess.com');
  vi.stubEnv('STAFF_ORIGIN', 'https://staff.example.test');
  vi.stubEnv('STAFF_ACCESS_AUD', 'aud');
  vi.stubEnv('STAFF_EMAIL', 'staff@example.test');
  const job = { kind: 'ready', id: 'mail-ready', project: 'private-project' };
  const project = {
    product: 'premium',
    language: 'he',
    reference: '10002',
    name: 'Demo\u0007Name',
    phone: '050\u0000123',
    email: 'demo@example.test',
    experience: 'clips',
    occasion: 'birthday\u0001',
    description: 'Hello\u0008world',
    estimate: 1380,
  };
  query.mockImplementation(async (sql: string) => {
    if (sql.includes('update journey.jobs')) return { rows: [job] };
    if (sql.includes('from journey.projects')) return { rows: [project] };
    if (sql.includes('from journey.details d'))
      return { rows: [{ filename: 'pic\u0007.jpg', id: 'photo-1' }] };
    if (sql.includes('from journey.details'))
      return { rows: [{ data: { story: 'Story\u0007line', genres: ['pop'] } }] };
    if (sql.includes('count(*)')) return { rows: [{ n: 1 }] };
    return { rows: [] };
  });
  await drain();
  expect(send).toHaveBeenCalled();
  const mail = JSON.parse(send.mock.calls[0][1].body);
  expect(mail.text).toContain('https://staff.example.test/api/production/private-project.zip');
  expect(mail.text).toContain('DemoName');
  expect(mail.text).toContain('050123');
  expect(mail.text).toContain('יום הולדת');
  expect(mail.html).toContain('https://staff.example.test/api/production/private-project.zip');
  expect(mail.html).toContain('Storyline');
  expect(mail.reply_to).toBe(project.email);
  expect(mail.text).toContain('Helloworld');
  expect(mail.text).toContain('Storyline');
  expect(mail.text).toContain('pic.jpg');
  expect(mail.text).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/);
});

it('sends a separate locked-project receipt without the staff link or an invitation to upload', async () => {
  vi.stubEnv('JOURNEY_RELEASE', 'public');
  vi.stubEnv('JOURNEY_MAIL', 'enabled');
  vi.stubEnv('JOURNEY_DATABASE_URL', 'mock');
  const send = vi.fn().mockResolvedValue(Response.json({}));
  vi.stubGlobal('fetch', send);
  query
    .mockReset()
    .mockResolvedValueOnce({ rows: [{ id: 'receipt', kind: 'submitted', project: 'id' }] })
    .mockResolvedValueOnce({
      rows: [
        {
          id: 'id',
          name: 'Demo',
          email: 'demo@example.test',
          language: 'en',
          reference: 42,
          experience: 'clips',
          product: 'premium',
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] });
  await drain();
  const mail = JSON.parse(send.mock.calls[0][1].body);
  expect(mail.to).toEqual(['demo@example.test']);
  expect(mail.text).toContain('Editing is now locked');
  expect(mail.text).not.toMatch(/Invite friends|production\/|Recommended photo/);
  expect(mail.html).not.toMatch(/invite friends|production\/|How many photos/);
});
