import { ensureAccessRefreshed, getRequestHeaders, resolveApiUrl } from './client';
import { ApiError } from './types';

export interface DownloadOptions {
  query?: Record<string, unknown>;
  filename?: string;
  signal?: AbortSignal;
}

type DownloadErrorPayload = {
  code?: string;
  message?: string;
  error?: string;
};

function fileNameFromResponse(response: Response): string | null {
  const disposition = response.headers.get('content-disposition');
  if (!disposition) return null;
  const match = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(disposition);
  return match ? decodeURIComponent(match[1].trim()) : null;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function parseDownloadError(response: Response): Promise<ApiError> {
  const contentType = response.headers.get('content-type') ?? '';
  let payload: DownloadErrorPayload | null = null;
  if (contentType.includes('application/json')) {
    try {
      payload = (await response.json()) as DownloadErrorPayload;
    } catch {
      payload = null;
    }
  }
  const message = payload?.message ?? payload?.error ?? `Download failed (${response.status})`;
  return new ApiError(response.status, payload?.code ?? 'DOWNLOAD_FAILED', message);
}

async function fetchDownloadBlob(
  path: string,
  options: DownloadOptions,
  skipRefresh: boolean,
): Promise<{ blob: Blob; filename: string | null }> {
  const headers = { ...getRequestHeaders(), Accept: 'text/csv,application/octet-stream,*/*' };

  const response = await fetch(resolveApiUrl(path, options.query), {
    method: 'GET',
    headers,
    credentials: 'include',
    signal: options.signal,
  });

  if (!response.ok) {
    if (response.status === 401 && !skipRefresh && (await ensureAccessRefreshed())) {
      return fetchDownloadBlob(path, options, true);
    }
    throw await parseDownloadError(response);
  }

  return { blob: await response.blob(), filename: fileNameFromResponse(response) };
}

export async function downloadBlob(path: string, options: DownloadOptions = {}): Promise<Blob> {
  const { blob, filename } = await fetchDownloadBlob(path, options, false);
  triggerDownload(blob, options.filename ?? filename ?? 'download');
  return blob;
}

export async function downloadText(path: string, options: DownloadOptions = {}): Promise<string> {
  const { blob } = await fetchDownloadBlob(path, options, false);
  return blob.text();
}
