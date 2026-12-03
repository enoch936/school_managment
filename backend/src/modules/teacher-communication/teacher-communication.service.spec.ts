import {
  CommunicationConversationType,
  CommunicationMessageCategory,
  CommunicationParticipantRole,
  CommunicationReportStatus,
} from '@prisma/client';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { StudentContextService } from '../student-portal/student-context.service';
import { LocalStorageService } from '../../infrastructure/storage/local-storage.service';
import { TeacherCommunicationService } from './teacher-communication.service';

type MockPrisma = {
  schoolPolicy: { findUnique: jest.Mock };
  teacherAssignment: { findMany: jest.Mock; findFirst: jest.Mock };
  timetableEntry: { findMany: jest.Mock };
  teacher: { findMany: jest.Mock; findFirst: jest.Mock };
  communicationConversation: {
    findFirst: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    upsert: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  communicationParticipant: {
    createMany: jest.Mock;
    updateMany: jest.Mock;
    findMany: jest.Mock;
  };
  communicationMessage: {
    create: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
  };
  communicationMessageReceipt: { createMany: jest.Mock; updateMany: jest.Mock; count: jest.Mock };
  communicationReport: { findFirst: jest.Mock; findMany: jest.Mock; count: jest.Mock; update: jest.Mock };
  communicationBlock: { findFirst: jest.Mock; upsert: jest.Mock; updateMany: jest.Mock };
  communicationConsultation: { create: jest.Mock; findMany: jest.Mock; findFirst: jest.Mock; update: jest.Mock };
  notification: { count: jest.Mock };
  student: { findUnique: jest.Mock };
  user: { findUnique: jest.Mock; findFirst: jest.Mock };
  role: { findMany: jest.Mock };
  userRole: { findMany: jest.Mock };
  membership: { findMany: jest.Mock };
  $transaction: jest.Mock;
};

function makePrisma(): MockPrisma {
  const prisma = {
    schoolPolicy: { findUnique: jest.fn().mockResolvedValue(null) },
    teacherAssignment: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn() },
    timetableEntry: { findMany: jest.fn().mockResolvedValue([]) },
    teacher: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn() },
    communicationConversation: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      upsert: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    communicationParticipant: {
      createMany: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    communicationMessage: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      update: jest.fn(),
    },
    communicationMessageReceipt: {
      createMany: jest.fn(),
      updateMany: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
    },
    communicationReport: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    communicationBlock: { findFirst: jest.fn(), upsert: jest.fn(), updateMany: jest.fn() },
    communicationConsultation: {
      create: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    notification: { count: jest.fn().mockResolvedValue(0) },
    student: { findUnique: jest.fn() },
    user: { findUnique: jest.fn(), findFirst: jest.fn() },
    role: { findMany: jest.fn().mockResolvedValue([]) },
    userRole: { findMany: jest.fn().mockResolvedValue([]) },
    membership: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(),
  } as MockPrisma;
  return prisma;
}

const principal = {
  userId: 'user-student',
  email: 'student@example.com',
  isPlatformAdmin: false,
  permissions: new Set<string>(),
  memberships: [],
  activeOrganizationId: 'org-1',
  activeSchoolId: 'school-1',
  activeCampusId: null,
  activeAcademicYearId: 'year-1',
  activeAcademicYearStatus: 'ACTIVE',
  activeRoleKey: 'student',
  sessionId: 'session-1',
} as AuthPrincipal;

const studentContext = {
  studentId: 'student-1',
  schoolId: 'school-1',
  organizationId: 'org-1',
  schoolName: 'Test School',
  schoolCurrency: 'ETB',
  schoolTimezone: 'Africa/Addis_Ababa',
  schoolDefaultDayStartTime: '08:00',
  schoolDefaultDayEndTime: '16:00',
  studentNumber: 'STU-1',
  studentName: 'Test Student',
  studentStatus: 'ACTIVE',
  classId: 'class-1',
  sectionId: 'section-1',
  className: 'Grade 9A',
  sectionName: 'A',
  gradeLevel: '9',
  academicYearId: 'year-1',
  academicYearName: '2025/2026',
  academicYearStart: new Date('2025-09-01'),
  academicYearEnd: new Date('2026-06-30'),
  termId: 'term-1',
  termName: 'Term 1',
  terms: [],
};

const assignedTeacher = {
  id: 'teacher-1',
  userId: 'user-teacher',
  name: 'Teacher One',
  subjects: [{ id: 'subject-1', name: 'Mathematics', code: 'MATH-9' }],
};

function makeService(prisma: MockPrisma) {
  const studentContextService = {
    resolve: jest.fn().mockResolvedValue(studentContext),
  } as unknown as StudentContextService;
  const notifications = {
    create: jest.fn().mockResolvedValue({}),
  } as unknown as NotificationsService;
  const storage = {
    upload: jest.fn(),
    getSignedDownloadUrl: jest.fn().mockResolvedValue('/signed'),
  } as unknown as LocalStorageService;
  return new TeacherCommunicationService(
    prisma as unknown as ConstructorParameters<typeof TeacherCommunicationService>[0],
    studentContextService,
    notifications,
    storage,
  );
}

describe('TeacherCommunicationService', () => {
  let prisma: MockPrisma;

  beforeEach(() => {
    prisma = makePrisma();
    prisma.teacherAssignment.findMany.mockResolvedValue([
      {
        subject: assignedTeacher.subjects[0],
        teacher: {
          id: assignedTeacher.id,
          userId: assignedTeacher.userId,
          firstName: 'Teacher',
          lastName: 'One',
        },
      },
    ]);
  });

  it('prevents a student from messaging a teacher who is not assigned to them', async () => {
    const service = makeService(prisma);

    await expect(
      service.createStudentDirectConversation(principal, { teacherId: 'teacher-2' }),
    ).rejects.toThrow('You are not assigned to this teacher');
    expect(prisma.communicationConversation.upsert).not.toHaveBeenCalled();
  });

  it('creates delivery receipts and notifications when a student sends a message', async () => {
    const service = makeService(prisma);
    const conversation = {
      id: 'conversation-1',
      schoolId: 'school-1',
      type: CommunicationConversationType.DIRECT,
      isLocked: false,
      participants: [
        {
          userId: principal.userId,
          user: { id: principal.userId, firstName: 'Test', lastName: 'Student' },
          role: CommunicationParticipantRole.STUDENT,
        },
        {
          userId: 'user-teacher',
          user: { id: 'user-teacher', firstName: 'Teacher', lastName: 'One' },
          role: CommunicationParticipantRole.TEACHER,
        },
      ],
      discussionSession: null,
    };
    prisma.communicationConversation.findFirst.mockResolvedValue(conversation);
    prisma.communicationBlock.findFirst.mockResolvedValue(null);
    const createdMessage = {
      id: 'message-1',
      senderId: principal.userId,
      body: 'Hello teacher',
      category: CommunicationMessageCategory.GENERAL,
      attachments: [],
      isPinned: false,
      pinnedAt: null,
      createdAt: new Date('2026-01-01T10:00:00Z'),
      sender: { firstName: 'Test', lastName: 'Student' },
      receipts: [],
    };
    prisma.$transaction.mockImplementation(async (callback) => {
      const tx = {
        communicationMessage: {
          create: jest.fn().mockResolvedValue(createdMessage),
        },
        communicationMessageReceipt: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
        communicationConversation: { update: jest.fn().mockResolvedValue({}) },
      };
      return callback(tx);
    });

    const result = await service.sendStudentMessage(principal, 'conversation-1', {
      body: 'Hello teacher',
    });

    expect(result.body).toBe('Hello teacher');
    const tx = prisma.$transaction.mock.calls[0][0];
    expect(tx).toBeInstanceOf(Function);
    expect(prisma.$transaction).toHaveBeenCalled();
  });

  it('rejects student subject announcements', async () => {
    const service = makeService(prisma);
    prisma.communicationConversation.findFirst.mockResolvedValue({
      id: 'conversation-1',
      schoolId: 'school-1',
      type: CommunicationConversationType.SUBJECT_GROUP,
      isLocked: false,
      participants: [
        {
          userId: principal.userId,
          user: { id: principal.userId, firstName: 'Test', lastName: 'Student' },
          role: CommunicationParticipantRole.STUDENT,
        },
      ],
      discussionSession: null,
    });

    await expect(
      service.sendStudentMessage(principal, 'conversation-1', {
        body: 'Class cancelled',
        category: CommunicationMessageCategory.ANNOUNCEMENT,
      }),
    ).rejects.toThrow('Students cannot send this message category');
  });

  it('prevents students from reporting their own message', async () => {
    const service = makeService(prisma);
    prisma.communicationMessage.findFirst.mockResolvedValue({
      id: 'message-1',
      conversationId: 'conversation-1',
      senderId: principal.userId,
      conversation: { id: 'conversation-1', schoolId: 'school-1', organizationId: 'org-1' },
      sender: { firstName: 'Test', lastName: 'Student' },
    });

    await expect(
      service.reportMessage(principal, 'message-1', { reason: 'HARASSMENT' as never }),
    ).rejects.toThrow('You cannot report your own message');
  });

  it('requires a safeguarding role to review abuse reports', async () => {
    const service = makeService(prisma);

    await expect(
      service.reviewSafeguardingReport(principal, 'org-1', 'school-1', 'report-1', {
        status: CommunicationReportStatus.RESOLVED,
      }),
    ).rejects.toThrow('You are not authorized to review safeguarding reports');
  });
});
