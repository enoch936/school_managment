import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JobStatus, Prisma, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainException, NotFoundException } from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import {
  EXPORT_QUEUE,
  IMPORT_QUEUE,
  type ExportJobData,
  type ImportJobData,
} from '../../infrastructure/queue/queue.constants';
import { QueueService } from '../../infrastructure/queue/queue.service';
import {
  STORAGE_SERVICE,
  type StorageService,
} from '../../infrastructure/storage/storage.interface';
import { CreateExportJobDto, CreateImportJobDto, JobQueryDto } from './dto/job.dto';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  private async assertSchool(schoolId: string, organizationId: string): Promise<void> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!school) {
      throw new DomainException(
        'INVALID_SCHOOL',
        'The selected school does not belong to your organization',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async findImport(organizationId: string, id: string) {
    const job = await this.prisma.importJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Import job', id);
    return job;
  }

  private async findExport(organizationId: string, id: string) {
    const job = await this.prisma.exportJob.findFirst({
      where: { id, organizationId },
    });
    if (!job) throw new NotFoundException('Export job', id);
    return job;
  }

  private assertCancellable(status: string): void {
    if (status === JobStatus.COMPLETED || status === JobStatus.FAILED) {
      throw new DomainException(
        'JOB_ALREADY_FINISHED',
        `Cannot cancel a job in ${status} state`,
        HttpStatus.CONFLICT,
      );
    }
  }

  private queueUnavailable(error: unknown): DomainException {
    const message = error instanceof Error ? error.message : 'unknown error';
    return new DomainException(
      'QUEUE_UNAVAILABLE',
      'The background queue is unavailable; the job was not started',
      HttpStatus.SERVICE_UNAVAILABLE,
      { reason: message },
    );
  }

  async createImport(organizationId: string, userId: string, dto: CreateImportJobDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    const job = await this.prisma.importJob.create({
      data: {
        organizationId,
        createdById: userId,
        entityType: dto.entityType,
        status: JobStatus.QUEUED,
        fileKey: dto.fileKey,
        totalRows: dto.totalRows ?? 0,
      },
    });
    const data: ImportJobData = {
      jobId: job.id,
      organizationId,
      schoolId: dto.schoolId,
      fileKey: dto.fileKey,
    };
    try {
      const queueJobId = await this.queueService.enqueue(IMPORT_QUEUE, job.id, data);
      return { ...job, queueJobId };
    } catch (error) {
      await this.prisma.importJob.update({
        where: { id: job.id },
        data: {
          status: JobStatus.FAILED,
          errorReport: [
            { code: 'QUEUE_UNAVAILABLE', message: (error as Error).message },
          ] as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      throw this.queueUnavailable(error);
    }
  }

  async createExport(organizationId: string, userId: string, dto: CreateExportJobDto) {
    const filters = dto.filters ?? {};
    if (filters.schoolId !== undefined) {
      if (typeof filters.schoolId !== 'string') {
        throw new DomainException('INVALID_FILTER', 'schoolId filter must be a UUID string');
      }
      await this.assertSchool(filters.schoolId, organizationId);
    }
    if (filters.status !== undefined) {
      if (
        typeof filters.status !== 'string' ||
        !Object.values(StudentStatus).includes(filters.status as StudentStatus)
      ) {
        throw new DomainException('INVALID_FILTER', 'status filter is not a valid student status');
      }
    }
    if (filters.search !== undefined && typeof filters.search !== 'string') {
      throw new DomainException('INVALID_FILTER', 'search filter must be a string');
    }
    const job = await this.prisma.exportJob.create({
      data: {
        organizationId,
        createdById: userId,
        entityType: dto.entityType,
        format: dto.format,
        status: JobStatus.QUEUED,
        filters: filters as Prisma.InputJsonValue,
      },
    });
    const data: ExportJobData = {
      jobId: job.id,
      organizationId,
      entityType: dto.entityType,
      format: dto.format,
      filters,
    };
    try {
      const queueJobId = await this.queueService.enqueue(EXPORT_QUEUE, job.id, data);
      return { ...job, queueJobId };
    } catch (error) {
      await this.prisma.exportJob.update({
        where: { id: job.id },
        data: {
          status: JobStatus.FAILED,
          filters: {
            ...filters,
            error: { code: 'QUEUE_UNAVAILABLE', message: (error as Error).message },
          } as Prisma.InputJsonValue,
          completedAt: new Date(),
        },
      });
      throw this.queueUnavailable(error);
    }
  }

  async findAllImports(organizationId: string, query: JobQueryDto) {
    const where: Prisma.ImportJobWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status as JobStatus } : {}),
      ...(query.search ? { entityType: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.importJob.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.importJob.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findAllExports(organizationId: string, query: JobQueryDto) {
    const where: Prisma.ExportJobWhereInput = {
      organizationId,
      ...(query.status ? { status: query.status as JobStatus } : {}),
      ...(query.search ? { entityType: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.exportJob.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.exportJob.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async importStatus(organizationId: string, id: string) {
    return this.findImport(organizationId, id);
  }

  async exportStatus(organizationId: string, id: string) {
    return this.findExport(organizationId, id);
  }

  async exportDownloadUrl(organizationId: string, userId: string, id: string) {
    const job = await this.findExport(organizationId, id);
    if (job.status !== JobStatus.COMPLETED || !job.resultKey) {
      throw new DomainException(
        'EXPORT_NOT_READY',
        'The export is not ready for download',
        HttpStatus.CONFLICT,
      );
    }
    return {
      url: await this.storage.getSignedDownloadUrl(job.resultKey, 300, userId),
      expiresInSeconds: 300,
      filename: `export-${id}.${job.format === 'json' ? 'json' : 'csv'}`,
    };
  }

  async cancelImport(organizationId: string, id: string) {
    const job = await this.findImport(organizationId, id);
    this.assertCancellable(job.status);
    await this.queueService.remove(IMPORT_QUEUE, id);
    return this.prisma.importJob.update({
      where: { id },
      data: {
        status: JobStatus.FAILED,
        errorReport: [
          { code: 'CANCELLED', message: 'Job cancelled by the requesting user' },
        ] as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }

  async cancelExport(organizationId: string, id: string) {
    const job = await this.findExport(organizationId, id);
    this.assertCancellable(job.status);
    await this.queueService.remove(EXPORT_QUEUE, id);
    return this.prisma.exportJob.update({
      where: { id },
      data: {
        status: JobStatus.FAILED,
        filters: {
          error: { code: 'CANCELLED', message: 'Job cancelled by the requesting user' },
        } as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
    });
  }
}
