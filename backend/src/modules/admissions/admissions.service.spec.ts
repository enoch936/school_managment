import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { AdmissionsService } from './admissions.service';

describe('AdmissionsService', () => {
  let service: AdmissionsService;
  let prisma: Record<string, any>;

  const application = {
    id: 'app-1',
    schoolId: 'sch-1',
    applicationNumber: 'APP-001',
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    gender: 'FEMALE',
    dateOfBirth: null,
    phone: null,
    middleName: null,
    previousSchool: null,
    status: 'OFFERED',
    notes: null,
    enrolledStudentId: null,
  };

  beforeEach(async () => {
    const tx = {
      student: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'stu-1' }),
      },
      admissionApplication: {
        update: jest.fn().mockImplementation((args) => Promise.resolve(args.data)),
      },
    };
    prisma = {
      school: { findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }) },
      academicYear: { findFirst: jest.fn().mockResolvedValue({ id: 'ay-1' }) },
      admissionApplication: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockResolvedValue({ id: 'app-1' }),
        update: jest.fn().mockResolvedValue({ id: 'app-1' }),
      },
      admissionChecklistItem: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
      },
      student: { findFirst: jest.fn(), create: jest.fn() },
      $transaction: jest.fn().mockImplementation((callback) => callback(tx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [AdmissionsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get<AdmissionsService>(AdmissionsService);
  });

  it('rejects duplicate application numbers at the same school', async () => {
    prisma.admissionApplication.findFirst.mockResolvedValue({ id: 'existing' });

    await expect(
      service.create('org-1', 'user-1', {
        schoolId: 'sch-1',
        applicationNumber: 'APP-001',
        firstName: 'Ada',
        lastName: 'Lovelace',
        email: 'ada@example.com',
        gender: 'FEMALE' as any,
        applyingGrade: '9',
      }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('rejects an illegal review transition', async () => {
    prisma.admissionApplication.findFirst.mockResolvedValue(application);

    await expect(
      service.review('org-1', 'app-1', 'user-1', { status: 'UNDER_REVIEW' }),
    ).rejects.toMatchObject({ code: 'INVALID_STATE_TRANSITION' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('creates an ACTIVE student when an offer is accepted', async () => {
    prisma.admissionApplication.findFirst.mockResolvedValue(application);
    const tx: Record<string, any> = { student: {}, admissionApplication: {} };
    const student = { id: 'stu-1' };
    tx.student = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(student),
    };
    tx.admissionApplication = {
      update: jest.fn().mockResolvedValue({ id: 'app-1', enrolledStudentId: 'stu-1' }),
    };
    prisma.$transaction.mockImplementation((callback: any) => callback(tx));

    const result = await service.review('org-1', 'app-1', 'user-1', { status: 'ACCEPTED' });

    expect(tx.student.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          studentNumber: 'APP-001',
          status: 'ACTIVE',
          schoolId: 'sch-1',
        }),
      }),
    );
    expect(tx.admissionApplication.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ enrolledStudentId: 'stu-1', status: 'ACCEPTED' }),
      }),
    );
    expect(result).toMatchObject({ enrolledStudentId: 'stu-1' });
  });

  it('only reads applications from the active organization', async () => {
    await expect(service.findOne('org-2', 'app-1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(prisma.admissionApplication.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ school: { organizationId: 'org-2' } }),
      }),
    );
  });
});
