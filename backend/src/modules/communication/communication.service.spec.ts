import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { CommunicationService } from './communication.service';
import type { AnnouncementQueryDto } from './dto/communication.dto';

function principal(overrides: Partial<AuthPrincipal> = {}): AuthPrincipal {
  return {
    userId: 'user-1',
    email: 'user@example.com',
    isPlatformAdmin: false,
    permissions: new Set<string>(),
    memberships: [],
    activeOrganizationId: 'org-1',
    activeSchoolId: 'sch-1',
    activeCampusId: null,
    activeAcademicYearId: null,
    activeAcademicYearStatus: null,
    activeRoleKey: null,
    sessionId: null,
    ...overrides,
  };
}

describe('CommunicationService', () => {
  let service: CommunicationService;
  let prisma: Record<string, any>;

  beforeEach(async () => {
    prisma = {
      school: { findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }) },
      class: { findFirst: jest.fn().mockResolvedValue({ id: 'cls-1' }) },
      role: { findFirst: jest.fn().mockResolvedValue(null) },
      student: { findFirst: jest.fn().mockResolvedValue(null) },
      userOrganization: {
        findFirst: jest.fn().mockResolvedValue({ userId: 'user-2' }),
        findMany: jest.fn().mockResolvedValue([{ userId: 'user-1' }, { userId: 'user-2' }]),
      },
      userRole: { findMany: jest.fn().mockResolvedValue([]) },
      enrollment: { findMany: jest.fn().mockResolvedValue([]) },
      announcement: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      message: {
        create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'not-1' }),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation((callback: any) => callback(prisma)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [CommunicationService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get<CommunicationService>(CommunicationService);
  });

  it('rejects CLASS announcements whose class is outside the school', async () => {
    prisma.class.findFirst.mockResolvedValue(null);

    await expect(
      service.createAnnouncement('org-1', 'user-1', {
        schoolId: 'sch-1',
        title: 'Exam',
        body: 'Tomorrow',
        audience: 'CLASS',
        classId: 'cls-foreign',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CLASS' });
    expect(prisma.announcement.create).not.toHaveBeenCalled();
  });

  it('creates an in-app notification for the recipient in the same transaction', async () => {
    await service.sendMessage('org-1', 'user-1', {
      recipientId: 'user-2',
      subject: 'Hello',
      body: 'Are you free?',
    });

    expect(prisma.message.create).toHaveBeenCalled();
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-2',
          channel: 'IN_APP',
          type: 'MESSAGE_RECEIVED',
        }),
      }),
    );
  });

  it('denies reading a message that does not involve the current user', async () => {
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(service.findMessage('org-1', 'user-3', 'msg-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(prisma.message.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'msg-1',
        AND: [
          { OR: [{ organizationId: 'org-1' }, { organizationId: null }] },
          { OR: [{ senderId: 'user-3' }, { recipientId: 'user-3' }] },
        ],
      },
    });
  });

  it('refuses to mark a message read by a non-recipient', async () => {
    prisma.message.findFirst.mockResolvedValue(null);

    await expect(service.markRead('org-1', 'user-3', 'msg-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(prisma.message.update).not.toHaveBeenCalled();
  });

  it('hides unpublished announcements from non-managers', async () => {
    await service.listAnnouncements('org-1', principal(), {} as AnnouncementQueryDto);

    expect(prisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          publishedAt: { not: null },
          OR: expect.any(Array),
        }),
      }),
    );
  });

  it('lets announcement managers list drafts', async () => {
    await service.listAnnouncements(
      'org-1',
      principal({ permissions: new Set([PERMISSIONS.ANNOUNCEMENT_MANAGE]) }),
      { publishedOnly: false } as AnnouncementQueryDto,
    );

    expect(prisma.userRole.findMany).not.toHaveBeenCalled();
    expect(prisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.not.objectContaining({ publishedAt: { not: null } }),
      }),
    );
  });

  it('stores messages and notifications with the active organization', async () => {
    await service.sendMessage('org-1', 'user-1', {
      recipientId: 'user-2',
      subject: 'Hello',
      body: 'Are you free?',
    });

    expect(prisma.message.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: 'org-1' }) }),
    );
    expect(prisma.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: 'org-1' }) }),
    );
  });
});
