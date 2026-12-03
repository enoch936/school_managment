import { randomUUID } from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { LocalStorageService } from './local-storage.service';

describe('LocalStorageService', () => {
  const service = new LocalStorageService();
  const owners: string[] = [];
  const previousSigningSecret = process.env.STORAGE_SIGNING_SECRET;

  beforeAll(() => {
    process.env.STORAGE_SIGNING_SECRET = 'test-storage-signing-secret';
  });

  afterAll(() => {
    if (previousSigningSecret === undefined) {
      delete process.env.STORAGE_SIGNING_SECRET;
    } else {
      process.env.STORAGE_SIGNING_SECRET = previousSigningSecret;
    }
  });

  afterEach(async () => {
    await Promise.all(
      owners.splice(0).map((ownerId) =>
        fs.rm(path.resolve(process.cwd(), 'uploads', 'private', ownerId), {
          recursive: true,
          force: true,
        }),
      ),
    );
  });

  it('accepts and detects permitted voice message formats', async () => {
    const ownerId = `test-${randomUUID()}`;
    owners.push(ownerId);
    const webm = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
      Buffer.from('voice-message-test'),
    ]);

    const result = await service.upload(webm, 'voice-note.webm', 'audio/webm', {
      folder: 'private',
      allowedMimeTypes: ['audio/webm'],
      maxSizeBytes: 1024,
      isSensitive: true,
      ownerId,
    });

    expect(result.key).toMatch(new RegExp(`^private/${ownerId}/[a-f0-9-]+\\.webm$`));
    await expect(service.read(result.key)).resolves.toMatchObject({
      mimeType: 'audio/webm',
    });
  });

  it('creates the sensitive owner directory before writing the upload', async () => {
    const ownerId = `test-${randomUUID()}`;
    owners.push(ownerId);

    const result = await service.upload(
      Buffer.from('%PDF-1.4 storage owner directory test'),
      'owner-directory-test.pdf',
      'application/pdf',
      {
        folder: 'private',
        allowedMimeTypes: ['application/pdf'],
        maxSizeBytes: 1024,
        isSensitive: true,
        ownerId,
      },
    );

    expect(result.key).toMatch(new RegExp(`^private/${ownerId}/[a-f0-9-]+\\.pdf$`));
    await expect(service.read(result.key)).resolves.toMatchObject({
      buffer: Buffer.from('%PDF-1.4 storage owner directory test'),
      mimeType: 'application/pdf',
    });
  });
});
