import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { STORAGE_SERVICE } from '../../infrastructure/storage/storage.interface';
import { DocumentsService } from './documents.service';

describe('DocumentsService', () => {
  let service: DocumentsService;
  let prisma: Record<string, any>;
  let storage: { getSignedDownloadUrl: jest.Mock };

  beforeEach(async () => {
    prisma = {
      school: { findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }) },
      student: { findFirst: jest.fn().mockResolvedValue({ id: 'stu-1' }) },
      staff: { findFirst: jest.fn().mockResolvedValue({ id: 'staff-1' }) },
      documentTemplate: { findFirst: jest.fn().mockResolvedValue({ id: 'tpl-1' }) },
      document: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
      },
      certificate: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest
          .fn()
          .mockResolvedValue({ id: 'cert-1', serialNumber: 'CERT-2026-SCH1-ABCD1234' }),
        update: jest.fn(),
      },
    };
    storage = {
      getSignedDownloadUrl: jest.fn().mockResolvedValue('/api/v1/storage/download?key=x'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: STORAGE_SERVICE, useValue: storage },
      ],
    }).compile();
    service = module.get<DocumentsService>(DocumentsService);
  });

  it('signs a short-lived URL bound to the current user for tenant-owned documents', async () => {
    prisma.document.findFirst.mockResolvedValue({ id: 'doc-1', storageKey: 'private/doc.pdf' });

    await service.signedDownloadUrl('org-1', 'doc-1', 'user-1');

    expect(prisma.document.findFirst).toHaveBeenCalledWith({
      where: { id: 'doc-1', deletedAt: null, school: { organizationId: 'org-1' } },
    });
    expect(storage.getSignedDownloadUrl).toHaveBeenCalledWith('private/doc.pdf', 300, 'user-1');
  });

  it('does not issue a certificate that is not in DRAFT state', async () => {
    prisma.certificate.findFirst.mockResolvedValue({ id: 'cert-1', status: 'ISSUED' });

    await expect(service.issue('org-1', 'cert-1', 'user-1')).rejects.toMatchObject({
      code: 'INVALID_CERTIFICATE_STATE',
    });
    expect(prisma.certificate.update).not.toHaveBeenCalled();
  });

  it('generates a unique serial number scoped to the school', async () => {
    prisma.certificate.findFirst.mockResolvedValue(null);

    const result = await service.createCertificate('org-1', {
      schoolId: 'sch-1',
      studentId: 'stu-1',
      type: 'COMPLETION',
      title: 'Completion Certificate',
      payload: { grade: 'A' },
    });

    expect(result.id).toBe('cert-1');
    expect(prisma.certificate.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          schoolId: 'sch-1',
          status: 'DRAFT',
          serialNumber: expect.stringMatching(/^CERT-\d{4}-SCH1-[0-9A-F]{8}$/),
        }),
      }),
    );
  });
});
