import { api } from '@/lib/api/client';

export const STORAGE_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const STORAGE_MAX_BYTES = 4 * 1024 * 1024;

export type StorageFolder = 'public' | 'private' | 'students' | 'staff' | 'documents';
export type StorageMimeType = (typeof STORAGE_ALLOWED_MIME_TYPES)[number];

export interface StorageUploadResult {
  key: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
}

export function validateStorageFile(file: File): string | null {
  if (!STORAGE_ALLOWED_MIME_TYPES.includes(file.type as StorageMimeType)) {
    return 'Only PDF, PNG, JPEG, and WEBP files are allowed.';
  }
  if (file.size === 0) return 'The selected file is empty.';
  if (file.size > STORAGE_MAX_BYTES) return 'Files must be 4 MiB or smaller.';
  return null;
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Unable to read the selected file'));
        return;
      }
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read the selected file'));
    reader.readAsDataURL(file);
  });
}

export async function uploadStorageFile(
  file: File,
  folder: StorageFolder,
): Promise<StorageUploadResult> {
  const validationError = validateStorageFile(file);
  if (validationError) throw new Error(validationError);

  const contentBase64 = await toBase64(file);
  return api.post<StorageUploadResult>('/storage/upload', {
    filename: file.name,
    mimeType: file.type,
    contentBase64,
    folder,
  });
}

export const storageApi = {
  upload: uploadStorageFile,
};
