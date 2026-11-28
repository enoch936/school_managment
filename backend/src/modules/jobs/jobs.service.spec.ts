import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { QueueService } from '../../infrastructure/queue/queue.service';
import { STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { JobsService } from './jobs.service';

describe('JobsService', () => {
  let service: JobsService;
  let prisma: Record<string, any>;
  let queue: { enqueue: jest.Mock; remove: jest.Mock };
  let storage: { getSignedDownloadUrl: jest.Mock };

  beforeEach(async () => {
    prisma = {
      school: { findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }) },
      importJob: {
        create: jest.fn().mockResolvedValue({
          id: 'job-1',
          organizationId: 'org-1',
          status: 'QUEUED',
        }),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn().mockResolvedValue({ id: 'job-1', status: 'FAILED' }),
      },
      exportJob: {
        create: jest.fn().mockResolvedValue({
          id: 'job-2',
          organizationId: 'org-1',
          status: 'QUEUED',
        }),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn().mockResolvedValue({ id: 'job-2', status: 'FAILED' }),
      },
    };
    queue = {
      enqueue: jest.fn().mockResolvedValue('job-1'),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    storage = {
      getSignedDownloadUrl: jest.fn().mockResolvedValue('/api/v1/storage/download?key=test'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsService,
        { provide: PrismaService, useValue: prisma },
        { provide: QueueService, useValue: queue },
        { provide: STORAGE_SERVICE, useValue: storage },
      ],
    }).compile();
    service = module.get<JobsService>(JobsService);
  });

  it('creates an import job inside the active tenant and queues it with the job id', async () => {
    await service.createImport('org-1', 'user-1', {
      schoolId: 'sch-1',
      entityType: 'STUDENT',
      fileKey: 'imports/students.csv',
      totalRows: 10,
    });

    expect(prisma.importJob.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: 'org-1', createdById: 'user-1' }),
      }),
    );
    expect(queue.enqueue).toHaveBeenCalledWith(
      'import-students',
      'job-1',
      expect.objectContaining({ jobId: 'job-1', organizationId: 'org-1', schoolId: 'sch-1' }),
    );
  });

  it('refuses to read an import job from another organization', async () => {
    prisma.importJob.findFirst.mockResolvedValue(null);

    await expect(service.importStatus('org-2', 'job-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(prisma.importJob.findFirst).toHaveBeenCalledWith({
      where: { id: 'job-1', organizationId: 'org-2' },
    });
  });

  it('does not cancel a job that has already completed', async () => {
    prisma.exportJob.findFirst.mockResolvedValue({ id: 'job-2', status: 'COMPLETED' });

    await expect(service.cancelExport('org-1', 'job-2')).rejects.toMatchObject({
      code: 'JOB_ALREADY_FINISHED',
    });
    expect(queue.remove).not.toHaveBeenCalled();
  });

  it('marks an import job failed when the queue is unavailable', async () => {
    queue.enqueue.mockRejectedValueOnce(new Error('Redis down'));

    await expect(
      service.createImport('org-1', 'user-1', {
        schoolId: 'sch-1',
        entityType: 'STUDENT',
        fileKey: 'imports/students.csv',
      }),
    ).rejects.toMatchObject({ code: 'QUEUE_UNAVAILABLE' });
    expect(prisma.importJob.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'FAILED' }),
      }),
    );
  });

  it('passes validated export filters to the worker', async () => {
    queue.enqueue.mockResolvedValueOnce('job-2');

    await service.createExport('org-1', 'user-1', {
      entityType: 'STUDENT_REPORT',
      format: 'csv',
      filters: { schoolId: 'sch-1', status: 'ACTIVE' },
    });

    expect(prisma.school.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: 'sch-1' }) }),
    );
    expect(queue.enqueue).toHaveBeenCalledWith(
      'export-report',
      'job-2',
      expect.objectContaining({
        filters: expect.objectContaining({ schoolId: 'sch-1', status: 'ACTIVE' }),
      }),
    );
  });

  it('returns a signed download URL for a completed export', async () => {
    prisma.exportJob.findFirst.mockResolvedValue({
      id: 'job-2',
      status: 'COMPLETED',
      format: 'csv',
      resultKey: 'reports/job-2.csv',
    });

    await expect(service.exportDownloadUrl('org-1', 'user-1', 'job-2')).resolves.toEqual(
      expect.objectContaining({
        url: '/api/v1/storage/download?key=test',
        expiresInSeconds: 300,
        filename: 'export-job-2.csv',
      }),
    );
    expect(storage.getSignedDownloadUrl).toHaveBeenCalledWith('reports/job-2.csv', 300, 'user-1');
  });
});
