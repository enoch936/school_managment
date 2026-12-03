import { ForbiddenException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { StorageService, UploadOptions, UploadResult } from './storage.interface';
import { DomainException } from '../../common/exceptions/domain.exception';

const SAFE_FOLDER = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_OWNER = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_EXTENSION = /^\.[a-z0-9]{1,5}$/;

@Injectable()
export class LocalStorageService implements StorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly baseDir = path.resolve(process.cwd(), 'uploads');

  constructor() {
    void fs.mkdir(this.baseDir, { recursive: true }).catch((err) => {
      this.logger.error(`Failed to initialize upload directory: ${err.message}`);
    });
  }

  private signingSecret(): string {
    const secret = process.env.STORAGE_SIGNING_SECRET || process.env.JWT_ACCESS_SECRET;
    if (!secret || secret.length < 16) {
      throw new DomainException(
        'STORAGE_NOT_CONFIGURED',
        'Storage signing secret is not configured',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
    return secret;
  }

  private assertSafeFolder(folder: string): void {
    if (!SAFE_FOLDER.test(folder) || folder === '.' || folder === '..') {
      throw new DomainException('INVALID_FOLDER', 'Invalid storage folder', HttpStatus.BAD_REQUEST);
    }
  }

  private assertFileSignature(buffer: Buffer, mimeType: string): void {
    const signature = (bytes: number[]) => bytes.every((byte, index) => buffer[index] === byte);
    const valid =
      mimeType === 'application/pdf'
        ? signature([0x25, 0x50, 0x44, 0x46, 0x2d])
        : mimeType === 'image/png'
          ? signature([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
          : mimeType === 'image/jpeg'
            ? signature([0xff, 0xd8, 0xff])
            : mimeType === 'image/webp'
              ? buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
                buffer.subarray(8, 12).toString('ascii') === 'WEBP'
              : mimeType === 'audio/webm'
                ? signature([0x1a, 0x45, 0xdf, 0xa3])
                : mimeType === 'audio/ogg'
                  ? buffer.subarray(0, 4).toString('ascii') === 'OggS'
                  : mimeType === 'audio/mpeg'
                    ? buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
                      signature([0xff, 0xfb]) ||
                      signature([0xff, 0xf3]) ||
                      signature([0xff, 0xf2])
                    : mimeType === 'audio/mp4'
                      ? buffer.subarray(4, 8).toString('ascii') === 'ftyp'
                      : false;
    if (!valid) {
      throw new DomainException(
        'INVALID_FILE_SIGNATURE',
        'File content does not match the declared type',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private resolveKey(key: string): string {
    if (!key || key.length > 512 || key.includes('\0')) {
      throw new DomainException('INVALID_KEY', 'Invalid storage key', HttpStatus.BAD_REQUEST);
    }
    const normalized = path.posix.normalize(key.replace(/\\/g, '/'));
    if (
      normalized.startsWith('/') ||
      normalized.startsWith('../') ||
      normalized.includes('/../') ||
      normalized.endsWith('/..')
    ) {
      throw new DomainException('INVALID_KEY', 'Invalid storage key', HttpStatus.BAD_REQUEST);
    }
    const resolved = path.resolve(this.baseDir, normalized);
    if (resolved !== this.baseDir && !resolved.startsWith(`${this.baseDir}${path.sep}`)) {
      throw new DomainException('INVALID_KEY', 'Invalid storage key', HttpStatus.BAD_REQUEST);
    }
    return resolved;
  }

  async upload(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    options?: UploadOptions,
  ): Promise<UploadResult> {
    if (options?.allowedMimeTypes && !options.allowedMimeTypes.includes(mimeType)) {
      throw new DomainException(
        'INVALID_MIME_TYPE',
        `Mime type ${mimeType} is not permitted`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (options?.maxSizeBytes && buffer.length > options.maxSizeBytes) {
      throw new DomainException(
        'FILE_TOO_LARGE',
        `File exceeds maximum limit of ${options.maxSizeBytes} bytes`,
        HttpStatus.BAD_REQUEST,
      );
    }

    this.assertFileSignature(buffer, mimeType);

    const folder = options?.folder ?? 'private';
    this.assertSafeFolder(folder);
    const folderPath = path.join(this.baseDir, folder);
    await fs.mkdir(folderPath, { recursive: true });

    const rawExtension = path.extname(filename).toLowerCase();
    const extension = SAFE_EXTENSION.test(rawExtension) ? rawExtension : '';
    let ownerSegment = '';
    if (options?.isSensitive) {
      if (!options.ownerId || !SAFE_OWNER.test(options.ownerId)) {
        throw new DomainException(
          'INVALID_OWNER',
          'Sensitive uploads require a valid owner',
          HttpStatus.BAD_REQUEST,
        );
      }
      ownerSegment = `${options.ownerId}/`;
    }
    const uniqueKey = `${folder}/${ownerSegment}${crypto.randomUUID()}${extension}`;
    const filePath = this.resolveKey(uniqueKey);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer, { flag: 'wx', mode: 0o600 });

    return {
      key: uniqueKey,
      url: await this.getSignedDownloadUrl(uniqueKey),
      sizeBytes: buffer.length,
      mimeType,
    };
  }

  async getSignedDownloadUrl(
    key: string,
    expiresInSeconds = 300,
    userId?: string | null,
  ): Promise<string> {
    const expiresAt = Math.floor(Date.now() / 1000) + Math.max(30, Math.min(expiresInSeconds, 900));
    const signature = this.sign(key, expiresAt, userId);
    const user = userId ? `&userId=${encodeURIComponent(userId)}` : '';
    return `/api/v1/storage/download?key=${encodeURIComponent(key)}&exp=${expiresAt}&sig=${signature}${user}`;
  }

  verifySignedDownloadUrl(
    key: string,
    expiresAt: number,
    signature: string,
    userId?: string | null,
  ): boolean {
    if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expected = this.sign(key, expiresAt, userId);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  private sign(key: string, expiresAt: number, userId?: string | null): string {
    const payload = `${userId ?? ''}:${key}:${expiresAt}`;
    return crypto.createHmac('sha256', this.signingSecret()).update(payload).digest('hex');
  }

  async read(key: string): Promise<{ buffer: Buffer; mimeType: string }> {
    const buffer = await fs.readFile(this.resolveKey(key));
    const mimeType = this.detectMimeType(buffer);
    return { buffer, mimeType };
  }

  private detectMimeType(buffer: Buffer): string {
    if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
    if (buffer.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    if (buffer.subarray(0, 4).toString('hex') === '1a45dfa3') return 'audio/webm';
    if (buffer.subarray(0, 4).toString('ascii') === 'OggS') return 'audio/ogg';
    if (
      buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
      (buffer[0] === 0xff &&
        buffer[1] !== undefined &&
        (buffer[1] & 0xe0) === 0xe0 &&
        (buffer[1] & 0x06) !== 0)
    ) {
      return 'audio/mpeg';
    }
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'audio/mp4';
    throw new ForbiddenException('Unsupported stored file type');
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveKey(key);
    try {
      await fs.unlink(filePath);
    } catch (err: unknown) {
      const error = err as { code?: string };
      if (error.code !== 'ENOENT') {
        this.logger.warn(`Failed to delete storage file at ${key}: ${(err as Error).message}`);
      }
    }
  }
}
