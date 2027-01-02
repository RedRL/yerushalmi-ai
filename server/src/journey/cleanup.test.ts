import { afterEach, expect, it, vi } from 'vitest';
import { storage } from './storage';
import { retentionPlan } from './retention';

afterEach(() => {
  vi.unstubAllEnvs();
});

it('keeps automatic customer retention disabled until explicitly approved', () => {
  vi.stubEnv('JOURNEY_RETENTION', '');
  expect(retentionPlan()).toMatchObject({
    enabled: false,
    action: 'disabled',
    notifyBeforeDeletion: true,
    deletesExistingProjects: false,
    deletesCompletedMaterials: false,
  });
});

it('deletes a synthetic private object and leaves unrelated objects untouched', async () => {
  const keep = 'journey/11111111-1111-4111-8111-111111111111/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const gone = 'journey/11111111-1111-4111-8111-111111111111/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await storage.put(keep, Buffer.from('keep'), 'image/jpeg');
  await storage.put(gone, Buffer.from('gone'), 'image/jpeg');
  await storage.remove(gone);
  await expect(storage.get(gone)).rejects.toThrow();
  expect(await storage.get(keep)).toEqual(Buffer.from('keep'));
  await storage.remove(keep);
});
