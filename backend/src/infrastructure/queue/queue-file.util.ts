import * as fs from 'fs/promises';
import * as path from 'path';

const SAFE_FILE_KEY = /^[a-zA-Z0-9_-]{1,64}\/[a-zA-Z0-9._-]{1,255}$/;
const SAFE_JOB_ID = /^[a-zA-Z0-9_-]{1,64}$/;

function uploadsDir(): string {
  return path.resolve(process.cwd(), 'uploads');
}

export function resolveUploadedFile(key: string): string | null {
  if (!SAFE_FILE_KEY.test(key) || key.includes('..')) return null;
  const resolved = path.resolve(uploadsDir(), key);
  if (!resolved.startsWith(`${uploadsDir()}${path.sep}`)) return null;
  return resolved;
}

export async function readUploadedText(key: string): Promise<string | null> {
  const filePath = resolveUploadedFile(key);
  if (!filePath) return null;
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }
}

export async function writeReportFile(
  jobId: string,
  content: string,
  format: string,
): Promise<string | null> {
  if (!SAFE_JOB_ID.test(jobId)) return null;
  const extension = format === 'json' ? 'json' : 'csv';
  const directory = path.join(uploadsDir(), 'reports');
  const key = `reports/${jobId}.${extension}`;
  const filePath = path.resolve(directory, `${jobId}.${extension}`);
  if (!filePath.startsWith(`${directory}${path.sep}`)) return null;
  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(filePath, content, { encoding: 'utf8', mode: 0o600 });
  return key;
}

export function parseCsv(text: string): Array<Record<string, string>> {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((header) => header.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const row: Record<string, string> = {};
    headers.forEach((header, index) => {
      row[header] = (values[index] ?? '').trim();
    });
    return row;
  });
}

export function csvValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
