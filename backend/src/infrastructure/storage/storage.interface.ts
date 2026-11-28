export interface UploadOptions {
  folder?: string;
  allowedMimeTypes?: string[];
  maxSizeBytes?: number;
  isSensitive?: boolean;
  ownerId?: string;
}

export interface UploadResult {
  key: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
}

export interface StorageService {
  upload(
    buffer: Buffer,
    filename: string,
    mimeType: string,
    options?: UploadOptions,
  ): Promise<UploadResult>;

  getSignedDownloadUrl(
    key: string,
    expiresInSeconds?: number,
    userId?: string | null,
  ): Promise<string>;

  verifySignedDownloadUrl(
    key: string,
    expiresAt: number,
    signature: string,
    userId?: string | null,
  ): boolean;

  read(key: string): Promise<{ buffer: Buffer; mimeType: string }>;

  delete(key: string): Promise<void>;
}

export const STORAGE_SERVICE = Symbol('STORAGE_SERVICE');
