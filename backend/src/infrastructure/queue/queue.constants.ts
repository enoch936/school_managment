export const IMPORT_QUEUE = 'import-students';
export const EXPORT_QUEUE = 'export-report';

export type QueueName = typeof IMPORT_QUEUE | typeof EXPORT_QUEUE;

export interface ImportJobData {
  jobId: string;
  organizationId: string;
  schoolId: string;
  fileKey: string;
}

export interface ExportJobData {
  jobId: string;
  organizationId: string;
  entityType: string;
  format: string;
  filters: Record<string, unknown>;
}
