import { Injectable, Logger } from '@nestjs/common';
import { Processor } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Gender, JobStatus, Prisma, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import { IMPORT_QUEUE, type ImportJobData } from '../queue.constants';
import { parseCsv, readUploadedText } from '../queue-file.util';

@Injectable()
@Processor(IMPORT_QUEUE)
export class ImportStudentsProcessor {
  private readonly logger = new Logger(ImportStudentsProcessor.name);

  constructor(private readonly prisma: PrismaService) {}

  private async fail(jobId: string, reason: string): Promise<void> {
    await this.prisma.importJob.updateMany({
      where: { id: jobId, status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
      data: {
        status: JobStatus.FAILED,
        errorReport: [{ code: 'IMPORT_FAILED', message: reason }] as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }

  async process(job: Job<ImportJobData>): Promise<void> {
    const { jobId, organizationId } = job.data;
    const record = await this.prisma.importJob.findFirst({
      where: { id: jobId, organizationId },
    });
    if (!record || record.status === JobStatus.COMPLETED || record.status === JobStatus.FAILED) {
      return;
    }

    try {
      const claimed = await this.prisma.importJob.updateMany({
        where: { id: jobId, status: JobStatus.QUEUED },
        data: { status: JobStatus.RUNNING, processedRows: 0, failedRows: 0, errorReport: [] },
      });
      if (claimed.count === 0) return;

      const school = await this.prisma.school.findFirst({
        where: {
          id: job.data.schoolId,
          organizationId,
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!school) {
        await this.fail(jobId, 'School does not belong to the job organization');
        return;
      }

      const fileKey = record.fileKey ?? job.data.fileKey;
      const text = fileKey ? await readUploadedText(fileKey) : null;
      if (text === null) {
        await this.fail(jobId, 'Import file is missing or invalid');
        return;
      }

      const rows = parseCsv(text);
      const report: Array<{ row: number; message: string }> = [];
      const data = rows.flatMap((row, index) => {
        if (!row.student_number || !row.first_name || !row.last_name) {
          report.push({
            row: index + 2,
            message: 'student_number, first_name and last_name are required',
          });
          return [];
        }
        const date = row.date_of_birth ? new Date(row.date_of_birth) : null;
        return [
          {
            schoolId: school.id,
            studentNumber: row.student_number,
            firstName: row.first_name,
            lastName: row.last_name,
            email: row.email || null,
            phone: row.phone || null,
            gender: Gender.UNDISCLOSED,
            dateOfBirth: date && !Number.isNaN(date.getTime()) ? date : null,
            status: StudentStatus.ACTIVE,
          },
        ];
      });

      const created = await this.prisma.student.createMany({ data, skipDuplicates: true });
      const failedRows = rows.length - created.count;
      const completed = await this.prisma.importJob.updateMany({
        where: { id: jobId, status: JobStatus.RUNNING },
        data: {
          status: JobStatus.COMPLETED,
          totalRows: Math.max(record.totalRows, rows.length),
          processedRows: rows.length,
          failedRows,
          errorReport: report as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      if (completed.count === 0) {
        this.logger.warn(`Import job ${jobId} was cancelled during processing`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Import job ${jobId} failed: ${message}`);
      await this.fail(jobId, message);
    }
  }
}
