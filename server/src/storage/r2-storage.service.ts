import { randomUUID } from 'node:crypto';
import { PassThrough, type Readable } from 'node:stream';
import { ZipArchive } from 'archiver';
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { maxUploadBytesForKind } from '../upload/upload-requirements';
import { NotFoundError, ValidationError } from '../types/errors';
import {
  buildInquiryPhotoBundleKey,
  buildInquiryStorageKey,
  extractInquiryFolderId,
  zipFolderNameForStorageKey,
  isManagedStorageKey,
  isValidInquiryFolderId,
  resolveUploadFolderId,
} from './storage-key.util';
import type {
  CompleteUploadResult,
  CreateInquiryPhotoBundleInput,
  InitiateUploadInput,
  InitiateUploadResult,
  StorageService,
} from './storage.types';

const PRESIGN_EXPIRY_SECONDS = 6 * 60 * 60;

export class R2StorageService implements StorageService {
  public readonly providerName = 'r2';

  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicBaseUrl: string;

  constructor() {
    const { accountId, accessKeyId, secretAccessKey, bucketName, publicBaseUrl } = env.r2;

    this.bucket = bucketName;
    this.publicBaseUrl = publicBaseUrl.replace(/\/$/, '');
    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async initiateUpload(input: InitiateUploadInput): Promise<InitiateUploadResult> {
    const folderId = resolveUploadFolderId(
      input.contactName ?? '',
      input.inquiryFolderId,
      input.inquiryReferenceId,
    );
    this.assertValidFolderId(folderId);

    const storageKey = buildInquiryStorageKey(
      folderId,
      input.fileName,
      randomUUID().slice(0, 8),
      input.fileType,
    );
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: storageKey,
      ContentType: input.mimeType,
      ContentLength: input.sizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: PRESIGN_EXPIRY_SECONDS,
    });

    return {
      storageKey,
      uploadUrl,
      method: 'PUT',
      expiresAt: new Date(Date.now() + PRESIGN_EXPIRY_SECONDS * 1000).toISOString(),
    };
  }

  async completeUpload(storageKey: string): Promise<CompleteUploadResult> {
    if (!isManagedStorageKey(storageKey)) {
      throw new ValidationError('מפתח אחסון לא תקין');
    }

    await this.assertObjectExists(storageKey);

    return {
      storageKey,
      url: this.getPublicUrl(storageKey),
    };
  }

  async createInquiryPhotoBundle(input: CreateInquiryPhotoBundleInput): Promise<CompleteUploadResult> {
    this.assertValidFolderId(input.folderId);

    const files = input.files.filter(
      (file) => isManagedStorageKey(file.storageKey) && extractInquiryFolderId(file.storageKey) === input.folderId,
    );

    if (files.length === 0) {
      throw new ValidationError('לא נמצאו קבצים ליצירת קובץ ZIP');
    }

    const bundleKey = buildInquiryPhotoBundleKey(input.folderId);
    const passThrough = new PassThrough();
    const archive = new ZipArchive({ zlib: { level: 5 } });

    archive.on('error', (error: Error) => {
      passThrough.destroy(error);
    });

    archive.pipe(passThrough);

    const uploadPromise = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: bundleKey,
        Body: passThrough,
        ContentType: 'application/zip',
        ContentDisposition: 'attachment; filename="files.zip"',
      },
    }).done();

    for (const file of files) {
      const object = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: file.storageKey,
        }),
      );

      if (!object.Body) {
        throw new NotFoundError(`הקובץ ${file.storageKey} לא נמצא באחסון`);
      }

      const fallbackName = file.storageKey.split('/').pop() ?? file.storageKey;
      const fileName = file.zipFileName.trim() || fallbackName;
      const entryName = `${zipFolderNameForStorageKey(file.storageKey)}/${fileName}`;
      archive.append(object.Body as Readable, { name: entryName });
    }

    await archive.finalize();
    await uploadPromise;

    return {
      storageKey: bundleKey,
      url: this.getPublicUrl(bundleKey),
    };
  }

  getPublicUrl(storageKey: string): string {
    const encodedKey = storageKey
      .split('/')
      .map((segment) => encodeURIComponent(segment))
      .join('/');

    return `${this.publicBaseUrl}/${encodedKey}`;
  }

  private assertValidFolderId(folderId: string): void {
    if (!isValidInquiryFolderId(folderId)) {
      throw new ValidationError('מזהה תיקיית העלאה לא תקין');
    }
  }

  private async assertObjectExists(storageKey: string): Promise<void> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
        }),
      );
      const kind = storageKey.split('/')[2] === 'videos' ? 'video' : 'image';
      const maxBytes = maxUploadBytesForKind(kind);
      if (typeof head.ContentLength === 'number' && head.ContentLength > maxBytes) {
        throw new ValidationError('הקובץ חורג מהגודל המקסימלי המותר');
      }
    } catch (error) {
      if (error instanceof ValidationError) throw error;
      const errorName = error instanceof Error ? error.name : '';
      if (errorName === 'NotFound' || errorName === 'NoSuchKey') {
        throw new NotFoundError('הקובץ לא נמצא באחסון. ייתכן שההעלאה לא הושלמה.');
      }
      throw error;
    }
  }
}
