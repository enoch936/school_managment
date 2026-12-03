import { ForbiddenException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  AppealCategory,
  AppealResultType,
  AppealStatus,
  AppealTargetOffice,
  AttendanceStatus,
  AttemptStatus,
  ExamStatus,
  Prisma,
  SubmissionStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { STORAGE_SERVICE, StorageService } from '../../infrastructure/storage/storage.interface';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import {
  DomainException,
  ForbiddenError,
  NotFoundException,
} from '../../common/exceptions/domain.exception';
import { PrismaService } from '../../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResourceAuthorizationService } from '../authorization/resource-authorization.service';
import { StudentContext, StudentContextService } from './student-context.service';
import { StudentPortalService } from './student-portal.service';
import {
  AppealAttachmentDto,
  AppealAttachmentUploadDto,
  AppealMessageDto,
  AppealReviewQueueQueryDto,
  CreateAppealDto,
  ReviewAppealTransitionDto,
  UpdateAppealDraftDto,
} from './dto/student-appeals.dto';

const PENDING_APPEAL_STATUSES: AppealStatus[] = [
  AppealStatus.SUBMITTED,
  AppealStatus.UNDER_REVIEW,
  AppealStatus.UNDER_TEACHER_REVIEW,
  AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
  AppealStatus.UNDER_ADMINISTRATION_REVIEW,
  AppealStatus.INFORMATION_REQUIRED,
];

const FINAL_APPEAL_STATUSES: AppealStatus[] = [
  AppealStatus.APPROVED,
  AppealStatus.REJECTED,
  AppealStatus.CLOSED,
];

const ALLOWED_TRANSITIONS: Record<AppealStatus, AppealStatus[]> = {
  [AppealStatus.DRAFT]: [],
  [AppealStatus.SUBMITTED]: [
    AppealStatus.UNDER_TEACHER_REVIEW,
    AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
    AppealStatus.UNDER_ADMINISTRATION_REVIEW,
    AppealStatus.INFORMATION_REQUIRED,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.UNDER_REVIEW]: [
    AppealStatus.UNDER_TEACHER_REVIEW,
    AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
    AppealStatus.UNDER_ADMINISTRATION_REVIEW,
    AppealStatus.INFORMATION_REQUIRED,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.UNDER_TEACHER_REVIEW]: [
    AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
    AppealStatus.UNDER_ADMINISTRATION_REVIEW,
    AppealStatus.INFORMATION_REQUIRED,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER]: [
    AppealStatus.UNDER_ADMINISTRATION_REVIEW,
    AppealStatus.INFORMATION_REQUIRED,
    AppealStatus.APPROVED,
    AppealStatus.REJECTED,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.UNDER_ADMINISTRATION_REVIEW]: [
    AppealStatus.INFORMATION_REQUIRED,
    AppealStatus.APPROVED,
    AppealStatus.REJECTED,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.INFORMATION_REQUIRED]: [
    AppealStatus.UNDER_TEACHER_REVIEW,
    AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
    AppealStatus.UNDER_ADMINISTRATION_REVIEW,
    AppealStatus.CLOSED,
  ],
  [AppealStatus.APPROVED]: [AppealStatus.CLOSED],
  [AppealStatus.REJECTED]: [AppealStatus.CLOSED],
  [AppealStatus.CLOSED]: [],
};

const TEACHER_ALLOWED_TARGETS = new Set<AppealStatus>([
  AppealStatus.UNDER_TEACHER_REVIEW,
  AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
  AppealStatus.INFORMATION_REQUIRED,
]);

const RESULT_REQUIREMENTS: Record<AppealCategory, AppealResultType[]> = {
  [AppealCategory.INCORRECT_EXAM_MARKING]: [AppealResultType.EXAM],
  [AppealCategory.INCORRECT_ATTENDANCE_RECORD]: [AppealResultType.ATTENDANCE],
  [AppealCategory.MISSING_EXAMINATION_MARK]: [AppealResultType.EXAM],
  [AppealCategory.INCORRECT_ASSIGNMENT_MARK]: [AppealResultType.ASSIGNMENT],
  [AppealCategory.UNFAIR_GRADING]: [AppealResultType.EXAM, AppealResultType.ASSIGNMENT],
  [AppealCategory.EXAMINATION_IRREGULARITY]: [AppealResultType.EXAM],
  [AppealCategory.TIMETABLE_CONFLICT]: [AppealResultType.OTHER],
  [AppealCategory.ENROLLMENT_ERROR]: [AppealResultType.OTHER],
  [AppealCategory.DISCIPLINARY_DECISION]: [AppealResultType.OTHER],
  [AppealCategory.UNFAIR_TREATMENT]: [AppealResultType.OTHER],
  [AppealCategory.OTHER_ACADEMIC_COMPLAINT]: [
    AppealResultType.OTHER,
    AppealResultType.EXAM,
    AppealResultType.ASSIGNMENT,
    AppealResultType.ATTENDANCE,
  ],
};

const CATEGORY_LABELS: Record<AppealCategory, string> = {
  [AppealCategory.INCORRECT_EXAM_MARKING]: 'Incorrect examination marking',
  [AppealCategory.INCORRECT_ATTENDANCE_RECORD]: 'Incorrect attendance record',
  [AppealCategory.MISSING_EXAMINATION_MARK]: 'Missing examination mark',
  [AppealCategory.INCORRECT_ASSIGNMENT_MARK]: 'Incorrect assignment mark',
  [AppealCategory.UNFAIR_GRADING]: 'Unfair grading',
  [AppealCategory.EXAMINATION_IRREGULARITY]: 'Examination irregularity',
  [AppealCategory.TIMETABLE_CONFLICT]: 'Timetable conflict',
  [AppealCategory.ENROLLMENT_ERROR]: 'Enrollment error',
  [AppealCategory.DISCIPLINARY_DECISION]: 'Disciplinary decision',
  [AppealCategory.UNFAIR_TREATMENT]: 'Unfair treatment',
  [AppealCategory.OTHER_ACADEMIC_COMPLAINT]: 'Other academic complaint',
};

const STATUS_LABELS: Record<AppealStatus, string> = {
  [AppealStatus.DRAFT]: 'Draft',
  [AppealStatus.SUBMITTED]: 'Submitted',
  [AppealStatus.UNDER_REVIEW]: 'Under review',
  [AppealStatus.UNDER_TEACHER_REVIEW]: 'Under teacher review',
  [AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER]: 'Forwarded to examination officer',
  [AppealStatus.UNDER_ADMINISTRATION_REVIEW]: 'Under administration review',
  [AppealStatus.INFORMATION_REQUIRED]: 'More information requested',
  [AppealStatus.APPROVED]: 'Approved',
  [AppealStatus.REJECTED]: 'Rejected',
  [AppealStatus.CLOSED]: 'Closed',
};

const TARGET_OFFICE_LABELS: Record<AppealTargetOffice, string> = {
  [AppealTargetOffice.TEACHER]: 'Subject teacher',
  [AppealTargetOffice.EXAMINATION_OFFICE]: 'Examination office',
  [AppealTargetOffice.ADMINISTRATION]: 'School administration',
};

const ADMIN_REVIEWER_ROLES = new Set([
  'school_owner',
  'school_admin',
  'campus_admin',
  'principal',
  'vice_principal',
  'examination_officer',
]);

const ADMIN_OFFICE_REVIEWER_ROLES = [
  'school_owner',
  'school_admin',
  'campus_admin',
  'principal',
  'vice_principal',
];

const TEACHER_REVIEWER_ROLES = new Set(['teacher']);

const VISIBLE_EXAM_STATUSES: ExamStatus[] = [
  ExamStatus.PUBLISHED,
  ExamStatus.GRADED,
  ExamStatus.ARCHIVED,
];

const GRADED_SUBMISSION_STATUSES: SubmissionStatus[] = [
  SubmissionStatus.GRADED,
  SubmissionStatus.RETURNED,
];

interface ResolvedResult {
  context: StudentContext;
  resultTitle: string;
  originalResult: string | null;
  target: {
    classId: string | null;
    subjectId: string | null;
    academicYearId: string | null;
    maxScore: number | null;
    examId: string | null;
    questionSequence: number | null;
    questionPoints: number | null;
  } | null;
}

type AppealDetailRecord = Prisma.StudentAppealGetPayload<{
  include: {
    student: {
      select: {
        firstName: true;
        lastName: true;
        studentNumber: true;
        userId: true;
      };
    };
    messages: true;
    statusEvents: true;
    gradeRevisions: true;
  };
}>;

@Injectable()
export class StudentAppealsService {
  private readonly logger = new Logger(StudentAppealsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly studentContext: StudentContextService,
    private readonly studentPortal: StudentPortalService,
    private readonly resourceAuth: ResourceAuthorizationService,
    private readonly notifications: NotificationsService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  private reference(): string {
    return `AP-${new Date().getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
  }

  private now(): Date {
    return new Date();
  }

  private attachmentsToJson(attachments?: AppealAttachmentDto[]): Prisma.InputJsonValue {
    return (attachments ?? []) as unknown as Prisma.InputJsonValue;
  }

  private assertAttachmentOwnership(attachments: AppealAttachmentDto[] | undefined, userId: string) {
    for (const attachment of attachments ?? []) {
      if (!attachment.key.startsWith(`private/${userId}/`)) {
        throw new DomainException(
          'INVALID_ATTACHMENT',
          'One or more attachments were not uploaded by the current user',
          HttpStatus.BAD_REQUEST,
        );
      }
    }
  }

  private async attachmentViews(
    value: Prisma.JsonValue | undefined,
    userId: string,
  ): Promise<
    Array<{
      key: string;
      name: string;
      mimeType: string | null;
      sizeBytes: number | null;
      url: string | null;
    }>
  > {
    const items = Array.isArray(value) ? value : [];
    return Promise.all(
      items.map(async (item) => {
        if (typeof item === 'string') {
          return {
            key: item,
            name: item.split('/').pop() ?? 'Attachment',
            mimeType: null,
            sizeBytes: null,
            url: await this.storage.getSignedDownloadUrl(item, 300, userId),
          };
        }
        const record = (item ?? {}) as Record<string, unknown>;
        const key = typeof record.key === 'string' ? record.key : '';
        return {
          key,
          name: typeof record.name === 'string' ? record.name : 'Attachment',
          mimeType: typeof record.mimeType === 'string' ? record.mimeType : null,
          sizeBytes: typeof record.sizeBytes === 'number' ? record.sizeBytes : null,
          url: key ? await this.storage.getSignedDownloadUrl(key, 300, userId) : null,
        };
      }),
    );
  }

  private async actor(principal: AuthPrincipal): Promise<{ name: string; role: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      select: { firstName: true, lastName: true, email: true },
    });
    const name = user
      ? `${user.firstName} ${user.lastName}`.trim() || user.email
      : principal.email;
    return {
      name,
      role: principal.activeRoleKey ?? principal.memberships[0]?.roleKey ?? 'staff',
    };
  }

  private isAdminReviewer(principal: AuthPrincipal): boolean {
    if (principal.isPlatformAdmin) return true;
    return principal.memberships.some(
      (membership) => membership.roleKey && ADMIN_REVIEWER_ROLES.has(membership.roleKey),
    );
  }

  private isTeacherReviewer(principal: AuthPrincipal): boolean {
    return principal.memberships.some(
      (membership) => membership.roleKey && TEACHER_REVIEWER_ROLES.has(membership.roleKey),
    );
  }

  private reviewerKind(principal: AuthPrincipal): 'ADMIN' | 'TEACHER' | null {
    if (this.isAdminReviewer(principal)) return 'ADMIN';
    if (this.isTeacherReviewer(principal)) return 'TEACHER';
    return null;
  }

  private async notify(input: {
    userId: string | null | undefined;
    title: string;
    body: string;
    appealId: string;
    referenceNumber: string;
    status: AppealStatus;
  }): Promise<void> {
    if (!input.userId) return;
    try {
      await this.notifications.create({
        userId: input.userId,
        type: 'APPEAL_UPDATE',
        title: input.title,
        body: input.body,
        data: {
          appealId: input.appealId,
          referenceNumber: input.referenceNumber,
          status: input.status,
        },
      });
    } catch (error) {
      this.logger.warn(`Unable to notify appeal user ${input.userId}: ${(error as Error).message}`);
    }
  }

  private async resolveResult(
    principal: AuthPrincipal,
    dto: {
      category: AppealCategory;
      resultType: AppealResultType;
      resultId?: string | null;
      questionId?: string | null;
      resultTitle: string;
      originalResult?: string | null;
    },
  ): Promise<ResolvedResult> {
    const context = await this.studentContext.resolve(principal);
    const allowed = RESULT_REQUIREMENTS[dto.category];
    if (!allowed.includes(dto.resultType)) {
      throw new DomainException(
        'INVALID_APPEAL_CATEGORY',
        'The selected category does not match the result type',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (dto.resultType !== AppealResultType.OTHER && !dto.resultId) {
      throw new DomainException(
        'RESULT_REQUIRED',
        'Select the published result you are appealing',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.resultType === AppealResultType.OTHER && dto.resultId) {
      throw new DomainException(
        'INVALID_RESULT',
        'Academic complaints without a result cannot include a result id',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.questionId && dto.resultType !== AppealResultType.EXAM) {
      throw new DomainException(
        'INVALID_QUESTION',
        'A question can only be selected for an examination result',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (dto.resultType === AppealResultType.EXAM) {
      const attempt = await this.prisma.examAttempt.findFirst({
        where: {
          id: dto.resultId as string,
          studentId: context.studentId,
          status: AttemptStatus.GRADED,
          exam: {
            schoolId: context.schoolId,
            deletedAt: null,
            status: { in: VISIBLE_EXAM_STATUSES },
          },
        },
        select: {
          id: true,
          score: true,
          percentage: true,
          examId: true,
          markedPaperReleasedAt: true,
          exam: {
            select: {
              title: true,
              totalMarks: true,
              classId: true,
              subjectId: true,
              academicYearId: true,
              subject: { select: { name: true } },
            },
          },
        },
      });
      if (!attempt) {
        throw new NotFoundException('Published examination result');
      }

      let questionSequence: number | null = null;
      let questionPoints: number | null = null;
      if (dto.questionId) {
        const question = await this.prisma.question.findFirst({
          where: { id: dto.questionId, examId: attempt.examId },
          select: { id: true, sequence: true, points: true },
        });
        if (!question) {
          throw new NotFoundException('Examination question');
        }
        if (!attempt.markedPaperReleasedAt) {
          throw new ForbiddenException(
            'Question-level appeals are available after the marked paper is released',
          );
        }
        questionSequence = question.sequence;
        questionPoints = question.points;
      }

      const score = attempt.score ?? 0;
      const total = attempt.exam.totalMarks;
      return {
        context,
        resultTitle: `${attempt.exam.title} - ${attempt.exam.subject.name}`,
        originalResult:
          questionSequence === null
            ? `${score}/${total} (${attempt.percentage ?? 0}%)`
            : `Question ${questionSequence} - ${questionPoints} marks available`,
        target: {
          classId: attempt.exam.classId,
          subjectId: attempt.exam.subjectId,
          academicYearId: attempt.exam.academicYearId,
          maxScore: total,
          examId: attempt.examId,
          questionSequence,
          questionPoints,
        },
      };
    }

    if (dto.resultType === AppealResultType.ASSIGNMENT) {
      const submission = await this.prisma.submission.findFirst({
        where: {
          id: dto.resultId as string,
          studentId: context.studentId,
          status: { in: GRADED_SUBMISSION_STATUSES },
          score: { not: null },
          assignment: {
            schoolId: context.schoolId,
            deletedAt: null,
            publishedAt: { not: null, lte: new Date() },
          },
        },
        select: {
          score: true,
          assignment: {
            select: {
              title: true,
              maxScore: true,
              classId: true,
              subjectId: true,
              subject: { select: { name: true } },
            },
          },
        },
      });
      if (!submission) {
        throw new NotFoundException('Published assignment result');
      }
      const score = submission.score ?? 0;
      const total = submission.assignment.maxScore;
      return {
        context,
        resultTitle: `${submission.assignment.title} - ${submission.assignment.subject.name}`,
        originalResult: `${score}/${total} (${total > 0 ? Math.round((score / total) * 100) : 0}%)`,
        target: {
          classId: submission.assignment.classId,
          subjectId: submission.assignment.subjectId,
          academicYearId: context.academicYearId,
          maxScore: total,
          examId: null,
          questionSequence: null,
          questionPoints: null,
        },
      };
    }

    if (dto.resultType === AppealResultType.ATTENDANCE) {
      const record = await this.prisma.attendanceRecord.findFirst({
        where: {
          id: dto.resultId as string,
          studentId: context.studentId,
          schoolId: context.schoolId,
        },
        select: { date: true, status: true, classId: true },
      });
      if (!record) {
        throw new NotFoundException('Attendance record');
      }
      return {
        context,
        resultTitle: `${record.status} on ${record.date.toISOString().slice(0, 10)}`,
        originalResult: record.status,
        target: {
          classId: record.classId ?? context.classId,
          subjectId: null,
          academicYearId: context.academicYearId,
          maxScore: null,
          examId: null,
          questionSequence: null,
          questionPoints: null,
        },
      };
    }

    return {
      context,
      resultTitle: dto.resultTitle.trim(),
      originalResult: dto.originalResult?.trim() || null,
      target: null,
    };
  }

  private async resolveReviewer(
    context: StudentContext,
    targetOffice: AppealTargetOffice,
    result: ResolvedResult,
  ): Promise<string | null> {
    if (targetOffice === AppealTargetOffice.TEACHER) {
      const target = result.target;
      if (!target?.classId) return null;
      const assignment = await this.prisma.teacherAssignment.findFirst({
        where: {
          classId: target.classId,
          ...(target.subjectId ? { subjectId: target.subjectId } : {}),
          ...(target.academicYearId ? { academicYearId: target.academicYearId } : {}),
          OR: [
            { sectionId: null },
            ...(context.sectionId ? [{ sectionId: context.sectionId }] : []),
          ],
          teacher: {
            status: 'ACTIVE',
            userId: { not: null },
            deletedAt: null,
            user: {
              is: {
                memberships: {
                  some: { status: 'ACTIVE', role: { key: { in: [...TEACHER_REVIEWER_ROLES] } } },
                },
              },
            },
          },
        },
        select: { teacher: { select: { userId: true } } },
        orderBy: { createdAt: 'asc' },
      });
      return assignment?.teacher.userId ?? null;
    }

    return this.resolveOfficeReviewer(context, targetOffice);
  }

  private async resolveOfficeReviewer(
    context: StudentContext,
    targetOffice: AppealTargetOffice,
  ): Promise<string | null> {
    if (targetOffice === AppealTargetOffice.TEACHER) return null;
    const roleKeys =
      targetOffice === AppealTargetOffice.EXAMINATION_OFFICE
        ? ['examination_officer']
        : ADMIN_OFFICE_REVIEWER_ROLES;

    const memberships = await this.prisma.membership.findMany({
      where: {
        organizationId: context.organizationId,
        status: 'ACTIVE',
        OR: [{ schoolId: context.schoolId }, { schoolId: null }],
        role: { key: { in: roleKeys } },
        user: { isActive: true, deletedAt: null },
      },
      select: { userId: true, schoolId: true },
      take: 20,
    });
    return (
      memberships.find((membership) => membership.schoolId === context.schoolId)?.userId ??
      memberships[0]?.userId ??
      null
    );
  }

  private async assertReviewerInSchool(
    context: StudentContext,
    reviewerId: string,
  ): Promise<void> {
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId: reviewerId,
        organizationId: context.organizationId,
        status: 'ACTIVE',
        OR: [{ schoolId: context.schoolId }, { schoolId: null }],
      },
      select: { id: true },
    });
    if (!membership) {
      throw new DomainException(
        'INVALID_REVIEWER',
        'The selected reviewer is not an active member of this school',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async appendStatusEvent(
    tx: Prisma.TransactionClient,
    input: {
      appealId: string;
      fromStatus: AppealStatus | null;
      toStatus: AppealStatus;
      actorId?: string | null;
      actorName?: string | null;
      actorRole?: string | null;
      note?: string | null;
      metadata?: Record<string, unknown>;
    },
  ): Promise<void> {
    await tx.appealStatusEvent.create({
      data: {
        appealId: input.appealId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        actorId: input.actorId ?? null,
        actorName: input.actorName ?? null,
        actorRole: input.actorRole ?? null,
        note: input.note ?? null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  }

  private async findOwnAppeal(
    principal: AuthPrincipal,
    id: string,
  ): Promise<AppealDetailRecord> {
    const context = await this.studentContext.resolve(principal);
    const appeal = await this.prisma.studentAppeal.findFirst({
      where: { id, studentId: context.studentId, schoolId: context.schoolId },
      include: {
        student: {
          select: { firstName: true, lastName: true, studentNumber: true, userId: true },
        },
        messages: { orderBy: { createdAt: 'asc' } },
        statusEvents: { orderBy: { createdAt: 'asc' } },
        gradeRevisions: { orderBy: { approvedAt: 'asc' } },
      },
    });
    if (!appeal) {
      throw new NotFoundException('Appeal');
    }
    return appeal;
  }

  private async findReviewAppeal(
    principal: AuthPrincipal,
    id: string,
  ): Promise<{ appeal: AppealDetailRecord; kind: 'ADMIN' | 'TEACHER' }> {
    const appeal = await this.prisma.studentAppeal.findFirst({
      where: {
        id,
        ...(principal.isPlatformAdmin
          ? {}
          : { school: { organizationId: principal.activeOrganizationId ?? '' } }),
      },
      include: {
        student: {
          select: { firstName: true, lastName: true, studentNumber: true, userId: true },
        },
        messages: { orderBy: { createdAt: 'asc' } },
        statusEvents: { orderBy: { createdAt: 'asc' } },
        gradeRevisions: { orderBy: { approvedAt: 'asc' } },
      },
    });
    if (!appeal) {
      throw new NotFoundException('Appeal');
    }
    await this.resourceAuth.assertSchoolScope(principal, appeal.schoolId);

    const kind = this.reviewerKind(principal);
    if (!kind) {
      throw new ForbiddenError('You are not authorized to review student appeals');
    }

    if (kind === 'TEACHER') {
      if (appeal.targetOffice !== AppealTargetOffice.TEACHER) {
        throw new ForbiddenError('This appeal is assigned to the examination or administration office');
      }
      if (appeal.assignedReviewerId && appeal.assignedReviewerId !== principal.userId) {
        throw new ForbiddenError('This appeal is assigned to another reviewer');
      }
      if (!appeal.assignedReviewerId) {
        await this.resourceAuth.assertCanAccessStudent(principal, appeal.studentId);
      }
    }

    return { appeal, kind };
  }

  private async usersById(ids: Array<string | null | undefined>): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (!unique.length) return new Map();
    const users = await this.prisma.user.findMany({
      where: { id: { in: unique } },
      select: { id: true, firstName: true, lastName: true, email: true },
    });
    return new Map(
      users.map((user) => [
        user.id,
        `${user.firstName} ${user.lastName}`.trim() || user.email,
      ]),
    );
  }

  private availableTransitions(
    kind: 'ADMIN' | 'TEACHER',
    status: AppealStatus,
    targetOffice: AppealTargetOffice,
  ): AppealStatus[] {
    const transitions = ALLOWED_TRANSITIONS[status] ?? [];
    if (kind === 'ADMIN') return transitions;
    if (targetOffice !== AppealTargetOffice.TEACHER) return [];
    return transitions.filter((transition) => TEACHER_ALLOWED_TARGETS.has(transition));
  }

  private async detailView(
    appeal: AppealDetailRecord,
    viewerUserId: string,
    includeInternal: boolean,
    kind?: 'ADMIN' | 'TEACHER',
    canReply?: boolean,
  ) {
    const names = await this.usersById([
      appeal.assignedReviewerId,
      appeal.reviewerId,
      appeal.decidedById,
    ]);
    const messages = includeInternal
      ? appeal.messages
      : appeal.messages.filter((message) => !message.isInternal);

    return {
      id: appeal.id,
      referenceNumber: appeal.referenceNumber,
      category: appeal.category,
      categoryLabel: CATEGORY_LABELS[appeal.category],
      targetOffice: appeal.targetOffice,
      targetOfficeLabel: TARGET_OFFICE_LABELS[appeal.targetOffice],
      resultType: appeal.resultType,
      resultId: appeal.resultId,
      questionId: appeal.questionId,
      resultTitle: appeal.resultTitle,
      originalResult: appeal.originalResult,
      requestedOutcome: appeal.requestedOutcome,
      reason: appeal.reason,
      status: appeal.status,
      statusLabel: STATUS_LABELS[appeal.status],
      reviewNote: appeal.reviewNote,
      decisionNote: appeal.decisionNote,
      revisedResult: appeal.revisedResult,
      reviewerId: appeal.reviewerId,
      reviewerName: appeal.reviewerId ? (names.get(appeal.reviewerId) ?? null) : null,
      assignedReviewerId: appeal.assignedReviewerId,
      assignedReviewerName: appeal.assignedReviewerId
        ? (names.get(appeal.assignedReviewerId) ?? null)
        : null,
      decidedById: appeal.decidedById,
      decidedByName: appeal.decidedById ? (names.get(appeal.decidedById) ?? null) : null,
      submittedAt: appeal.submittedAt,
      decidedAt: appeal.decidedAt,
      closedAt: appeal.closedAt,
      lastActivityAt: appeal.lastActivityAt,
      createdAt: appeal.createdAt,
      updatedAt: appeal.updatedAt,
      student: appeal.student,
      attachments: await this.attachmentViews(appeal.attachments, viewerUserId),
      messages: await Promise.all(
        messages.map(async (message) => ({
          id: message.id,
          authorId: message.authorId,
          authorName: message.authorName,
          authorRole: message.authorRole,
          body: message.body,
          isInternal: message.isInternal,
          createdAt: message.createdAt,
          attachments: await this.attachmentViews(message.attachments, viewerUserId),
        })),
      ),
      statusEvents: appeal.statusEvents.map((event) => ({
        id: event.id,
        fromStatus: event.fromStatus,
        fromStatusLabel: event.fromStatus ? STATUS_LABELS[event.fromStatus] : null,
        toStatus: event.toStatus,
        toStatusLabel: STATUS_LABELS[event.toStatus],
        actorId: event.actorId,
        actorName: event.actorName,
        actorRole: event.actorRole,
        note: event.note,
        metadata: event.metadata,
        createdAt: event.createdAt,
      })),
      gradeRevisions: appeal.gradeRevisions.map((revision) => ({
        id: revision.id,
        resultType: revision.resultType,
        resultId: revision.resultId,
        questionId: revision.questionId,
        originalGrade: revision.originalGrade,
        revisedGrade: revision.revisedGrade,
        originalValue: revision.originalValue,
        revisedValue: revision.revisedValue,
        reason: revision.reason,
        reviewerId: revision.reviewerId,
        reviewerName: revision.reviewerName,
        approvedById: revision.approvedById,
        approvedByName: revision.approvedByName,
        approvedAt: revision.approvedAt,
        appliedAt: revision.appliedAt,
        createdAt: revision.createdAt,
      })),
      canReply: canReply ?? false,
      availableTransitions:
        kind && PENDING_APPEAL_STATUSES.includes(appeal.status)
          ? this.availableTransitions(kind, appeal.status, appeal.targetOffice)
          : [],
    };
  }

  private summaryView(appeal: {
    id: string;
    referenceNumber: string;
    category: AppealCategory;
    targetOffice: AppealTargetOffice;
    resultType: AppealResultType;
    resultId: string | null;
    questionId: string | null;
    resultTitle: string;
    originalResult: string | null;
    requestedOutcome: string;
    reason: string;
    status: AppealStatus;
    reviewNote: string | null;
    decisionNote: string | null;
    revisedResult: string | null;
    assignedReviewerId: string | null;
    submittedAt: Date | null;
    decidedAt: Date | null;
    closedAt: Date | null;
    lastActivityAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: appeal.id,
      referenceNumber: appeal.referenceNumber,
      category: appeal.category,
      categoryLabel: CATEGORY_LABELS[appeal.category],
      targetOffice: appeal.targetOffice,
      targetOfficeLabel: TARGET_OFFICE_LABELS[appeal.targetOffice],
      resultType: appeal.resultType,
      resultId: appeal.resultId,
      questionId: appeal.questionId,
      resultTitle: appeal.resultTitle,
      originalResult: appeal.originalResult,
      requestedOutcome: appeal.requestedOutcome,
      reason: appeal.reason,
      status: appeal.status,
      statusLabel: STATUS_LABELS[appeal.status],
      reviewNote: appeal.reviewNote,
      decisionNote: appeal.decisionNote,
      revisedResult: appeal.revisedResult,
      assignedReviewerId: appeal.assignedReviewerId,
      submittedAt: appeal.submittedAt,
      decidedAt: appeal.decidedAt,
      closedAt: appeal.closedAt,
      lastActivityAt: appeal.lastActivityAt,
      createdAt: appeal.createdAt,
      updatedAt: appeal.updatedAt,
    };
  }

  async listOwnAppeals(principal: AuthPrincipal) {
    const context = await this.studentContext.resolve(principal);
    const [items, results] = await Promise.all([
      this.prisma.studentAppeal.findMany({
        where: { studentId: context.studentId, schoolId: context.schoolId },
        orderBy: { lastActivityAt: 'desc' },
        take: 100,
      }),
      this.studentPortal.listResults(principal),
    ]);

    const examIds = results.items
      .filter((item) => item.resultType === 'EXAM')
      .map((item) => item.id);
    const attempts = examIds.length
      ? await this.prisma.examAttempt.findMany({
          where: {
            id: { in: examIds },
            studentId: context.studentId,
            markedPaperReleasedAt: { not: null },
          },
          select: {
            id: true,
            answers: { select: { questionId: true, awardedPoints: true } },
            exam: {
              select: {
                questions: {
                  select: { id: true, sequence: true, pageNumber: true, prompt: true, points: true },
                  orderBy: [{ sequence: 'asc' }],
                },
              },
            },
          },
        })
      : [];
    const questionMap = new Map(
      attempts.map((attempt) => {
        const awarded = new Map(
          attempt.answers.map((answer) => [answer.questionId, answer.awardedPoints]),
        );
        return [
          attempt.id,
          attempt.exam.questions.map((question) => ({
            id: question.id,
            sequence: question.sequence,
            pageNumber: question.pageNumber,
            prompt: question.prompt,
            points: question.points,
            awardedPoints: awarded.get(question.id) ?? null,
          })),
        ] as const;
      }),
    );

    const attendance = await this.prisma.attendanceRecord.findMany({
      where: { studentId: context.studentId, schoolId: context.schoolId },
      orderBy: { date: 'desc' },
      take: 40,
      select: { id: true, date: true, status: true, period: true },
    });

    return {
      pending: items.filter((item) => PENDING_APPEAL_STATUSES.includes(item.status)).length,
      items: items.map((item) => this.summaryView(item)),
      appealableResults: [
        ...results.items.map((item) => ({
          resultId: item.id,
          resultType: item.resultType,
          title: `${item.title} - ${item.subject}`,
          originalResult: `${item.score}/${item.maxScore} (${item.percentage}%)`,
          questions: item.resultType === 'EXAM' ? (questionMap.get(item.id) ?? []) : [],
        })),
        ...attendance.map((record) => ({
          resultId: record.id,
          resultType: 'ATTENDANCE' as const,
          title: `${record.status} on ${record.date.toISOString().slice(0, 10)}`,
          originalResult: record.status,
          questions: [],
        })),
      ],
      categories: Object.values(AppealCategory),
      targetOffices: Object.values(AppealTargetOffice),
      statuses: Object.values(AppealStatus),
      resultTypes: Object.values(AppealResultType),
    };
  }

  async getOwnAppeal(principal: AuthPrincipal, id: string) {
    const appeal = await this.findOwnAppeal(principal, id);
    return this.detailView(
      appeal,
      principal.userId,
      false,
      undefined,
      appeal.status !== AppealStatus.DRAFT && appeal.status !== AppealStatus.CLOSED,
    );
  }

  async createAppeal(principal: AuthPrincipal, dto: CreateAppealDto) {
    this.assertAttachmentOwnership(dto.attachments, principal.userId);
    const resolved = await this.resolveResult(principal, dto);
    const context = resolved.context;
    const submitting = !dto.saveAsDraft;
    const now = this.now();
    const assignedReviewerId = submitting
      ? await this.resolveReviewer(context, dto.targetOffice, resolved)
      : null;
    const actor = await this.actor(principal);

    const duplicate = await this.prisma.studentAppeal.findFirst({
      where: {
        studentId: context.studentId,
        category: dto.category,
        resultId: dto.resultId ?? null,
        questionId: dto.questionId ?? null,
        status: { notIn: FINAL_APPEAL_STATUSES },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new DomainException(
        'APPEAL_ALREADY_PENDING',
        'An active appeal already exists for this result and category',
        HttpStatus.CONFLICT,
      );
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const appeal = await tx.studentAppeal.create({
        data: {
          schoolId: context.schoolId,
          studentId: context.studentId,
          submittedById: principal.userId,
          referenceNumber: this.reference(),
          category: dto.category,
          targetOffice: dto.targetOffice,
          resultType: dto.resultType,
          resultId: dto.resultId ?? null,
          questionId: dto.questionId ?? null,
          resultTitle: resolved.resultTitle,
          originalResult: resolved.originalResult,
          requestedOutcome: dto.requestedOutcome.trim(),
          reason: dto.reason.trim(),
          status: submitting ? AppealStatus.SUBMITTED : AppealStatus.DRAFT,
          attachments: this.attachmentsToJson(dto.attachments),
          assignedReviewerId,
          submittedAt: submitting ? now : null,
          lastActivityAt: now,
        },
      });
      await this.appendStatusEvent(tx, {
        appealId: appeal.id,
        fromStatus: null,
        toStatus: submitting ? AppealStatus.SUBMITTED : AppealStatus.DRAFT,
        actorId: principal.userId,
        actorName: actor.name,
        actorRole: actor.role,
        note: submitting ? 'Appeal submitted' : 'Appeal saved as draft',
      });
      return appeal;
    });

    if (submitting) {
      await this.notify({
        userId: assignedReviewerId,
        title: 'New grade appeal assigned',
        body: `${created.referenceNumber}: ${resolved.resultTitle}`,
        appealId: created.id,
        referenceNumber: created.referenceNumber,
        status: created.status,
      });
    }

    return this.getOwnAppeal(principal, created.id);
  }

  async updateDraft(principal: AuthPrincipal, id: string, dto: UpdateAppealDraftDto) {
    const appeal = await this.findOwnAppeal(principal, id);
    if (appeal.status !== AppealStatus.DRAFT) {
      throw new DomainException(
        'APPEAL_NOT_DRAFT',
        'Only draft appeals can be edited',
        HttpStatus.CONFLICT,
      );
    }
    if (dto.attachments) this.assertAttachmentOwnership(dto.attachments, principal.userId);

    const merged = {
      category: dto.category ?? appeal.category,
      targetOffice: dto.targetOffice ?? appeal.targetOffice,
      resultType: dto.resultType ?? appeal.resultType,
      resultId: dto.resultId === undefined ? appeal.resultId : dto.resultId,
      questionId: dto.questionId === undefined ? appeal.questionId : dto.questionId,
      resultTitle: dto.resultTitle ?? appeal.resultTitle,
      originalResult:
        dto.originalResult === undefined ? appeal.originalResult : dto.originalResult,
    };
    if (!merged.resultTitle || !merged.resultTitle.trim()) {
      throw new DomainException(
        'RESULT_TITLE_REQUIRED',
        'A result title is required',
        HttpStatus.BAD_REQUEST,
      );
    }
    const resolved = await this.resolveResult(principal, merged);

    const updated = await this.prisma.studentAppeal.update({
      where: { id: appeal.id },
      data: {
        category: merged.category,
        targetOffice: merged.targetOffice,
        resultType: merged.resultType,
        resultId: merged.resultId,
        questionId: merged.questionId,
        resultTitle: resolved.resultTitle,
        originalResult: resolved.originalResult,
        requestedOutcome: dto.requestedOutcome?.trim() ?? appeal.requestedOutcome,
        reason: dto.reason?.trim() ?? appeal.reason,
        attachments: dto.attachments
          ? this.attachmentsToJson(dto.attachments)
          : (appeal.attachments as Prisma.InputJsonValue),
        lastActivityAt: this.now(),
      },
      include: {
        student: {
          select: { firstName: true, lastName: true, studentNumber: true, userId: true },
        },
        messages: { orderBy: { createdAt: 'asc' } },
        statusEvents: { orderBy: { createdAt: 'asc' } },
        gradeRevisions: { orderBy: { approvedAt: 'asc' } },
      },
    });
    return this.detailView(updated, principal.userId, false, undefined, false);
  }

  async submitDraft(principal: AuthPrincipal, id: string) {
    const appeal = await this.findOwnAppeal(principal, id);
    if (appeal.status !== AppealStatus.DRAFT) {
      throw new DomainException(
        'APPEAL_ALREADY_SUBMITTED',
        'This appeal has already been submitted',
        HttpStatus.CONFLICT,
      );
    }
    const resolved = await this.resolveResult(principal, {
      category: appeal.category,
      resultType: appeal.resultType,
      resultId: appeal.resultId,
      questionId: appeal.questionId,
      resultTitle: appeal.resultTitle,
      originalResult: appeal.originalResult,
    });
    const assignedReviewerId = await this.resolveReviewer(
      resolved.context,
      appeal.targetOffice,
      resolved,
    );
    const actor = await this.actor(principal);
    const now = this.now();

    await this.prisma.$transaction(async (tx) => {
      await tx.studentAppeal.update({
        where: { id: appeal.id },
        data: {
          status: AppealStatus.SUBMITTED,
          submittedAt: now,
          assignedReviewerId,
          lastActivityAt: now,
        },
      });
      await this.appendStatusEvent(tx, {
        appealId: appeal.id,
        fromStatus: AppealStatus.DRAFT,
        toStatus: AppealStatus.SUBMITTED,
        actorId: principal.userId,
        actorName: actor.name,
        actorRole: actor.role,
        note: 'Appeal submitted',
      });
    });

    await this.notify({
      userId: assignedReviewerId,
      title: 'New grade appeal assigned',
      body: `${appeal.referenceNumber}: ${appeal.resultTitle}`,
      appealId: appeal.id,
      referenceNumber: appeal.referenceNumber,
      status: AppealStatus.SUBMITTED,
    });

    return this.getOwnAppeal(principal, appeal.id);
  }

  async sendStudentMessage(principal: AuthPrincipal, id: string, dto: AppealMessageDto) {
    const appeal = await this.findOwnAppeal(principal, id);
    if (appeal.status === AppealStatus.DRAFT || appeal.status === AppealStatus.CLOSED) {
      throw new DomainException(
        'APPEAL_MESSAGING_CLOSED',
        'Messages are available only while an appeal is active',
        HttpStatus.CONFLICT,
      );
    }
    this.assertAttachmentOwnership(dto.attachments, principal.userId);
    const actor = await this.actor(principal);
    const now = this.now();
    const resumeStatus =
      appeal.status === AppealStatus.INFORMATION_REQUIRED
        ? appeal.targetOffice === AppealTargetOffice.TEACHER
          ? AppealStatus.UNDER_TEACHER_REVIEW
          : AppealStatus.UNDER_ADMINISTRATION_REVIEW
        : null;

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.appealMessage.create({
        data: {
          appealId: appeal.id,
          authorId: principal.userId,
          authorName: actor.name,
          authorRole: 'student',
          body: dto.body.trim(),
          attachments: this.attachmentsToJson(dto.attachments),
          isInternal: false,
        },
      });
      await tx.studentAppeal.update({
        where: { id: appeal.id },
        data: {
          ...(resumeStatus ? { status: resumeStatus } : {}),
          lastActivityAt: now,
        },
      });
      if (resumeStatus) {
        await this.appendStatusEvent(tx, {
          appealId: appeal.id,
          fromStatus: appeal.status,
          toStatus: resumeStatus,
          actorId: principal.userId,
          actorName: actor.name,
          actorRole: 'student',
          note: 'Student supplied requested information',
        });
      }
      return created;
    });

    await this.notify({
      userId: appeal.assignedReviewerId ?? appeal.reviewerId,
      title: 'Student replied to an appeal',
      body: `${appeal.referenceNumber}: new message`,
      appealId: appeal.id,
      referenceNumber: appeal.referenceNumber,
      status: resumeStatus ?? appeal.status,
    });

    return {
      id: message.id,
      body: message.body,
      createdAt: message.createdAt,
      attachments: await this.attachmentViews(message.attachments, principal.userId),
      status: resumeStatus ?? appeal.status,
    };
  }

  async uploadAttachment(principal: AuthPrincipal, dto: AppealAttachmentUploadDto) {
    const buffer = Buffer.from(dto.contentBase64, 'base64');
    if (!buffer.length || buffer.length > 4 * 1024 * 1024) {
      throw new DomainException(
        'INVALID_ATTACHMENT_SIZE',
        'Attachments must be between 1 byte and 4 MiB',
        HttpStatus.BAD_REQUEST,
      );
    }
    const uploaded = await this.storage.upload(buffer, dto.filename, dto.mimeType, {
      folder: 'private',
      allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
      maxSizeBytes: 4 * 1024 * 1024,
      isSensitive: true,
      ownerId: principal.userId,
    });
    return {
      key: uploaded.key,
      name: dto.filename,
      mimeType: uploaded.mimeType,
      sizeBytes: uploaded.sizeBytes,
      url: await this.storage.getSignedDownloadUrl(uploaded.key, 300, principal.userId),
    };
  }

  async listReviewQueue(principal: AuthPrincipal, query: AppealReviewQueueQueryDto) {
    const kind = this.reviewerKind(principal);
    if (!kind) {
      throw new ForbiddenError('You are not authorized to review student appeals');
    }
    if (principal.activeOrganizationId && !principal.isPlatformAdmin) {
      await this.resourceAuth.assertSchoolScope(
        principal,
        principal.activeSchoolId ?? (await this.firstSchoolId(principal)) ?? '',
      );
    }

    const baseWhere: Prisma.StudentAppealWhereInput = {
      ...(principal.isPlatformAdmin
        ? {}
        : { school: { organizationId: principal.activeOrganizationId ?? '' } }),
      ...(principal.activeSchoolId ? { schoolId: principal.activeSchoolId } : {}),
      ...(kind === 'TEACHER'
        ? { assignedReviewerId: principal.userId, targetOffice: AppealTargetOffice.TEACHER }
        : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.assignedToMe === 'true' ? { assignedReviewerId: principal.userId } : {}),
      ...(query.search
        ? {
            OR: [
              { referenceNumber: { contains: query.search, mode: 'insensitive' } },
              { resultTitle: { contains: query.search, mode: 'insensitive' } },
              { reason: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const where: Prisma.StudentAppealWhereInput = {
      ...baseWhere,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total, counts] = await Promise.all([
      this.prisma.studentAppeal.findMany({
        where,
        include: {
          student: {
            select: { firstName: true, lastName: true, studentNumber: true, userId: true },
          },
        },
        orderBy: { lastActivityAt: 'desc' },
        skip: query.skip,
        take: query.take,
      }),
      this.prisma.studentAppeal.count({ where }),
      this.prisma.studentAppeal.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    return {
      items: items.map((item) => ({
        ...this.summaryView(item),
        student: {
          id: item.studentId,
          name: `${item.student.firstName} ${item.student.lastName}`.trim(),
          studentNumber: item.student.studentNumber,
        },
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all])),
      kind,
    };
  }

  private async firstSchoolId(principal: AuthPrincipal): Promise<string | null> {
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId: principal.userId,
        organizationId: principal.activeOrganizationId ?? undefined,
        status: 'ACTIVE',
        schoolId: { not: null },
      },
      select: { schoolId: true },
    });
    return membership?.schoolId ?? null;
  }

  async getReviewAppeal(principal: AuthPrincipal, id: string) {
    const { appeal, kind } = await this.findReviewAppeal(principal, id);
    const canReply =
      appeal.status !== AppealStatus.DRAFT && appeal.status !== AppealStatus.CLOSED;
    return this.detailView(appeal, principal.userId, true, kind, canReply);
  }

  async sendReviewerMessage(principal: AuthPrincipal, id: string, dto: AppealMessageDto) {
    const { appeal } = await this.findReviewAppeal(principal, id);
    if (appeal.status === AppealStatus.DRAFT || appeal.status === AppealStatus.CLOSED) {
      throw new DomainException(
        'APPEAL_MESSAGING_CLOSED',
        'Messages are available only while an appeal is active',
        HttpStatus.CONFLICT,
      );
    }
    this.assertAttachmentOwnership(dto.attachments, principal.userId);
    const actor = await this.actor(principal);
    const now = this.now();

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.appealMessage.create({
        data: {
          appealId: appeal.id,
          authorId: principal.userId,
          authorName: actor.name,
          authorRole: actor.role,
          body: dto.body.trim(),
          attachments: this.attachmentsToJson(dto.attachments),
          isInternal: Boolean(dto.isInternal),
        },
      });
      await tx.studentAppeal.update({
        where: { id: appeal.id },
        data: {
          reviewerId: principal.userId,
          assignedReviewerId: appeal.assignedReviewerId ?? principal.userId,
          lastActivityAt: now,
        },
      });
      return created;
    });

    if (!dto.isInternal) {
      await this.notify({
        userId: appeal.submittedById,
        title: 'Reviewer replied to your appeal',
        body: `${appeal.referenceNumber}: new message`,
        appealId: appeal.id,
        referenceNumber: appeal.referenceNumber,
        status: appeal.status,
      });
    }

    return {
      id: message.id,
      body: message.body,
      isInternal: message.isInternal,
      createdAt: message.createdAt,
      attachments: await this.attachmentViews(message.attachments, principal.userId),
    };
  }

  private async applyGradeRevision(
    tx: Prisma.TransactionClient,
    appeal: AppealDetailRecord,
    principal: AuthPrincipal,
    dto: ReviewAppealTransitionDto,
    actor: { name: string; role: string },
  ) {
    const reason = dto.revisionReason?.trim() ?? '';
    if (reason.length < 5) {
      throw new DomainException(
        'REVISION_REASON_REQUIRED',
        'Explain why the published grade or record must change',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!appeal.resultId) {
      throw new DomainException(
        'GRADE_REVISION_NOT_APPLICABLE',
        'This complaint is not linked to a result that can be revised',
        HttpStatus.BAD_REQUEST,
      );
    }
    const approvedAt = this.now();
    let originalGrade = appeal.originalResult ?? '';
    let revisedGrade = dto.revisedResult?.trim() ?? '';
    let originalValue: Prisma.InputJsonValue = {};
    let revisedValue: Prisma.InputJsonValue = {};

    if (appeal.resultType === AppealResultType.EXAM) {
      const attempt = await tx.examAttempt.findFirst({
        where: {
          id: appeal.resultId,
          studentId: appeal.studentId,
          exam: { schoolId: appeal.schoolId },
        },
        select: {
          id: true,
          examId: true,
          score: true,
          percentage: true,
          exam: { select: { totalMarks: true } },
        },
      });
      if (!attempt) {
        throw new NotFoundException('Examination result');
      }
      if (dto.revisedScore === undefined) {
        throw new DomainException(
          'REVISED_SCORE_REQUIRED',
          'Provide the revised examination score',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (dto.revisedScore > attempt.exam.totalMarks) {
        throw new DomainException(
          'INVALID_REVISED_SCORE',
          `The revised score cannot exceed ${attempt.exam.totalMarks}`,
          HttpStatus.BAD_REQUEST,
        );
      }

      if (appeal.questionId) {
        const [question, answer] = await Promise.all([
          tx.question.findFirst({
            where: { id: appeal.questionId, examId: attempt.examId },
            select: { points: true },
          }),
          tx.answer.findFirst({
            where: { attemptId: attempt.id, questionId: appeal.questionId },
            select: { id: true, awardedPoints: true, isCorrect: true },
          }),
        ]);
        if (!question || !answer) {
          throw new NotFoundException('Graded examination answer');
        }
        if (dto.revisedScore > question.points) {
          throw new DomainException(
            'INVALID_REVISED_SCORE',
            `The revised question score cannot exceed ${question.points}`,
            HttpStatus.BAD_REQUEST,
          );
        }
        const previousPoints = answer.awardedPoints ?? 0;
        const delta = dto.revisedScore - previousPoints;
        await tx.answer.update({
          where: { id: answer.id },
          data: {
            awardedPoints: dto.revisedScore,
            isCorrect: dto.revisedScore >= question.points,
          },
        });
        const nextTotal = Math.max(
          0,
          Math.min(attempt.exam.totalMarks, (attempt.score ?? 0) + delta),
        );
        await tx.examAttempt.update({
          where: { id: attempt.id },
          data: {
            score: nextTotal,
            percentage: Math.round((nextTotal / attempt.exam.totalMarks) * 100),
            gradedAt: approvedAt,
            gradedById: principal.userId,
          },
        });
        originalGrade = `${previousPoints}/${question.points}`;
        revisedGrade = `${dto.revisedScore}/${question.points}`;
        originalValue = {
          questionId: appeal.questionId,
          awardedPoints: previousPoints,
          isCorrect: answer.isCorrect,
          attemptScore: attempt.score ?? 0,
        };
        revisedValue = {
          questionId: appeal.questionId,
          awardedPoints: dto.revisedScore,
          isCorrect: dto.revisedScore >= question.points,
          attemptScore: nextTotal,
        };
      } else {
        await tx.examAttempt.update({
          where: { id: attempt.id },
          data: {
            score: dto.revisedScore,
            percentage: Math.round((dto.revisedScore / attempt.exam.totalMarks) * 100),
            gradedAt: approvedAt,
            gradedById: principal.userId,
          },
        });
        originalGrade = `${attempt.score ?? 0}/${attempt.exam.totalMarks} (${attempt.percentage ?? 0}%)`;
        revisedGrade = `${dto.revisedScore}/${attempt.exam.totalMarks} (${Math.round((dto.revisedScore / attempt.exam.totalMarks) * 100)}%)`;
        originalValue = {
          score: attempt.score ?? 0,
          percentage: attempt.percentage ?? 0,
          totalMarks: attempt.exam.totalMarks,
        };
        revisedValue = {
          score: dto.revisedScore,
          percentage: Math.round((dto.revisedScore / attempt.exam.totalMarks) * 100),
          totalMarks: attempt.exam.totalMarks,
        };
      }
    } else if (appeal.resultType === AppealResultType.ASSIGNMENT) {
      const submission = await tx.submission.findFirst({
        where: {
          id: appeal.resultId,
          studentId: appeal.studentId,
          assignment: { schoolId: appeal.schoolId },
        },
        select: {
          id: true,
          score: true,
          assignment: { select: { maxScore: true } },
        },
      });
      if (!submission) {
        throw new NotFoundException('Assignment result');
      }
      if (dto.revisedScore === undefined) {
        throw new DomainException(
          'REVISED_SCORE_REQUIRED',
          'Provide the revised assignment score',
          HttpStatus.BAD_REQUEST,
        );
      }
      if (dto.revisedScore > submission.assignment.maxScore) {
        throw new DomainException(
          'INVALID_REVISED_SCORE',
          `The revised score cannot exceed ${submission.assignment.maxScore}`,
          HttpStatus.BAD_REQUEST,
        );
      }
      await tx.submission.update({
        where: { id: submission.id },
        data: { score: dto.revisedScore, gradedAt: approvedAt, gradedById: principal.userId },
      });
      originalGrade = `${submission.score ?? 0}/${submission.assignment.maxScore}`;
      revisedGrade = `${dto.revisedScore}/${submission.assignment.maxScore}`;
      originalValue = {
        score: submission.score ?? 0,
        maxScore: submission.assignment.maxScore,
      };
      revisedValue = { score: dto.revisedScore, maxScore: submission.assignment.maxScore };
    } else if (appeal.resultType === AppealResultType.ATTENDANCE) {
      if (!revisedGrade || !Object.values(AttendanceStatus).includes(revisedGrade as AttendanceStatus)) {
        throw new DomainException(
          'REVISED_ATTENDANCE_STATUS_REQUIRED',
          'Provide a valid revised attendance status',
          HttpStatus.BAD_REQUEST,
        );
      }
      const record = await tx.attendanceRecord.findFirst({
        where: { id: appeal.resultId, studentId: appeal.studentId, schoolId: appeal.schoolId },
        select: { id: true, status: true, recordedById: true },
      });
      if (!record) {
        throw new NotFoundException('Attendance record');
      }
      await tx.attendanceRecord.update({
        where: { id: record.id },
        data: {
          status: revisedGrade as AttendanceStatus,
          recordedById: principal.userId,
        },
      });
      originalGrade = record.status;
      originalValue = { status: record.status, recordedById: record.recordedById };
      revisedValue = { status: revisedGrade, recordedById: principal.userId };
    } else {
      throw new DomainException(
        'GRADE_REVISION_NOT_APPLICABLE',
        'This result type does not support a grade revision',
        HttpStatus.BAD_REQUEST,
      );
    }

    return tx.appealGradeRevision.create({
      data: {
        appealId: appeal.id,
        schoolId: appeal.schoolId,
        studentId: appeal.studentId,
        resultType: appeal.resultType,
        resultId: appeal.resultId,
        questionId: appeal.questionId,
        originalGrade,
        revisedGrade,
        originalValue,
        revisedValue,
        reason,
        reviewerId: principal.userId,
        reviewerName: actor.name,
        approvedById: principal.userId,
        approvedByName: actor.name,
        approvedAt,
        appliedAt: approvedAt,
      },
    });
  }

  async transitionAppeal(principal: AuthPrincipal, id: string, dto: ReviewAppealTransitionDto) {
    const { appeal, kind } = await this.findReviewAppeal(principal, id);
    const allowed = this.availableTransitions(kind, appeal.status, appeal.targetOffice);
    if (!allowed.includes(dto.status)) {
      throw new DomainException(
        'INVALID_APPEAL_TRANSITION',
        `The appeal cannot move from ${STATUS_LABELS[appeal.status]} to ${STATUS_LABELS[dto.status]}`,
        HttpStatus.CONFLICT,
      );
    }
    if (
      kind === 'TEACHER' &&
      ([AppealStatus.APPROVED, AppealStatus.REJECTED, AppealStatus.CLOSED] as AppealStatus[]).includes(
        dto.status,
      )
    ) {
      throw new ForbiddenError(
        'Final decisions and closures are made by the examination office or administration',
      );
    }
    const isDecision =
      dto.status === AppealStatus.APPROVED || dto.status === AppealStatus.REJECTED;
    if (isDecision && (!dto.decisionNote || dto.decisionNote.trim().length < 10)) {
      throw new DomainException(
        'DECISION_NOTE_REQUIRED',
        'Provide a clear decision explanation for the student',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (!isDecision && (dto.revisedScore !== undefined || dto.revisedResult)) {
      throw new DomainException(
        'REVISION_ONLY_ON_APPROVAL',
        'Published results can only be revised when an appeal is approved',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (
      dto.status === AppealStatus.APPROVED &&
      dto.revisedScore === undefined &&
      !dto.revisedResult?.trim()
    ) {
      const hasRevisionIntent = Boolean(dto.revisionReason?.trim());
      if (hasRevisionIntent) {
        throw new DomainException(
          'REVISED_VALUE_REQUIRED',
          'Provide the revised grade or score',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const context = await this.studentContextForAppeal(appeal);
    if (dto.assignedReviewerId) {
      await this.assertReviewerInSchool(context, dto.assignedReviewerId);
    }
    let assignedReviewerId =
      dto.assignedReviewerId ?? appeal.assignedReviewerId ?? principal.userId;
    if (!dto.assignedReviewerId) {
      if (dto.status === AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER) {
        assignedReviewerId =
          (await this.resolveOfficeReviewer(context, AppealTargetOffice.EXAMINATION_OFFICE)) ??
          assignedReviewerId;
      } else if (dto.status === AppealStatus.UNDER_ADMINISTRATION_REVIEW) {
        assignedReviewerId =
          (await this.resolveOfficeReviewer(context, AppealTargetOffice.ADMINISTRATION)) ??
          assignedReviewerId;
      }
    }
    const actor = await this.actor(principal);
    const now = this.now();
    let revision:
      | { id: string; revisedGrade: string | null; originalGrade: string | null }
      | undefined;
    let previousAssignee = appeal.assignedReviewerId;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status === AppealStatus.APPROVED && (dto.revisedScore !== undefined || dto.revisedResult)) {
        const createdRevision = await this.applyGradeRevision(tx, appeal, principal, dto, actor);
        revision = {
          id: createdRevision.id,
          revisedGrade: createdRevision.revisedGrade,
          originalGrade: createdRevision.originalGrade,
        };
      }

      previousAssignee = appeal.assignedReviewerId;

      const result = await tx.studentAppeal.update({
        where: { id: appeal.id },
        data: {
          status: dto.status,
          reviewNote: dto.reviewNote?.trim() ?? appeal.reviewNote,
          decisionNote:
            dto.decisionNote?.trim() ??
            (isDecision ? appeal.decisionNote : appeal.decisionNote),
          revisedResult: revision?.revisedGrade ?? dto.revisedResult ?? appeal.revisedResult,
          reviewerId: principal.userId,
          assignedReviewerId,
          decidedAt: isDecision ? now : appeal.decidedAt,
          decidedById: isDecision ? principal.userId : appeal.decidedById,
          closedAt: dto.status === AppealStatus.CLOSED ? now : appeal.closedAt,
          lastActivityAt: now,
        },
        include: {
          student: {
            select: { firstName: true, lastName: true, studentNumber: true, userId: true },
          },
          messages: { orderBy: { createdAt: 'asc' } },
          statusEvents: { orderBy: { createdAt: 'asc' } },
          gradeRevisions: { orderBy: { approvedAt: 'asc' } },
        },
      });

      await this.appendStatusEvent(tx, {
        appealId: appeal.id,
        fromStatus: appeal.status,
        toStatus: dto.status,
        actorId: principal.userId,
        actorName: actor.name,
        actorRole: actor.role,
        note: dto.decisionNote?.trim() ?? dto.reviewNote?.trim() ?? null,
        metadata: revision
          ? { gradeRevisionId: revision.id, originalGrade: revision.originalGrade, revisedGrade: revision.revisedGrade }
          : {},
      });

      return result;
    });

    await this.notify({
      userId: appeal.submittedById,
      title: `Appeal ${STATUS_LABELS[dto.status].toLowerCase()}`,
      body: `${appeal.referenceNumber}: ${dto.decisionNote?.trim() ?? dto.reviewNote?.trim() ?? STATUS_LABELS[dto.status]}`,
      appealId: appeal.id,
      referenceNumber: appeal.referenceNumber,
      status: dto.status,
    });
    if (previousAssignee !== updated.assignedReviewerId && updated.assignedReviewerId) {
      await this.notify({
        userId: updated.assignedReviewerId,
        title: 'Grade appeal assigned to you',
        body: `${appeal.referenceNumber}: ${appeal.resultTitle}`,
        appealId: appeal.id,
        referenceNumber: appeal.referenceNumber,
        status: dto.status,
      });
    }

    return this.detailView(updated, principal.userId, true, kind, updated.status !== AppealStatus.CLOSED);
  }

  private async studentContextForAppeal(appeal: AppealDetailRecord): Promise<StudentContext> {
    const student = await this.prisma.student.findUnique({
      where: { id: appeal.studentId },
      select: {
        firstName: true,
        lastName: true,
        studentNumber: true,
        status: true,
        schoolId: true,
        school: {
          select: {
            name: true,
            currency: true,
            timezone: true,
            organizationId: true,
            defaultDayStartTime: true,
            defaultDayEndTime: true,
          },
        },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            academicYear: {
              include: { terms: { orderBy: { sequence: 'asc' } } },
            },
            class: { include: { gradeLevel: { select: { name: true } } } },
            section: { select: { name: true } },
          },
        },
      },
    });
    if (!student) {
      throw new NotFoundException('Student');
    }

    const enrollments = [...student.enrollments].sort(
      (a, b) => b.academicYear.startDate.getTime() - a.academicYear.startDate.getTime(),
    );
    const enrollment =
      enrollments.find((item) => item.academicYear.isCurrent) ?? enrollments[0] ?? null;
    const terms = enrollment?.academicYear.terms ?? [];
    const now = this.now();
    const term =
      terms.find((item) => item.isCurrent) ??
      terms.find((item) => now >= item.startDate && now <= item.endDate) ??
      terms.find((item) => item.startDate <= now) ??
      terms[terms.length - 1] ??
      null;

    return {
      studentId: appeal.studentId,
      schoolId: student.schoolId,
      organizationId: student.school.organizationId,
      schoolName: student.school.name,
      schoolCurrency: student.school.currency,
      schoolTimezone: student.school.timezone,
      schoolDefaultDayStartTime: student.school.defaultDayStartTime,
      schoolDefaultDayEndTime: student.school.defaultDayEndTime,
      studentNumber: student.studentNumber,
      studentName: `${student.firstName} ${student.lastName}`.trim(),
      studentStatus: student.status,
      classId: enrollment?.classId ?? null,
      sectionId: enrollment?.sectionId ?? null,
      className: enrollment?.class.name ?? null,
      sectionName: enrollment?.section?.name ?? null,
      gradeLevel: enrollment?.class.gradeLevel?.name ?? null,
      academicYearId: enrollment?.academicYearId ?? null,
      academicYearName: enrollment?.academicYear.name ?? null,
      academicYearStart: enrollment?.academicYear.startDate ?? null,
      academicYearEnd: enrollment?.academicYear.endDate ?? null,
      termId: term?.id ?? null,
      termName: term?.name ?? null,
      terms: terms.map((item) => ({
        id: item.id,
        name: item.name,
        sequence: item.sequence,
        startDate: item.startDate,
        endDate: item.endDate,
        isCurrent: item.isCurrent,
      })),
    };
  }
}
