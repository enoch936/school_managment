import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  CommunicationConsultationStatus,
  CommunicationConversationType,
  CommunicationDiscussionStatus,
  CommunicationMessageCategory,
  CommunicationParticipantRole,
  CommunicationReportStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import {
  DomainException,
  ForbiddenError,
  NotFoundException,
} from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import { STORAGE_SERVICE, StorageService } from '../../infrastructure/storage/storage.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { StudentContext, StudentContextService } from '../student-portal/student-context.service';
import {
  CommunicationAttachmentDto,
  CommunicationAttachmentUploadDto,
  CommunicationQueryDto,
  CommunicationReportQueryDto,
  CreateConsultationDto,
  CreateDirectConversationDto,
  CreateDiscussionSessionDto,
  CreateOfficeHourDto,
  CreateSubjectGroupDto,
  ReportCommunicationDto,
  RespondConsultationDto,
  ReviewCommunicationReportDto,
  SendCommunicationMessageDto,
  UpdateDiscussionSessionStatusDto,
  UpdateOfficeHourDto,
} from './dto/teacher-communication.dto';

const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;
const DOCUMENT_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
const AUDIO_MIME_TYPES = ['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4'];
const SAFEGUARDING_ROLES = new Set([
  'school_owner',
  'school_admin',
  'campus_admin',
  'principal',
  'vice_principal',
  'counselor',
]);

const CATEGORY_LABELS: Record<CommunicationMessageCategory, string> = {
  GENERAL: 'General',
  LESSON: 'Lesson question',
  ASSIGNMENT: 'Assignment question',
  RESULT: 'Result question',
  ASSISTANCE: 'Assistance request',
  FEEDBACK: 'Teacher feedback',
  ANNOUNCEMENT: 'Subject announcement',
  SYSTEM: 'System',
};

const STUDENT_CATEGORIES = new Set<CommunicationMessageCategory>([
  CommunicationMessageCategory.GENERAL,
  CommunicationMessageCategory.LESSON,
  CommunicationMessageCategory.ASSIGNMENT,
  CommunicationMessageCategory.RESULT,
  CommunicationMessageCategory.ASSISTANCE,
]);

const STATUS_LABELS: Record<CommunicationConsultationStatus, string> = {
  REQUESTED: 'Requested',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const REPORT_STATUS_LABELS: Record<CommunicationReportStatus, string> = {
  OPEN: 'Open',
  UNDER_REVIEW: 'Under review',
  RESOLVED: 'Resolved',
  DISMISSED: 'Dismissed',
};

export interface CommunicationPolicy {
  voiceMessages: boolean;
  fileSharing: boolean;
  broaderContact: boolean;
  groupDiscussions: boolean;
}

export interface AssignedSubject {
  id: string;
  name: string;
  code: string;
}

export interface AssignedTeacherContact {
  id: string;
  userId: string;
  name: string;
  subjects: AssignedSubject[];
}

interface StudentActor {
  context: StudentContext;
  teachers: AssignedTeacherContact[];
  policy: CommunicationPolicy;
}

interface TeacherActor {
  id: string;
  userId: string;
  name: string;
  schoolId: string;
  organizationId: string;
  policy: CommunicationPolicy;
}

@Injectable()
export class TeacherCommunicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentContext: StudentContextService,
    private readonly notifications: NotificationsService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  private now(): Date {
    return new Date();
  }

  private userName(user: { firstName: string; lastName: string } | null | undefined): string {
    return user ? `${user.firstName} ${user.lastName}`.trim() : 'Unknown user';
  }

  private isSafeguardingReviewer(principal: AuthPrincipal): boolean {
    if (principal.isPlatformAdmin) return true;
    return principal.memberships.some(
      (membership) => membership.roleKey && SAFEGUARDING_ROLES.has(membership.roleKey),
    );
  }

  private async policy(schoolId: string): Promise<CommunicationPolicy> {
    const record = await this.prisma.schoolPolicy.findUnique({
      where: { schoolId_key: { schoolId, key: 'communication.policy' } },
      select: { value: true },
    });
    const value =
      record?.value && typeof record.value === 'object' && !Array.isArray(record.value)
        ? (record.value as Record<string, unknown>)
        : {};
    return {
      voiceMessages: value.voiceMessages === true,
      fileSharing: value.fileSharing !== false,
      broaderContact: value.broaderContact === true,
      groupDiscussions: value.groupDiscussions !== false,
    };
  }

  private async studentActor(principal: AuthPrincipal): Promise<StudentActor> {
    const context = await this.studentContext.resolve(principal);
    const policy = await this.policy(context.schoolId);
    const teachers = await this.assignedTeachers(context, policy.broaderContact);
    return { context, teachers, policy };
  }

  private async assignedTeachers(
    context: StudentContext,
    includeBroaderContact = false,
  ): Promise<AssignedTeacherContact[]> {
    const assigned = context.classId
      ? await Promise.all([
          this.prisma.teacherAssignment.findMany({
            where: {
              classId: context.classId,
              academicYearId: context.academicYearId ?? undefined,
              OR: [
                { sectionId: null },
                ...(context.sectionId ? [{ sectionId: context.sectionId }] : []),
              ],
              teacher: { status: 'ACTIVE', userId: { not: null } },
            },
            select: {
              subject: { select: { id: true, name: true, code: true } },
              teacher: {
                select: {
                  id: true,
                  userId: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
          }),
          this.prisma.timetableEntry.findMany({
            where: {
              schoolId: context.schoolId,
              classId: context.classId,
              ...(context.sectionId ? { sectionId: context.sectionId } : {}),
              academicYearId: context.academicYearId ?? undefined,
              teacher: { status: 'ACTIVE', userId: { not: null } },
            },
            select: {
              subject: { select: { id: true, name: true, code: true } },
              teacher: {
                select: {
                  id: true,
                  userId: true,
                  firstName: true,
                  lastName: true,
                },
              },
            },
          }),
        ])
      : [[], []];

    const contacts = new Map<string, AssignedTeacherContact>();
    [...assigned[0], ...assigned[1]].forEach((item) => {
      const teacher = item.teacher;
      if (!teacher?.userId) return;
      const current = contacts.get(teacher.id) ?? {
        id: teacher.id,
        userId: teacher.userId,
        name: `${teacher.firstName} ${teacher.lastName}`.trim(),
        subjects: [],
      };
      if (!current.subjects.some((subject) => subject.id === item.subject.id)) {
        current.subjects.push(item.subject);
      }
      contacts.set(teacher.id, current);
    });

    if (!includeBroaderContact) {
      return [...contacts.values()].sort((a, b) => a.name.localeCompare(b.name));
    }

    const broader = await this.prisma.teacher.findMany({
      where: { schoolId: context.schoolId, status: 'ACTIVE', userId: { not: null }, deletedAt: null },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        assignments: {
          where: { teacher: { schoolId: context.schoolId } },
          select: { subject: { select: { id: true, name: true, code: true } } },
        },
      },
    });
    broader.forEach((teacher) => {
      if (!teacher.userId) return;
      const current = contacts.get(teacher.id) ?? {
        id: teacher.id,
        userId: teacher.userId,
        name: `${teacher.firstName} ${teacher.lastName}`.trim(),
        subjects: [],
      };
      teacher.assignments.forEach((assignment) => {
        if (!current.subjects.some((subject) => subject.id === assignment.subject.id)) {
          current.subjects.push(assignment.subject);
        }
      });
      contacts.set(teacher.id, current);
    });
    return [...contacts.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private async teacherActor(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
  ): Promise<TeacherActor> {
    const teacher = await this.prisma.teacher.findFirst({
      where: {
        userId: principal.userId,
        deletedAt: null,
        status: 'ACTIVE',
        ...(schoolId ? { schoolId } : {}),
        school: { organizationId, deletedAt: null },
      },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        schoolId: true,
        school: { select: { organizationId: true } },
      },
    });
    if (!teacher?.userId) {
      throw new ForbiddenError('Only an active teacher can use the teacher communication workspace');
    }
    return {
      id: teacher.id,
      userId: teacher.userId,
      name: `${teacher.firstName} ${teacher.lastName}`.trim(),
      schoolId: teacher.schoolId,
      organizationId: teacher.school.organizationId,
      policy: await this.policy(teacher.schoolId),
    };
  }

  private async assertStudentTeacher(
    actor: StudentActor,
    teacherId: string,
    subjectId?: string,
  ): Promise<AssignedTeacherContact> {
    const teacher = actor.teachers.find((item) => item.id === teacherId);
    if (!teacher) throw new ForbiddenError('You are not assigned to this teacher');
    if (subjectId && !teacher.subjects.some((subject) => subject.id === subjectId)) {
      throw new ForbiddenError('This teacher is not assigned to the selected subject');
    }
    return teacher;
  }

  private directKey(
    schoolId: string,
    teacherId: string,
    studentId: string,
    subjectId?: string | null,
  ): string {
    return `direct:${schoolId}:${teacherId}:${studentId}:${subjectId ?? 'general'}`;
  }

  private async assertStudentConversation(
    actor: StudentActor,
    principal: AuthPrincipal,
    conversationId: string,
  ) {
    const conversation = await this.prisma.communicationConversation.findFirst({
      where: {
        id: conversationId,
        schoolId: actor.context.schoolId,
        deletedAt: null,
        participants: { some: { userId: principal.userId } },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        participants: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        discussionSession: true,
      },
    });
    if (!conversation) throw new NotFoundException('Conversation', conversationId);
    if (conversation.type === CommunicationConversationType.DIRECT && conversation.studentId) {
      if (conversation.studentId !== actor.context.studentId) {
        throw new ForbiddenError('This conversation does not belong to you');
      }
    }
    return conversation;
  }

  private async assertTeacherConversation(actor: TeacherActor, conversationId: string) {
    const conversation = await this.prisma.communicationConversation.findFirst({
      where: {
        id: conversationId,
        schoolId: actor.schoolId,
        deletedAt: null,
        participants: { some: { userId: actor.userId } },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        participants: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
        discussionSession: true,
      },
    });
    if (!conversation) throw new NotFoundException('Conversation', conversationId);
    return conversation;
  }

  private conversationWhereForUser(
    schoolId: string,
    userId: string,
    query: CommunicationQueryDto,
  ): Prisma.CommunicationConversationWhereInput {
    const search = query.search?.trim();
    return {
      schoolId,
      deletedAt: null,
      participants: { some: { userId } },
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: 'insensitive' } },
              { subject: { name: { contains: search, mode: 'insensitive' } } },
              { teacher: { firstName: { contains: search, mode: 'insensitive' } } },
              { teacher: { lastName: { contains: search, mode: 'insensitive' } } },
              {
                participants: {
                  some: {
                    user: {
                      OR: [
                        { firstName: { contains: search, mode: 'insensitive' } },
                        { lastName: { contains: search, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              },
              { messages: { some: { body: { contains: search, mode: 'insensitive' }, deletedAt: null } } },
            ],
          }
        : {}),
    };
  }

  private async conversationSummary(
    conversation: Prisma.CommunicationConversationGetPayload<{
      include: {
        subject: { select: { id: true; name: true; code: true } };
        teacher: { select: { id: true; firstName: true; lastName: true } };
        participants: {
          include: { user: { select: { id: true; firstName: true; lastName: true } } };
        };
        discussionSession: true;
      };
    }>,
    userId: string,
  ) {
    const [lastMessage, unreadCount, pinnedCount] = await Promise.all([
      this.prisma.communicationMessage.findFirst({
        where: { conversationId: conversation.id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: { sender: { select: { id: true, firstName: true, lastName: true } } },
      }),
      this.prisma.communicationMessageReceipt.count({
        where: { userId, readAt: null, message: { conversationId: conversation.id, deletedAt: null } },
      }),
      this.prisma.communicationMessage.count({
        where: { conversationId: conversation.id, isPinned: true, deletedAt: null },
      }),
    ]);

    return {
      id: conversation.id,
      type: conversation.type,
      title: conversation.title,
      subject: conversation.subject,
      teacherName: conversation.teacher
        ? `${conversation.teacher.firstName} ${conversation.teacher.lastName}`.trim()
        : null,
      participants: conversation.participants.map((participant) => ({
        id: participant.user.id,
        name: this.userName(participant.user),
        role: participant.role,
      })),
      lastMessage: lastMessage
        ? {
            id: lastMessage.id,
            body: lastMessage.body,
            category: lastMessage.category,
            senderName: this.userName(lastMessage.sender),
            createdAt: lastMessage.createdAt,
          }
        : null,
      unreadCount,
      pinnedCount,
      isLocked: conversation.isLocked,
      session: conversation.discussionSession
        ? {
            id: conversation.discussionSession.id,
            status: conversation.discussionSession.status,
            startsAt: conversation.discussionSession.startsAt,
            endsAt: conversation.discussionSession.endsAt,
          }
        : null,
      lastMessageAt: conversation.lastMessageAt,
      createdAt: conversation.createdAt,
    };
  }

  private async listConversationsInternal(
    schoolId: string,
    userId: string,
    query: CommunicationQueryDto,
  ) {
    const where = this.conversationWhereForUser(schoolId, userId, query);
    const [items, total] = await Promise.all([
      this.prisma.communicationConversation.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
        include: {
          subject: { select: { id: true, name: true, code: true } },
          teacher: { select: { id: true, firstName: true, lastName: true } },
          participants: {
            include: {
              user: { select: { id: true, firstName: true, lastName: true } },
            },
          },
          discussionSession: true,
        },
      }),
      this.prisma.communicationConversation.count({ where }),
    ]);
    const data = await Promise.all(
      items.map((conversation) => this.conversationSummary(conversation, userId)),
    );
    return paginate(data, total, query.page, query.pageSize);
  }

  private async syncStudentGroups(actor: StudentActor, userId: string): Promise<void> {
    if (!actor.context.classId) return;
    const subjectIds = new Set(
      actor.teachers.flatMap((teacher) => teacher.subjects.map((subject) => subject.id)),
    );
    if (!subjectIds.size) return;
    const conversations = await this.prisma.communicationConversation.findMany({
      where: {
        schoolId: actor.context.schoolId,
        deletedAt: null,
        classId: actor.context.classId,
        subjectId: { in: [...subjectIds] },
        type: {
          in: [
            CommunicationConversationType.SUBJECT_GROUP,
            CommunicationConversationType.DISCUSSION_SESSION,
          ],
        },
        OR: [{ sectionId: null }, ...(actor.context.sectionId ? [{ sectionId: actor.context.sectionId }] : [])],
      },
      select: { id: true },
    });
    if (!conversations.length) return;
    await this.prisma.communicationParticipant.createMany({
      data: conversations.map((conversation) => ({
        conversationId: conversation.id,
        userId,
        role: CommunicationParticipantRole.STUDENT,
      })),
      skipDuplicates: true,
    });
  }

  private async attachmentViews(
    value: Prisma.JsonValue | undefined,
    viewerId: string,
  ): Promise<
    Array<{
      key: string;
      name: string;
      mimeType: string | null;
      sizeBytes: number | null;
      url: string | null;
      isVoice: boolean;
    }>
  > {
    if (!Array.isArray(value)) return [];
    return Promise.all(
      value.map(async (item) => {
        const record = (item ?? {}) as Record<string, unknown>;
        const key = typeof record.key === 'string' ? record.key : String(item ?? '');
        const mimeType = typeof record.mimeType === 'string' ? record.mimeType : null;
        return {
          key,
          name: typeof record.name === 'string' ? record.name : 'Attachment',
          mimeType,
          sizeBytes: typeof record.sizeBytes === 'number' ? record.sizeBytes : null,
          url: key ? await this.storage.getSignedDownloadUrl(key, 300, viewerId) : null,
          isVoice:
            record.isVoice === true || Boolean(mimeType && AUDIO_MIME_TYPES.includes(mimeType)),
        };
      }),
    );
  }

  private async messageView(
    message: {
      id: string;
      senderId: string;
      body: string;
      category: CommunicationMessageCategory;
      attachments: Prisma.JsonValue;
      isPinned: boolean;
      pinnedAt: Date | null;
      createdAt: Date;
      sender: { firstName: string; lastName: string };
      receipts: Array<{ userId: string; deliveredAt: Date | null; readAt: Date | null }>;
    },
    userId: string,
  ) {
    const receipts = message.receipts.filter((receipt) => receipt.userId !== message.senderId);
    const deliveryState =
      message.senderId !== userId
        ? 'RECEIVED'
        : receipts.length === 0 || receipts.every((receipt) => receipt.readAt)
          ? receipts.length === 0
            ? 'SENT'
            : 'READ'
          : receipts.every((receipt) => receipt.deliveredAt || receipt.readAt)
            ? 'DELIVERED'
            : 'SENT';
    return {
      id: message.id,
      body: message.body,
      category: message.category,
      categoryLabel: CATEGORY_LABELS[message.category],
      attachments: await this.attachmentViews(message.attachments, userId),
      isPinned: message.isPinned,
      pinnedAt: message.pinnedAt,
      createdAt: message.createdAt,
      sender: {
        id: message.senderId,
        name: this.userName(message.sender),
        isMine: message.senderId === userId,
      },
      deliveryState,
      deliveredAt: receipts.every((receipt) => receipt.deliveredAt || receipt.readAt)
        ? (receipts[0]?.deliveredAt ?? null)
        : null,
      readAt: receipts.length > 0 && receipts.every((receipt) => receipt.readAt)
        ? (receipts[0]?.readAt ?? null)
        : null,
    };
  }

  private async conversationDetail(
    conversation: Awaited<ReturnType<TeacherCommunicationService['assertStudentConversation']>>,
    userId: string,
    query: CommunicationQueryDto,
  ) {
    await this.prisma.communicationMessageReceipt.updateMany({
      where: {
        userId,
        deliveredAt: null,
        message: { conversationId: conversation.id, deletedAt: null },
      },
      data: { deliveredAt: this.now() },
    });

    const where: Prisma.CommunicationMessageWhereInput = {
      conversationId: conversation.id,
      deletedAt: null,
      ...(query.search?.trim()
        ? { body: { contains: query.search.trim(), mode: 'insensitive' } }
        : {}),
    };
    const [messages, total, pinned] = await Promise.all([
      this.prisma.communicationMessage.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { firstName: true, lastName: true } },
          receipts: { select: { userId: true, deliveredAt: true, readAt: true } },
        },
      }),
      this.prisma.communicationMessage.count({ where }),
      this.prisma.communicationMessage.findMany({
        where: { conversationId: conversation.id, isPinned: true, deletedAt: null },
        orderBy: { pinnedAt: 'desc' },
        take: 20,
        include: {
          sender: { select: { firstName: true, lastName: true } },
          receipts: { select: { userId: true, deliveredAt: true, readAt: true } },
        },
      }),
    ]);

    const participant = conversation.participants.find((item) => item.userId === userId);
    const ascending = [...messages].reverse();
    const summary = await this.conversationSummary(conversation, userId);
    return {
      ...summary,
      participation: {
        role: participant?.role ?? null,
        lastReadAt: participant?.lastReadAt ?? null,
        isMuted: participant?.isMuted ?? false,
      },
      messages: await Promise.all(ascending.map((message) => this.messageView(message, userId))),
      pinnedMessages: await Promise.all(pinned.map((message) => this.messageView(message, userId))),
      messagesMeta: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  private assertAttachments(
    attachments: CommunicationAttachmentDto[] | undefined,
    userId: string,
    policy: CommunicationPolicy,
  ): void {
    for (const attachment of attachments ?? []) {
      if (!attachment.key.startsWith(`private/${userId}/`)) {
        throw new DomainException(
          'INVALID_ATTACHMENT',
          'One or more attachments were not uploaded by your account',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (attachment.sizeBytes < 1 || attachment.sizeBytes > MAX_ATTACHMENT_BYTES) {
        throw new DomainException(
          'INVALID_ATTACHMENT_SIZE',
          'Attachments must be between 1 byte and 4 MiB',
          HttpStatus.BAD_REQUEST,
        );
      }
      const isAudio = AUDIO_MIME_TYPES.includes(attachment.mimeType);
      if (isAudio) {
        if (!policy.voiceMessages) {
          throw new DomainException(
            'VOICE_MESSAGES_DISABLED',
            'Voice messages are not enabled by school policy',
            HttpStatus.FORBIDDEN,
          );
        }
        if (attachment.isVoice !== true && attachment.mimeType !== 'audio/webm') {
          throw new DomainException(
            'INVALID_VOICE_MESSAGE',
            'Audio attachments must be marked as voice messages',
            HttpStatus.BAD_REQUEST,
          );
        }
      } else if (!DOCUMENT_MIME_TYPES.includes(attachment.mimeType)) {
        throw new DomainException(
          'INVALID_ATTACHMENT_TYPE',
          'Only PDF, PNG, JPEG and WebP files can be shared',
          HttpStatus.BAD_REQUEST,
        );
      } else if (!policy.fileSharing) {
        throw new DomainException(
          'FILE_SHARING_DISABLED',
          'File sharing is not enabled by school policy',
          HttpStatus.FORBIDDEN,
        );
      }
    }
  }

  private assertMessageCategory(
    category: CommunicationMessageCategory,
    role: CommunicationParticipantRole,
  ): void {
    if (category === CommunicationMessageCategory.SYSTEM) {
      throw new ForbiddenError('System messages cannot be created by users');
    }
    if (
      role === CommunicationParticipantRole.STUDENT &&
      !STUDENT_CATEGORIES.has(category)
    ) {
      throw new ForbiddenError('Students cannot send this message category');
    }
    if (
      category === CommunicationMessageCategory.ANNOUNCEMENT &&
      role !== CommunicationParticipantRole.TEACHER
    ) {
      throw new ForbiddenError('Only teachers can post subject announcements');
    }
  }

  private async assertNoBlock(
    schoolId: string,
    senderId: string,
    recipientIds: string[],
  ): Promise<void> {
    if (!recipientIds.length) return;
    const block = await this.prisma.communicationBlock.findFirst({
      where: {
        schoolId,
        isActive: true,
        OR: [
          { blockerId: senderId, blockedUserId: { in: recipientIds } },
          { blockedUserId: senderId, blockerId: { in: recipientIds } },
        ],
      },
      select: { id: true },
    });
    if (block) {
      throw new ForbiddenError('Communication with this user is blocked');
    }
  }

  private async notifyUsers(
    userIds: string[],
    input: { type: string; title: string; body?: string; data?: Record<string, unknown> },
  ): Promise<void> {
    const unique = [...new Set(userIds)].filter(Boolean);
    await Promise.all(
      unique.map((userId) =>
        this.notifications.create({
          userId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data,
        }),
      ),
    );
  }

  private async sendMessageCore(
    principal: AuthPrincipal,
    conversationId: string,
    dto: SendCommunicationMessageDto,
    actor: {
      userId: string;
      name: string;
      role: CommunicationParticipantRole;
      policy: CommunicationPolicy;
      schoolId: string;
    },
  ) {
    const conversation = await this.prisma.communicationConversation.findFirst({
      where: {
        id: conversationId,
        schoolId: actor.schoolId,
        deletedAt: null,
        participants: { some: { userId: actor.userId } },
      },
      include: {
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        discussionSession: true,
      },
    });
    if (!conversation) throw new NotFoundException('Conversation', conversationId);
    if (conversation.isLocked) {
      throw new ForbiddenError('This conversation is locked by school safeguarding');
    }

    const category = dto.category ?? CommunicationMessageCategory.GENERAL;
    this.assertMessageCategory(category, actor.role);
    const body = dto.body?.trim() ?? '';
    const attachments = dto.attachments ?? [];
    if (!body && !attachments.length) {
      throw new DomainException(
        'EMPTY_MESSAGE',
        'Write a message or attach a permitted file',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (body.length > 5000) {
      throw new DomainException(
        'MESSAGE_TOO_LONG',
        'Messages cannot exceed 5000 characters',
        HttpStatus.BAD_REQUEST,
      );
    }
    this.assertAttachments(attachments, actor.userId, actor.policy);

    const recipientIds = conversation.participants
      .map((participant) => participant.userId)
      .filter((userId) => userId !== actor.userId);
    await this.assertNoBlock(actor.schoolId, actor.userId, recipientIds);

    if (conversation.type === CommunicationConversationType.DISCUSSION_SESSION) {
      const session = conversation.discussionSession;
      if (!session) {
        throw new ForbiddenError('This discussion session is not active');
      }
      const now = this.now();
      const active =
        session.status === CommunicationDiscussionStatus.LIVE ||
        (session.status === CommunicationDiscussionStatus.SCHEDULED &&
          now >= session.startsAt &&
          now <= session.endsAt);
      if (!active && actor.role !== CommunicationParticipantRole.TEACHER) {
        throw new ForbiddenError('This discussion session is not open for messages');
      }
      if (
        session.status === CommunicationDiscussionStatus.CANCELLED ||
        session.status === CommunicationDiscussionStatus.ENDED
      ) {
        throw new ForbiddenError('This discussion session has ended');
      }
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.communicationMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: actor.userId,
          body,
          category,
          attachments: attachments as unknown as Prisma.InputJsonValue,
        },
        include: {
          sender: { select: { firstName: true, lastName: true } },
          receipts: { select: { userId: true, deliveredAt: true, readAt: true } },
        },
      });
      if (recipientIds.length) {
        await tx.communicationMessageReceipt.createMany({
          data: recipientIds.map((userId) => ({
            messageId: created.id,
            userId,
          })),
          skipDuplicates: true,
        });
      }
      await tx.communicationConversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: created.createdAt },
      });
      return created;
    });

    await this.notifyUsers(recipientIds, {
      type: 'COMMUNICATION_MESSAGE',
      title: `${actor.name}: ${CATEGORY_LABELS[category]}`,
      body: body ? body.slice(0, 500) : 'Sent an attachment',
      data: {
        conversationId: conversation.id,
        messageId: message.id,
        schoolId: actor.schoolId,
      },
    });

    return this.messageView({ ...message, receipts: [] }, actor.userId);
  }

  async getStudentOverview(principal: AuthPrincipal) {
    const actor = await this.studentActor(principal);
    await this.syncStudentGroups(actor, principal.userId);
    const [conversations, officeHours, consultations, notifications] = await Promise.all([
      this.listConversationsInternal(
        actor.context.schoolId,
        principal.userId,
        Object.assign(new CommunicationQueryDto(), { pageSize: 100 }),
      ),
      this.studentOfficeHours(actor),
      this.prisma.communicationConsultation.findMany({
        where: { studentId: actor.context.studentId, schoolId: actor.context.schoolId },
        orderBy: { scheduledAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({
        where: { userId: principal.userId, readAt: null },
      }),
    ]);
    return {
      student: {
        id: actor.context.studentId,
        name: actor.context.studentName,
        className: actor.context.className,
        sectionName: actor.context.sectionName,
      },
      policy: actor.policy,
      unreadNotifications: notifications,
      teachers: actor.teachers,
      conversations: conversations.data,
      officeHours,
      consultations: consultations.map((consultation) => this.consultationView(consultation)),
    };
  }

  async listStudentConversations(principal: AuthPrincipal, query: CommunicationQueryDto) {
    const actor = await this.studentActor(principal);
    await this.syncStudentGroups(actor, principal.userId);
    return this.listConversationsInternal(actor.context.schoolId, principal.userId, query);
  }

  async getStudentConversation(
    principal: AuthPrincipal,
    conversationId: string,
    query: CommunicationQueryDto,
  ) {
    const actor = await this.studentActor(principal);
    const conversation = await this.assertStudentConversation(
      actor,
      principal,
      conversationId,
    );
    return this.conversationDetail(conversation, principal.userId, query);
  }

  async createStudentDirectConversation(
    principal: AuthPrincipal,
    dto: CreateDirectConversationDto,
  ) {
    const actor = await this.studentActor(principal);
    const teacher = await this.assertStudentTeacher(actor, dto.teacherId, dto.subjectId);
    if (!teacher.userId) throw new ForbiddenError('This teacher cannot receive messages');
    const key = this.directKey(
      actor.context.schoolId,
      teacher.id,
      actor.context.studentId,
      dto.subjectId,
    );
    const blocked = await this.prisma.communicationBlock.findFirst({
      where: {
        schoolId: actor.context.schoolId,
        isActive: true,
        OR: [
          { blockerId: principal.userId, blockedUserId: teacher.userId },
          { blockedUserId: principal.userId, blockerId: teacher.userId },
        ],
      },
      select: { id: true },
    });
    if (blocked) throw new ForbiddenError('Communication with this teacher is blocked');

    const subject = dto.subjectId
      ? teacher.subjects.find((item) => item.id === dto.subjectId)
      : null;
    const conversation = await this.prisma.communicationConversation.upsert({
      where: { directKey: key },
      update: {},
      create: {
        schoolId: actor.context.schoolId,
        organizationId: actor.context.organizationId,
        type: CommunicationConversationType.DIRECT,
        title: subject ? `${subject.name} conversation` : `Conversation with ${teacher.name}`,
        subjectId: dto.subjectId,
        teacherId: teacher.id,
        studentId: actor.context.studentId,
        classId: actor.context.classId,
        sectionId: actor.context.sectionId,
        directKey: key,
        createdById: principal.userId,
        participants: {
          create: [
            { userId: principal.userId, role: CommunicationParticipantRole.STUDENT },
            { userId: teacher.userId, role: CommunicationParticipantRole.TEACHER },
          ],
        },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        discussionSession: true,
      },
    });

    if (dto.initialMessage?.trim()) {
      await this.sendMessageCore(
        principal,
        conversation.id,
        {
          body: dto.initialMessage,
          category: dto.category ?? CommunicationMessageCategory.GENERAL,
        },
        {
          userId: principal.userId,
          name: actor.context.studentName,
          role: CommunicationParticipantRole.STUDENT,
          policy: actor.policy,
          schoolId: actor.context.schoolId,
        },
      );
    }
    return this.conversationSummary(conversation, principal.userId);
  }

  async sendStudentMessage(
    principal: AuthPrincipal,
    conversationId: string,
    dto: SendCommunicationMessageDto,
  ) {
    const actor = await this.studentActor(principal);
    await this.assertStudentConversation(actor, principal, conversationId);
    return this.sendMessageCore(principal, conversationId, dto, {
      userId: principal.userId,
      name: actor.context.studentName,
      role: CommunicationParticipantRole.STUDENT,
      policy: actor.policy,
      schoolId: actor.context.schoolId,
    });
  }

  async markStudentConversationRead(principal: AuthPrincipal, conversationId: string) {
    const actor = await this.studentActor(principal);
    await this.assertStudentConversation(actor, principal, conversationId);
    const now = this.now();
    await this.prisma.$transaction([
      this.prisma.communicationMessageReceipt.updateMany({
        where: {
          userId: principal.userId,
          readAt: null,
          message: { conversationId, deletedAt: null },
        },
        data: { readAt: now, deliveredAt: now },
      }),
      this.prisma.communicationParticipant.updateMany({
        where: { conversationId, userId: principal.userId },
        data: { lastReadAt: now },
      }),
    ]);
    return { conversationId, readAt: now };
  }

  private async studentOfficeHours(actor: StudentActor) {
    const teacherIds = actor.teachers.map((teacher) => teacher.id);
    const subjectIds = actor.teachers.flatMap((teacher) =>
      teacher.subjects.map((subject) => subject.id),
    );
    if (!teacherIds.length) return [];
    const items = await this.prisma.communicationOfficeHour.findMany({
      where: {
        schoolId: actor.context.schoolId,
        teacherId: { in: teacherIds },
        isActive: true,
        OR: [{ subjectId: null }, { subjectId: { in: subjectIds } }],
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
      },
    });
    return items.map((item) => this.officeHourView(item));
  }

  async listStudentOfficeHours(principal: AuthPrincipal) {
    const actor = await this.studentActor(principal);
    return this.studentOfficeHours(actor);
  }

  async requestConsultation(principal: AuthPrincipal, dto: CreateConsultationDto) {
    const actor = await this.studentActor(principal);
    const teacher = await this.assertStudentTeacher(actor, dto.teacherId, dto.subjectId);
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= this.now()) {
      throw new DomainException(
        'INVALID_CONSULTATION_TIME',
        'Choose a future consultation time',
        HttpStatus.BAD_REQUEST,
      );
    }
    const consultation = await this.prisma.communicationConsultation.create({
      data: {
        schoolId: actor.context.schoolId,
        studentId: actor.context.studentId,
        teacherId: teacher.id,
        subjectId: dto.subjectId,
        requestedById: principal.userId,
        scheduledAt,
        durationMinutes: dto.durationMinutes ?? 30,
        mode: dto.mode ?? 'IN_PERSON',
        location: dto.location,
        topic: dto.topic,
        status: CommunicationConsultationStatus.REQUESTED,
      },
    });
    if (teacher.userId) {
      await this.notifyUsers([teacher.userId], {
        type: 'CONSULTATION_REQUESTED',
        title: 'New consultation request',
        body: `${actor.context.studentName}: ${dto.topic}`,
        data: { consultationId: consultation.id, schoolId: actor.context.schoolId },
      });
    }
    return this.consultationView(consultation);
  }

  async listStudentConsultations(principal: AuthPrincipal) {
    const context = await this.studentContext.resolve(principal);
    const items = await this.prisma.communicationConsultation.findMany({
      where: { studentId: context.studentId, schoolId: context.schoolId },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
      include: {
        teacher: { select: { firstName: true, lastName: true } },
        subject: { select: { name: true } },
      },
    });
    return items.map((item) => this.consultationView(item));
  }

  async cancelStudentConsultation(principal: AuthPrincipal, consultationId: string) {
    const context = await this.studentContext.resolve(principal);
    const consultation = await this.prisma.communicationConsultation.findFirst({
      where: { id: consultationId, studentId: context.studentId, schoolId: context.schoolId },
    });
    if (!consultation) throw new NotFoundException('Consultation', consultationId);
    if (
      consultation.status === CommunicationConsultationStatus.COMPLETED ||
      consultation.status === CommunicationConsultationStatus.DECLINED
    ) {
      throw new DomainException(
        'CONSULTATION_FINAL',
        'This consultation can no longer be cancelled',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.communicationConsultation.update({
      where: { id: consultation.id },
      data: { status: CommunicationConsultationStatus.CANCELLED },
    });
  }

  async uploadAttachment(principal: AuthPrincipal, dto: CommunicationAttachmentUploadDto) {
    const schoolId = principal.activeSchoolId;
    if (!schoolId) throw new ForbiddenError('An active school is required');
    const policy = await this.policy(schoolId);
    const isVoice = dto.isVoice === true || AUDIO_MIME_TYPES.includes(dto.mimeType);
    if (isVoice && !policy.voiceMessages) {
      throw new DomainException(
        'VOICE_MESSAGES_DISABLED',
        'Voice messages are not enabled by school policy',
        HttpStatus.FORBIDDEN,
      );
    }
    if (!isVoice && !policy.fileSharing) {
      throw new DomainException(
        'FILE_SHARING_DISABLED',
        'File sharing is not enabled by school policy',
        HttpStatus.FORBIDDEN,
      );
    }
    const buffer = Buffer.from(dto.contentBase64, 'base64');
    if (!buffer.length || buffer.length > MAX_ATTACHMENT_BYTES) {
      throw new DomainException(
        'INVALID_ATTACHMENT_SIZE',
        'Attachments must be between 1 byte and 4 MiB',
        HttpStatus.BAD_REQUEST,
      );
    }
    const uploaded = await this.storage.upload(buffer, dto.filename, dto.mimeType, {
      folder: 'private',
      allowedMimeTypes: isVoice ? AUDIO_MIME_TYPES : DOCUMENT_MIME_TYPES,
      maxSizeBytes: MAX_ATTACHMENT_BYTES,
      isSensitive: true,
      ownerId: principal.userId,
    });
    return {
      key: uploaded.key,
      name: dto.filename,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      isVoice,
      url: await this.storage.getSignedDownloadUrl(uploaded.key, 300, principal.userId),
    };
  }

  async reportMessage(
    principal: AuthPrincipal,
    messageId: string,
    dto: ReportCommunicationDto,
  ) {
    const message = await this.prisma.communicationMessage.findFirst({
      where: {
        id: messageId,
        deletedAt: null,
        conversation: {
          deletedAt: null,
          participants: { some: { userId: principal.userId } },
        },
      },
      include: {
        conversation: { select: { id: true, schoolId: true, organizationId: true } },
        sender: { select: { firstName: true, lastName: true } },
      },
    });
    if (!message) throw new NotFoundException('Message', messageId);
    if (message.senderId === principal.userId) {
      throw new DomainException(
        'OWN_MESSAGE_REPORT',
        'You cannot report your own message',
        HttpStatus.BAD_REQUEST,
      );
    }
    const existing = await this.prisma.communicationReport.findFirst({
      where: {
        messageId,
        reportedById: principal.userId,
        status: { in: [CommunicationReportStatus.OPEN, CommunicationReportStatus.UNDER_REVIEW] },
      },
      select: { id: true },
    });
    if (existing) {
      throw new DomainException(
        'REPORT_ALREADY_OPEN',
        'This message has already been reported and is awaiting review',
        HttpStatus.CONFLICT,
      );
    }
    const [report] = await this.prisma.$transaction(async (tx) => {
      const created = await tx.communicationReport.create({
        data: {
          schoolId: message.conversation.schoolId,
          conversationId: message.conversationId,
          messageId: message.id,
          reportedById: principal.userId,
          reportedUserId: message.senderId,
          reason: dto.reason,
          details: dto.details,
        },
      });
      if (dto.blockUser) {
        await tx.communicationBlock.upsert({
          where: {
            schoolId_blockerId_blockedUserId: {
              schoolId: message.conversation.schoolId,
              blockerId: principal.userId,
              blockedUserId: message.senderId,
            },
          },
          update: { isActive: true, reason: dto.reason },
          create: {
            schoolId: message.conversation.schoolId,
            blockerId: principal.userId,
            blockedUserId: message.senderId,
            reason: dto.reason,
          },
        });
      }
      return [created];
    });
    const admins = await this.safeguardingAdminIds(
      message.conversation.organizationId,
      message.conversation.schoolId,
    );
    await this.notifyUsers(admins, {
      type: 'COMMUNICATION_REPORT',
      title: 'Inappropriate communication reported',
      body: dto.details?.slice(0, 500) ?? dto.reason,
      data: { reportId: report.id, schoolId: message.conversation.schoolId },
    });
    return this.reportView(report, principal.userId);
  }

  async blockUser(principal: AuthPrincipal, userId: string) {
    const context = await this.studentContext.resolve(principal);
    if (userId === principal.userId) {
      throw new DomainException('SELF_BLOCK', 'You cannot block yourself');
    }
    const user = await this.prisma.user.findFirst({
      where: {
        id: userId,
        memberships: { some: { organizationId: context.organizationId } },
      },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User', userId);
    return this.prisma.communicationBlock.upsert({
      where: {
        schoolId_blockerId_blockedUserId: {
          schoolId: context.schoolId,
          blockerId: principal.userId,
          blockedUserId: userId,
        },
      },
      update: { isActive: true },
      create: {
        schoolId: context.schoolId,
        blockerId: principal.userId,
        blockedUserId: userId,
      },
    });
  }

  async unblockUser(principal: AuthPrincipal, userId: string) {
    const context = await this.studentContext.resolve(principal);
    await this.prisma.communicationBlock.updateMany({
      where: {
        schoolId: context.schoolId,
        blockerId: principal.userId,
        blockedUserId: userId,
      },
      data: { isActive: false },
    });
    return { userId, blocked: false };
  }

  async listTeacherOverview(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const [conversations, officeHours, sessions, consultations, notifications, assignments] =
      await Promise.all([
        this.listConversationsInternal(
          actor.schoolId,
          actor.userId,
          Object.assign(new CommunicationQueryDto(), { pageSize: 100 }),
        ),
        this.prisma.communicationOfficeHour.findMany({
          where: { schoolId: actor.schoolId, teacherId: actor.id },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
          include: { subject: { select: { id: true, name: true, code: true } } },
        }),
        this.prisma.communicationDiscussionSession.findMany({
          where: { schoolId: actor.schoolId, teacherId: actor.id },
          orderBy: { startsAt: 'desc' },
          take: 50,
          include: {
            subject: { select: { id: true, name: true, code: true } },
            conversation: { select: { id: true, title: true, isLocked: true } },
          },
        }),
        this.prisma.communicationConsultation.findMany({
          where: { schoolId: actor.schoolId, teacherId: actor.id },
          orderBy: { scheduledAt: 'desc' },
          take: 50,
          include: {
            subject: { select: { name: true } },
          },
        }),
        this.prisma.notification.count({
          where: { userId: principal.userId, readAt: null },
        }),
        this.prisma.teacherAssignment.findMany({
          where: { teacherId: actor.id },
          orderBy: [{ subject: { name: 'asc' } }, { classId: 'asc' }],
          select: {
            subject: { select: { id: true, name: true, code: true } },
            classId: true,
            sectionId: true,
          },
        }),
      ]);
    const classIds = [...new Set(assignments.map((assignment) => assignment.classId))];
    const sectionIds = [
      ...new Set(
        assignments
          .map((assignment) => assignment.sectionId)
          .filter((sectionId): sectionId is string => Boolean(sectionId)),
      ),
    ];
    const [classes, sections] = await Promise.all([
      classIds.length
        ? this.prisma.class.findMany({
            where: { id: { in: classIds }, schoolId: actor.schoolId },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
      sectionIds.length
        ? this.prisma.section.findMany({
            where: { id: { in: sectionIds }, schoolId: actor.schoolId },
            select: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);
    const classMap = new Map(classes.map((item) => [item.id, item]));
    const sectionMap = new Map(sections.map((item) => [item.id, item]));
    return {
      teacher: {
        id: actor.id,
        userId: actor.userId,
        name: actor.name,
      },
      policy: actor.policy,
      unreadNotifications: notifications,
      assignments: assignments.flatMap((assignment) => {
        const assignedClass = classMap.get(assignment.classId);
        if (!assignedClass) return [];
        return [
          {
            subject: assignment.subject,
            class: assignedClass,
            section: assignment.sectionId ? (sectionMap.get(assignment.sectionId) ?? null) : null,
          },
        ];
      }),
      conversations: conversations.data,
      officeHours: officeHours.map((item) => this.officeHourView(item)),
      sessions: sessions.map((item) => this.sessionView(item)),
      consultations: consultations.map((item) => this.consultationView(item)),
    };
  }

  async listTeacherConversations(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    query: CommunicationQueryDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    return this.listConversationsInternal(actor.schoolId, actor.userId, query);
  }

  async getTeacherConversation(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    conversationId: string,
    query: CommunicationQueryDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const conversation = await this.assertTeacherConversation(actor, conversationId);
    return this.conversationDetail(conversation, principal.userId, query);
  }

  async sendTeacherMessage(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    conversationId: string,
    dto: SendCommunicationMessageDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    await this.assertTeacherConversation(actor, conversationId);
    return this.sendMessageCore(principal, conversationId, dto, {
      userId: principal.userId,
      name: actor.name,
      role: CommunicationParticipantRole.TEACHER,
      policy: actor.policy,
      schoolId: actor.schoolId,
    });
  }

  async markTeacherConversationRead(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    conversationId: string,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    await this.assertTeacherConversation(actor, conversationId);
    const now = this.now();
    await this.prisma.$transaction([
      this.prisma.communicationMessageReceipt.updateMany({
        where: {
          userId: principal.userId,
          readAt: null,
          message: { conversationId, deletedAt: null },
        },
        data: { readAt: now, deliveredAt: now },
      }),
      this.prisma.communicationParticipant.updateMany({
        where: { conversationId, userId: principal.userId },
        data: { lastReadAt: now },
      }),
    ]);
    return { conversationId, readAt: now };
  }

  async pinTeacherMessage(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    conversationId: string,
    messageId: string,
    pinned: boolean,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const conversation = await this.assertTeacherConversation(actor, conversationId);
    if (conversation.teacherId !== actor.id) {
      throw new ForbiddenError('Only the conversation teacher can pin messages');
    }
    const message = await this.prisma.communicationMessage.findFirst({
      where: { id: messageId, conversationId, deletedAt: null },
      select: { id: true },
    });
    if (!message) throw new NotFoundException('Message', messageId);
    return this.prisma.communicationMessage.update({
      where: { id: message.id },
      data: {
        isPinned: pinned,
        pinnedAt: pinned ? this.now() : null,
        pinnedById: pinned ? principal.userId : null,
      },
    });
  }

  private async assertTeacherAssignment(
    actor: TeacherActor,
    subjectId: string,
    classId: string,
    sectionId?: string,
  ) {
    const assignment = await this.prisma.teacherAssignment.findFirst({
      where: {
        teacherId: actor.id,
        subjectId,
        classId,
        OR: [{ sectionId: null }, ...(sectionId ? [{ sectionId }] : [])],
      },
      select: { id: true },
    });
    if (!assignment) {
      throw new ForbiddenError('You are not assigned to teach this subject for the selected class');
    }
  }

  private async addClassParticipants(conversationId: string, classId: string, sectionId?: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        classId,
        ...(sectionId ? { sectionId } : {}),
        status: 'ACTIVE',
        student: { deletedAt: null, userId: { not: null } },
      },
      select: { student: { select: { userId: true } } },
    });
    const userIds = enrollments
      .map((enrollment) => enrollment.student.userId)
      .filter((userId): userId is string => Boolean(userId));
    if (userIds.length) {
      await this.prisma.communicationParticipant.createMany({
        data: [...new Set(userIds)].map((userId) => ({
          conversationId,
          userId,
          role: CommunicationParticipantRole.STUDENT,
        })),
        skipDuplicates: true,
      });
    }
  }

  async createSubjectGroup(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    dto: CreateSubjectGroupDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    if (!actor.policy.groupDiscussions) {
      throw new DomainException(
        'GROUP_DISCUSSIONS_DISABLED',
        'Subject group discussions are not enabled by school policy',
        HttpStatus.FORBIDDEN,
      );
    }
    await this.assertTeacherAssignment(actor, dto.subjectId, dto.classId, dto.sectionId);
    const subject = await this.prisma.subject.findFirst({
      where: { id: dto.subjectId, schoolId: actor.schoolId, deletedAt: null },
      select: { name: true, code: true },
    });
    if (!subject) throw new NotFoundException('Subject', dto.subjectId);
    const existing = await this.prisma.communicationConversation.findFirst({
      where: {
        schoolId: actor.schoolId,
        deletedAt: null,
        type: CommunicationConversationType.SUBJECT_GROUP,
        teacherId: actor.id,
        subjectId: dto.subjectId,
        classId: dto.classId,
        sectionId: dto.sectionId ?? null,
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        discussionSession: true,
      },
    });
    if (existing) return this.conversationSummary(existing, principal.userId);

    const conversation = await this.prisma.communicationConversation.create({
      data: {
        schoolId: actor.schoolId,
        organizationId: actor.organizationId,
        type: CommunicationConversationType.SUBJECT_GROUP,
        title: dto.title ?? `${subject.name} subject group`,
        subjectId: dto.subjectId,
        teacherId: actor.id,
        classId: dto.classId,
        sectionId: dto.sectionId,
        createdById: principal.userId,
        participants: {
          create: [{ userId: actor.userId, role: CommunicationParticipantRole.TEACHER }],
        },
      },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        participants: {
          include: { user: { select: { id: true, firstName: true, lastName: true } } },
        },
        discussionSession: true,
      },
    });
    await this.addClassParticipants(conversation.id, dto.classId, dto.sectionId);
    return this.conversationSummary(conversation, principal.userId);
  }

  async listTeacherOfficeHours(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const items = await this.prisma.communicationOfficeHour.findMany({
      where: { schoolId: actor.schoolId, teacherId: actor.id },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: { subject: { select: { id: true, name: true, code: true } } },
    });
    return items.map((item) => this.officeHourView(item));
  }

  private validateOfficeHour(dto: CreateOfficeHourDto): void {
    if (dto.startTime >= dto.endTime) {
      throw new DomainException(
        'INVALID_OFFICE_HOURS',
        'Office hour end time must be after the start time',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async createOfficeHour(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    dto: CreateOfficeHourDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    this.validateOfficeHour(dto);
    if (dto.subjectId) {
      const assigned = await this.prisma.teacherAssignment.findFirst({
        where: { teacherId: actor.id, subjectId: dto.subjectId },
        select: { id: true },
      });
      if (!assigned) throw new ForbiddenError('You are not assigned to this subject');
    }
    const officeHour = await this.prisma.communicationOfficeHour.create({
      data: {
        schoolId: actor.schoolId,
        teacherId: actor.id,
        subjectId: dto.subjectId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        mode: dto.mode ?? 'IN_PERSON',
        location: dto.location,
        notes: dto.notes,
        isActive: dto.isActive ?? true,
      },
      include: { subject: { select: { id: true, name: true, code: true } } },
    });
    return this.officeHourView(officeHour);
  }

  async updateOfficeHour(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    officeHourId: string,
    dto: UpdateOfficeHourDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    this.validateOfficeHour(dto);
    const officeHour = await this.prisma.communicationOfficeHour.findFirst({
      where: { id: officeHourId, schoolId: actor.schoolId, teacherId: actor.id },
    });
    if (!officeHour) throw new NotFoundException('Office hour', officeHourId);
    if (dto.subjectId) {
      const assigned = await this.prisma.teacherAssignment.findFirst({
        where: { teacherId: actor.id, subjectId: dto.subjectId },
        select: { id: true },
      });
      if (!assigned) throw new ForbiddenError('You are not assigned to this subject');
    }
    const updated = await this.prisma.communicationOfficeHour.update({
      where: { id: officeHour.id },
      data: {
        subjectId: dto.subjectId ?? null,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
        mode: dto.mode ?? officeHour.mode,
        location: dto.location,
        notes: dto.notes,
        isActive: dto.isActive ?? officeHour.isActive,
      },
      include: { subject: { select: { id: true, name: true, code: true } } },
    });
    return this.officeHourView(updated);
  }

  async deleteOfficeHour(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    officeHourId: string,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const officeHour = await this.prisma.communicationOfficeHour.findFirst({
      where: { id: officeHourId, schoolId: actor.schoolId, teacherId: actor.id },
      select: { id: true },
    });
    if (!officeHour) throw new NotFoundException('Office hour', officeHourId);
    await this.prisma.communicationOfficeHour.delete({ where: { id: officeHour.id } });
    return { id: officeHour.id, deleted: true };
  }

  async createDiscussionSession(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    dto: CreateDiscussionSessionDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    if (!actor.policy.groupDiscussions) {
      throw new DomainException(
        'GROUP_DISCUSSIONS_DISABLED',
        'Discussion sessions are not enabled by school policy',
        HttpStatus.FORBIDDEN,
      );
    }
    await this.assertTeacherAssignment(actor, dto.subjectId, dto.classId, dto.sectionId);
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new DomainException(
        'INVALID_SESSION_TIME',
        'Discussion session end time must be after the start time',
        HttpStatus.BAD_REQUEST,
      );
    }
    const conversation = await this.prisma.communicationConversation.create({
      data: {
        schoolId: actor.schoolId,
        organizationId: actor.organizationId,
        type: CommunicationConversationType.DISCUSSION_SESSION,
        title: dto.title,
        subjectId: dto.subjectId,
        teacherId: actor.id,
        classId: dto.classId,
        sectionId: dto.sectionId,
        createdById: principal.userId,
        participants: {
          create: [{ userId: actor.userId, role: CommunicationParticipantRole.TEACHER }],
        },
        discussionSession: {
          create: {
            schoolId: actor.schoolId,
            teacherId: actor.id,
            subjectId: dto.subjectId,
            classId: dto.classId,
            sectionId: dto.sectionId,
            title: dto.title,
            description: dto.description,
            startsAt,
            endsAt,
            status: CommunicationDiscussionStatus.SCHEDULED,
          },
        },
      },
    });
    await this.addClassParticipants(conversation.id, dto.classId, dto.sectionId);
    const session = await this.prisma.communicationDiscussionSession.findUnique({
      where: { conversationId: conversation.id },
      include: {
        subject: { select: { id: true, name: true, code: true } },
        conversation: { select: { id: true, title: true, isLocked: true } },
      },
    });
    if (!session) throw new NotFoundException('Discussion session');
    const participants = await this.prisma.communicationParticipant.findMany({
      where: { conversationId: conversation.id, userId: { not: principal.userId } },
      select: { userId: true },
    });
    await this.notifyUsers(
      participants.map((participant) => participant.userId),
      {
        type: 'DISCUSSION_SESSION',
        title: `New discussion session: ${dto.title}`,
        body: `Scheduled for ${startsAt.toLocaleString()}`,
        data: { conversationId: conversation.id, sessionId: session.id },
      },
    );
    return this.sessionView(session);
  }

  async listTeacherSessions(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const items = await this.prisma.communicationDiscussionSession.findMany({
      where: { schoolId: actor.schoolId, teacherId: actor.id },
      orderBy: { startsAt: 'desc' },
      take: 100,
      include: {
        subject: { select: { id: true, name: true, code: true } },
        conversation: { select: { id: true, title: true, isLocked: true } },
      },
    });
    return items.map((item) => this.sessionView(item));
  }

  async updateDiscussionSessionStatus(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    sessionId: string,
    dto: UpdateDiscussionSessionStatusDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const session = await this.prisma.communicationDiscussionSession.findFirst({
      where: { id: sessionId, schoolId: actor.schoolId, teacherId: actor.id },
    });
    if (!session) throw new NotFoundException('Discussion session', sessionId);
    const allowed: Record<CommunicationDiscussionStatus, CommunicationDiscussionStatus[]> = {
      SCHEDULED: [CommunicationDiscussionStatus.LIVE, CommunicationDiscussionStatus.CANCELLED],
      LIVE: [CommunicationDiscussionStatus.ENDED, CommunicationDiscussionStatus.CANCELLED],
      ENDED: [],
      CANCELLED: [],
    };
    const target = dto.status as CommunicationDiscussionStatus;
    if (!allowed[session.status].includes(target)) {
      throw new DomainException(
        'INVALID_SESSION_TRANSITION',
        `Cannot move a ${session.status.toLowerCase()} session to ${target.toLowerCase()}`,
        HttpStatus.CONFLICT,
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.communicationDiscussionSession.update({
        where: { id: session.id },
        data: { status: target },
        include: {
          subject: { select: { id: true, name: true, code: true } },
          conversation: { select: { id: true, title: true, isLocked: true } },
        },
      });
      if (target === CommunicationDiscussionStatus.CANCELLED) {
        await tx.communicationConversation.update({
          where: { id: session.conversationId },
          data: { isLocked: true },
        });
      }
      return result;
    });
    return this.sessionView(updated);
  }

  async listTeacherConsultations(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const items = await this.prisma.communicationConsultation.findMany({
      where: { schoolId: actor.schoolId, teacherId: actor.id },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
      include: { subject: { select: { name: true } } },
    });
    return items.map((item) => this.consultationView(item));
  }

  async respondConsultation(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    consultationId: string,
    dto: RespondConsultationDto,
  ) {
    const actor = await this.teacherActor(principal, organizationId, schoolId);
    const consultation = await this.prisma.communicationConsultation.findFirst({
      where: { id: consultationId, schoolId: actor.schoolId, teacherId: actor.id },
    });
    if (!consultation) throw new NotFoundException('Consultation', consultationId);
    const allowed: Record<CommunicationConsultationStatus, CommunicationConsultationStatus[]> = {
      REQUESTED: [
        CommunicationConsultationStatus.APPROVED,
        CommunicationConsultationStatus.DECLINED,
        CommunicationConsultationStatus.CANCELLED,
      ],
      APPROVED: [
        CommunicationConsultationStatus.COMPLETED,
        CommunicationConsultationStatus.CANCELLED,
      ],
      DECLINED: [],
      COMPLETED: [],
      CANCELLED: [],
    };
    if (!allowed[consultation.status].includes(dto.status)) {
      throw new DomainException(
        'INVALID_CONSULTATION_TRANSITION',
        `Cannot move a ${STATUS_LABELS[consultation.status].toLowerCase()} consultation to ${STATUS_LABELS[dto.status].toLowerCase()}`,
        HttpStatus.CONFLICT,
      );
    }
    const updated = await this.prisma.communicationConsultation.update({
      where: { id: consultation.id },
      data: {
        status: dto.status,
        responseNote: dto.responseNote,
        location: dto.location ?? consultation.location,
      },
      include: { subject: { select: { name: true } } },
    });
    const student = await this.prisma.student.findUnique({
      where: { id: consultation.studentId },
      select: { userId: true, firstName: true, lastName: true },
    });
    if (student?.userId) {
      await this.notifyUsers([student.userId], {
        type: 'CONSULTATION_UPDATED',
        title: `Consultation ${STATUS_LABELS[dto.status].toLowerCase()}`,
        body: `${consultation.topic} · ${consultation.scheduledAt.toLocaleString()}`,
        data: { consultationId: consultation.id, schoolId: actor.schoolId },
      });
    }
    return this.consultationView(updated);
  }

  async listSafeguardingReports(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    query: CommunicationReportQueryDto,
  ) {
    if (!this.isSafeguardingReviewer(principal)) {
      throw new ForbiddenError('You are not authorized to review safeguarding reports');
    }
    const search = query.search?.trim();
    const where: Prisma.CommunicationReportWhereInput = {
      school: { organizationId },
      ...(schoolId ? { schoolId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { details: { contains: search, mode: 'insensitive' } },
              { message: { body: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.communicationReport.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { name: true } },
          conversation: {
            select: {
              id: true,
              type: true,
              title: true,
              subject: { select: { name: true } },
              teacher: { select: { firstName: true, lastName: true } },
            },
          },
          message: {
            select: {
              id: true,
              body: true,
              category: true,
              attachments: true,
              createdAt: true,
            },
          },
        },
      }),
      this.prisma.communicationReport.count({ where }),
    ]);
    const data = await Promise.all(
      items.map((report) => this.reportView(report, principal.userId)),
    );
    return paginate(data, total, query.page, query.pageSize);
  }

  async getSafeguardingReport(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    reportId: string,
  ) {
    if (!this.isSafeguardingReviewer(principal)) {
      throw new ForbiddenError('You are not authorized to review safeguarding reports');
    }
    const report = await this.prisma.communicationReport.findFirst({
      where: {
        id: reportId,
        school: { organizationId },
        ...(schoolId ? { schoolId } : {}),
      },
      include: {
        school: { select: { name: true } },
        conversation: {
          select: {
            id: true,
            type: true,
            title: true,
            subject: { select: { name: true } },
            teacher: { select: { firstName: true, lastName: true } },
          },
        },
        message: {
          select: {
            id: true,
            body: true,
            category: true,
            attachments: true,
            createdAt: true,
          },
        },
      },
    });
    if (!report) throw new NotFoundException('Communication report', reportId);
    return this.reportView(report, principal.userId);
  }

  async reviewSafeguardingReport(
    principal: AuthPrincipal,
    organizationId: string,
    schoolId: string | null,
    reportId: string,
    dto: ReviewCommunicationReportDto,
  ) {
    if (!this.isSafeguardingReviewer(principal)) {
      throw new ForbiddenError('You are not authorized to review safeguarding reports');
    }
    const report = await this.prisma.communicationReport.findFirst({
      where: {
        id: reportId,
        school: { organizationId },
        ...(schoolId ? { schoolId } : {}),
      },
      select: { id: true, conversationId: true, reportedById: true, schoolId: true },
    });
    if (!report) throw new NotFoundException('Communication report', reportId);
    if (dto.status === CommunicationReportStatus.OPEN) {
      throw new DomainException(
        'INVALID_REPORT_STATUS',
        'Reviewed reports cannot be moved back to open',
        HttpStatus.BAD_REQUEST,
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.communicationReport.update({
        where: { id: report.id },
        data: {
          status: dto.status,
          assignedToId: dto.assignedToId ?? principal.userId,
          resolutionNote: dto.resolutionNote,
          resolvedAt:
            dto.status === CommunicationReportStatus.RESOLVED ||
            dto.status === CommunicationReportStatus.DISMISSED
              ? this.now()
              : null,
        },
        include: {
          school: { select: { name: true } },
          conversation: {
            select: {
              id: true,
              type: true,
              title: true,
              subject: { select: { name: true } },
              teacher: { select: { firstName: true, lastName: true } },
            },
          },
          message: {
            select: {
              id: true,
              body: true,
              category: true,
              attachments: true,
              createdAt: true,
            },
          },
        },
      });
      if (dto.lockConversation) {
        await tx.communicationConversation.update({
          where: { id: report.conversationId },
          data: { isLocked: true },
        });
      }
      return result;
    });
    await this.notifyUsers([report.reportedById], {
      type: 'COMMUNICATION_REPORT_UPDATE',
      title: `Safeguarding report ${REPORT_STATUS_LABELS[dto.status].toLowerCase()}`,
      body: dto.resolutionNote?.slice(0, 500) ?? 'Your report was reviewed by the school safeguarding team.',
      data: { reportId: report.id, schoolId: report.schoolId },
    });
    return this.reportView(updated, principal.userId);
  }

  private officeHourView(item: {
    id: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    mode: string;
    location: string | null;
    notes: string | null;
    isActive: boolean;
    subject?: { id: string; name: string; code: string } | null;
    teacher?: { id?: string; firstName: string; lastName: string } | null;
  }) {
    return {
      id: item.id,
      dayOfWeek: item.dayOfWeek,
      dayLabel: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
        item.dayOfWeek
      ],
      startTime: item.startTime,
      endTime: item.endTime,
      mode: item.mode,
      location: item.location,
      notes: item.notes,
      isActive: item.isActive,
      subject: item.subject ?? null,
      teacherName: item.teacher
        ? `${item.teacher.firstName} ${item.teacher.lastName}`.trim()
        : null,
    };
  }

  private sessionView(item: {
    id: string;
    title: string;
    description: string | null;
    startsAt: Date;
    endsAt: Date;
    status: CommunicationDiscussionStatus;
    classId: string;
    sectionId: string | null;
    subject?: { id: string; name: string; code: string } | null;
    conversation?: { id: string; title: string | null; isLocked: boolean } | null;
  }) {
    return {
      id: item.id,
      title: item.title,
      description: item.description,
      startsAt: item.startsAt,
      endsAt: item.endsAt,
      status: item.status,
      classId: item.classId,
      sectionId: item.sectionId,
      subject: item.subject ?? null,
      conversation: item.conversation ?? null,
    };
  }

  private consultationView(item: {
    id: string;
    scheduledAt: Date;
    durationMinutes: number;
    mode: string;
    location: string | null;
    topic: string;
    status: CommunicationConsultationStatus;
    responseNote: string | null;
    createdAt: Date;
    subject?: { name: string } | null;
    teacher?: { firstName: string; lastName: string } | null;
  }) {
    return {
      id: item.id,
      scheduledAt: item.scheduledAt,
      durationMinutes: item.durationMinutes,
      mode: item.mode,
      location: item.location,
      topic: item.topic,
      status: item.status,
      statusLabel: STATUS_LABELS[item.status],
      responseNote: item.responseNote,
      createdAt: item.createdAt,
      subject: item.subject?.name ?? null,
      teacherName: item.teacher
        ? `${item.teacher.firstName} ${item.teacher.lastName}`.trim()
        : null,
    };
  }

  private async reportView(
    report: {
      id: string;
      schoolId: string;
      conversationId: string;
      messageId: string | null;
      reportedById: string;
      reportedUserId: string | null;
      reason: string;
      details: string | null;
      status: CommunicationReportStatus;
      assignedToId: string | null;
      resolutionNote: string | null;
      resolvedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      school?: { name: string } | null;
      conversation?: {
        id: string;
        type: CommunicationConversationType;
        title: string | null;
        subject: { name: string } | null;
        teacher: { firstName: string; lastName: string } | null;
      } | null;
      message?: {
        id: string;
        body: string;
        category: CommunicationMessageCategory;
        attachments: Prisma.JsonValue;
        createdAt: Date;
      } | null;
    },
    viewerId: string,
  ) {
    const [reporter, reported] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: report.reportedById },
        select: { firstName: true, lastName: true },
      }),
      report.reportedUserId
        ? this.prisma.user.findUnique({
            where: { id: report.reportedUserId },
            select: { firstName: true, lastName: true },
          })
        : Promise.resolve(null),
    ]);
    return {
      id: report.id,
      schoolId: report.schoolId,
      schoolName: report.school?.name ?? null,
      conversationId: report.conversationId,
      messageId: report.messageId,
      reason: report.reason,
      details: report.details,
      status: report.status,
      statusLabel: REPORT_STATUS_LABELS[report.status],
      assignedToId: report.assignedToId,
      resolutionNote: report.resolutionNote,
      resolvedAt: report.resolvedAt,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      reporter: { id: report.reportedById, name: this.userName(reporter) },
      reportedUser: report.reportedUserId
        ? { id: report.reportedUserId, name: this.userName(reported) }
        : null,
      conversation: report.conversation
        ? {
            id: report.conversation.id,
            type: report.conversation.type,
            title: report.conversation.title,
            subject: report.conversation.subject?.name ?? null,
            teacherName: report.conversation.teacher
              ? `${report.conversation.teacher.firstName} ${report.conversation.teacher.lastName}`.trim()
              : null,
          }
        : null,
      reportedMessage: report.message
        ? {
            id: report.message.id,
            body: report.message.body,
            category: report.message.category,
            categoryLabel: CATEGORY_LABELS[report.message.category],
            createdAt: report.message.createdAt,
            attachments: await this.attachmentViews(report.message.attachments, viewerId),
          }
        : null,
    };
  }

  private async safeguardingAdminIds(
    organizationId: string,
    schoolId: string,
  ): Promise<string[]> {
    const roles = await this.prisma.role.findMany({
      where: {
        OR: [{ organizationId }, { organizationId: null, isSystem: true }],
        rolePermissions: { some: { permission: { key: PERMISSIONS.SAFEGUARDING_REVIEW } } },
      },
      select: { id: true },
    });
    if (!roles.length) return [];
    const roleIds = roles.map((role) => role.id);
    const [userRoles, memberships] = await Promise.all([
      this.prisma.userRole.findMany({
        where: { roleId: { in: roleIds }, OR: [{ schoolId }, { schoolId: null }] },
        select: { userId: true },
      }),
      this.prisma.membership.findMany({
        where: {
          organizationId,
          roleId: { in: roleIds },
          status: 'ACTIVE',
          OR: [{ schoolId }, { schoolId: null }],
        },
        select: { userId: true },
      }),
    ]);
    return [...new Set([...userRoles, ...memberships].map((item) => item.userId))];
  }
}
