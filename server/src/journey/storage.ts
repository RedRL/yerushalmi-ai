import sharp from 'sharp';
import convert from 'heic-convert';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { env } from '../config/env';
import { createHash } from 'node:crypto';

export const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export async function decode(input: Buffer) {
  const options = { limitInputPixels: 50000000, failOn: 'warning' as const };
  const brand = input.toString('ascii', 4, 12);
  if (/^ftyp(heic|heix|mif1|heif)/.test(brand)) {
    input = Buffer.from(await convert({ buffer: input, format: 'JPEG', quality: 1 }));
  }
  const image = sharp(input, options);
  const { format, pages } = await image.metadata();
  if (!format || !['jpeg', 'png', 'webp'].includes(format) || (pages ?? 1) > 1) throw Error();
  const bytes = await image
    .rotate()
    .toFormat(format as 'jpeg' | 'png' | 'webp', { quality: 96 })
    .toBuffer();
  return { bytes, mime: 'image/' + format };
}
const mock = new Map<string, Buffer>();
let client: S3Client;
function bucket(key: string) {
  if (
    !env.isProduction ||
    env.storageProvider !== 'r2' ||
    !process.env.JOURNEY_PRIVATE_BUCKET ||
    process.env.PROJECT_STORAGE !== 'r2' ||
    env.nodeEnv === 'test'
  )
    throw Error();
  const accessKeyId = process.env.JOURNEY_R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.JOURNEY_R2_SECRET_ACCESS_KEY?.trim();
  if (
    !accessKeyId ||
    !secretAccessKey ||
    accessKeyId === env.r2.accessKeyId ||
    process.env.JOURNEY_PRIVATE_BUCKET === env.r2.bucketName
  )
    throw Error('Private storage required');
  client ??= new S3Client({
    region: 'auto',
    endpoint: 'https://' + env.r2.accountId + '.r2.cloudflarestorage.com',
    credentials: { accessKeyId, secretAccessKey },
  });
  if (!/^journey\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(key)) throw Error();
  return { Key: key, Bucket: process.env.JOURNEY_PRIVATE_BUCKET };
}
const local = () => !env.isProduction;
export const storage = {
  async put(key: string, bytes: Buffer, mime: string) {
    if (local()) {
      mock.set(key, bytes);
      return;
    }
    const obj = bucket(key);
    await client.send(new PutObjectCommand({ ...obj, Body: bytes, ContentType: mime }));
  },
  async remove(key: string) {
    if (local()) {
      mock.delete(key);
      return;
    }
    const obj = bucket(key);
    await client.send(new DeleteObjectCommand(obj));
  },
  async get(key: string) {
    if (local()) {
      const b = mock.get(key);
      if (!b) throw Error();
      return b;
    }
    const obj = bucket(key);
    const r = await client.send(new GetObjectCommand(obj));
    return Buffer.from(await r.Body!.transformToByteArray());
  },
};
