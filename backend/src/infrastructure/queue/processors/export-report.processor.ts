import { Injectable, Logger } from '@nestjs/common';
import { Processor } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { JobStatus, Prisma, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import { EXPORT_QUEUE, type ExportJobData } from '../queue.constants';
import { csvValue, writeReportFile } from '../queue-file.util';

@Injectable()
@Processor(EXPORT_QUEUE)
export class ExportReportProcessor {
  private readonly logger = new Logger(ExportReportProcessor.name);

  constructor(private readonly prisma: PrismaService) {}

  private async fail(
    jobId: string,
    reason: string,
    filters: Record<string, unknown>,
  ): Promise<void> {
    await this.prisma.exportJob.updateMany({
      where: { id: jobId, status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
      data: {
        status: JobStatus.FAILED,
        completedAt: new Date(),
        filters: {
          ...filters,
          error: { code: 'EXPORT_FAILED', message: reason },
        } as Prisma.InputJsonValue,
      },
    });
  }

  async process(job: Job<ExportJobData>): Promise<void> {
    const { jobId, organizationId, format, filters } = job.data;
    const record = await this.prisma.exportJob.findFirst({
      where: { id: jobId, organizationId },
    });
    if (!record || record.status === JobStatus.COMPLETED || record.status === JobStatus.FAILED) {
      return;
    }

    try {
      const claimed = await this.prisma.exportJob.updateMany({
        where: { id: jobId, status: JobStatus.QUEUED },
        data: { status: JobStatus.RUNNING },
      });
      if (claimed.count === 0) return;

      const search = typeof filters.search === 'string' ? filters.search.trim() : '';
      const where: Prisma.StudentWhereInput = {
        school: { organizationId },
        deletedAt: null,
        ...(typeof filters.schoolId === 'string' ? { schoolId: filters.schoolId } : {}),
        ...(typeof filters.status === 'string' ? { status: filters.status as StudentStatus } : {}),
        ...(search
          ? {
              OR: [
                { studentNumber: { contains: search, mode: 'insensitive' } },
                { firstName: { contains: search, mode: 'insensitive' } },
                { lastName: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      };
      const students = await this.prisma.student.findMany({
        where,
        take: 10000,
        orderBy: { studentNumber: 'asc' },
        select: {
          studentNumber: true,
          firstName: true,
          lastName: true,
          email: true,
          status: true,
        },
      });

      let content: string;
      if (format === 'json') {
        content = JSON.stringify(students);
      } else {
        const header = 'studentNumber,firstName,lastName,email,status';
        const lines = students.map((student) =>
          [
            student.studentNumber,
            student.firstName,
            student.lastName,
            student.email,
            student.status,
          ]
            .map(csvValue)
            .join(','),
        );
        content = [header, ...lines].join('\n');
      }

      const resultKey = await writeReportFile(jobId, content, format);
      if (!resultKey) {
        await this.fail(jobId, 'Invalid export job identifier', filters);
        return;
      }

      const completed = await this.prisma.exportJob.updateMany({
        where: { id: jobId, status: JobStatus.RUNNING },
        data: { status: JobStatus.COMPLETED, resultKey, completedAt: new Date() },
      });
      if (completed.count === 0) {
        this.logger.warn(`Export job ${jobId} was cancelled during processing`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown error';
      this.logger.error(`Export job ${jobId} failed: ${message}`);
      await this.fail(jobId, message, filters);
    }
  }
}
