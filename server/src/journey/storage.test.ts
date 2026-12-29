import { afterEach, expect, it, vi } from 'vitest';
import { storage } from './storage';

const { create, send } = vi.hoisted(() => ({ create: vi.fn(), send: vi.fn() }));
vi.mock('../config/env', () => ({
  env: {
    isProduction: true,
    nodeEnv: 'production',
    storageProvider: 'r2',
    r2: { accountId: 'mock', bucketName: 'old-uploads', accessKeyId: 'old-id' },
  },
}));
vi.mock('@aws-sdk/client-s3', async (original) => ({
  ...(await original<typeof import('@aws-sdk/client-s3')>()),
  S3Client: class {
    constructor(config: unknown) { create(config); }
    send = send;
  },
}));

afterEach(() => vi.unstubAllEnvs());

it('uses only the dedicated credentials and private bucket for all project operations', async () => {
  const key = 'journey/' + crypto.randomUUID() + '/' + crypto.randomUUID();
  vi.stubEnv('PROJECT_STORAGE', 'r2');
  vi.stubEnv('JOURNEY_PRIVATE_BUCKET', 'private-projects');
  vi.stubEnv('JOURNEY_R2_ACCESS_KEY_ID', 'old-id');
  vi.stubEnv('JOURNEY_R2_SECRET_ACCESS_KEY', 'test-only');
  await expect(storage.remove(key)).rejects.toThrow();
  vi.stubEnv('JOURNEY_R2_ACCESS_KEY_ID', 'new-id');
  vi.stubEnv('JOURNEY_PRIVATE_BUCKET', 'old-uploads');
  await expect(storage.remove(key)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  vi.stubEnv('JOURNEY_PRIVATE_BUCKET', 'private-projects');
  await storage.put(key, Buffer.from('photo'), 'image/png');
  send.mockResolvedValueOnce({ Body: { transformToByteArray: async () => Buffer.from('photo') } });
  expect(await storage.get(key)).toEqual(Buffer.from('photo'));
  await storage.remove(key);
  expect(create.mock.calls[0][0].credentials.accessKeyId).toBe('new-id');
  expect(send).toHaveBeenCalledTimes(3);
  for (const [command] of send.mock.calls) {
    expect(command.input).toMatchObject({ Key: key, Bucket: 'private-projects' });
  }
});
