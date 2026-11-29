import { ForbiddenException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { DomainException } from '../../common/exceptions/domain.exception';
import {
  AppealResultType,
  AppealStatus,
  AttemptStatus,
  ExamStatus,
  ServiceRequestStatus,
  SubmissionStatus,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../database/prisma.service';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { ResourceAuthorizationService } from '../authorization/resource-authorization.service';
import {
  CreateAppealDto,
  CreateServiceRequestDto,
  ReviewAppealDto,
  ReviewServiceRequestDto,
  SendTeacherMessageDto,
  SubmitOwnAssignmentDto,
} from './dto/student-portal.dto';

export interface StudentDashboardItem {
  id: string;
  title: string;
  subject?: string;
  dueAt?: Date | null;
  startsAt?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
  publishedAt?: Date | null;
}

export interface StudentProfileView {
  studentNumber: string;
  name: string;
  status: string;
  school: string;
  academicYear: string | null;
  semester: string | null;
  gradeLevel: string | null;
  className: string | null;
  section: string | null;
}

export interface StudentMarkView {
  id: string;
  resultType: 'EXAM' | 'ASSIGNMENT';
  title: string;
  subject: string;
  score: number;
  maxScore: number;
  percentage: number;
  gradedAt: Date | null;
  termId: string | null;
  termName: string | null;
  termSequence: number | null;
}

export interface StudentSubjectPerformance {
  subjectId: string;
  subject: string;
  gradedCount: number;
  averagePercentage: number;
  latestPercentage: number;
}

export interface StudentTermProgress {
  currentTerm: string | null;
  previousTerm: string | null;
  currentAverage: number | null;
  previousAverage: number | null;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'insufficient-data';
}

export interface StudentAssignmentView {
  id: string;
  title: string;
  subject: string;
  dueAt: Date;
  maxScore: number;
  allowLate: boolean;
  submissionStatus: string | null;
  submittedAt: Date | null;
  score: number | null;
  feedback: string | null;
  canSubmit: boolean;
}

export interface StudentTimetableView {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string | null;
  room: string | null;
}

export interface StudentAbsenceView {
  id: string;
  date: Date;
  status: string;
  period: number;
  note: string | null;
}

export interface StudentAttendanceView {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  rate: number;
  byStatus: Record<string, number>;
  absences: StudentAbsenceView[];
}

export interface StudentTeacherContact {
  id: string;
  userId: string;
  name: string;
  subjects: string[];
}

export interface StudentMessageView {
  id: string;
  subject: string | null;
  body: string;
  teacher: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface StudentRequestView {
  id: string;
  referenceNumber: string;
  category: string;
  priority: string;
  subject: string;
  description: string;
  status: string;
  reviewNote: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface StudentAppealView {
  id: string;
  referenceNumber: string;
  resultType: string;
  resultId: string | null;
  resultTitle: string;
  originalResult: string | null;
  requestedOutcome: string;
  reason: string;
  status: string;
  reviewNote: string | null;
  decisionNote: string | null;
  revisedResult: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}

export interface StudentPortalOverview {
  profile: StudentProfileView;
  attendance: StudentAttendanceView;
  performance: {
    gradedCount: number;
    averagePercentage: number;
    gpa: number;
    gpaScale: number;
    subjects: StudentSubjectPerformance[];
  };
  assignments: {
    upcoming: StudentDashboardItem[];
    outstanding: StudentDashboardItem[];
  };
  exams: { upcoming: StudentDashboardItem[] };
  schedule: StudentTimetableView[];
  results: StudentMarkView[];
  announcements: StudentDashboardItem[];
  events: StudentDashboardItem[];
  inbox: { unreadMessages: number; unreadTeacherMessages: number; unreadNotifications: number };
  requests: { pending: number; items: StudentRequestView[] };
  appeals: { pending: number; items: StudentAppealView[] };
  warnings: string[];
  progress: StudentTermProgress;
  finance: { currency: string; outstandingMinor: number };
}

interface StudentContext {
  studentId: string;
  schoolId: string;
  organizationId: string;
  schoolName: string;
  schoolCurrency: string;
  schoolTimezone: string;
  studentNumber: string;
  studentName: string;
  studentStatus: string;
  classId: string | null;
  sectionId: string | null;
  className: string | null;
  sectionName: string | null;
  gradeLevel: string | null;
  academicYearId: string | null;
  academicYearName: string | null;
  academicYearStart: Date | null;
  academicYearEnd: Date | null;
  termId: string | null;
  termName: string | null;
  terms: Array<{
    id: string;
    name: string;
    sequence: number;
    startDate: Date;
    endDate: Date;
    isCurrent: boolean;
  }>;
}

const PENDING_REQUEST_STATUSES: ServiceRequestStatus[] = [
  ServiceRequestStatus.OPEN,
  ServiceRequestStatus.IN_PROGRESS,
  ServiceRequestStatus.WAITING_FOR_STUDENT,
];

const RESOLVED_REQUEST_STATUSES: ServiceRequestStatus[] = [
  ServiceRequestStatus.RESOLVED,
  ServiceRequestStatus.REJECTED,
  ServiceRequestStatus.CLOSED,
];

const PENDING_APPEAL_STATUSES: AppealStatus[] = [
  AppealStatus.SUBMITTED,
  AppealStatus.UNDER_REVIEW,
  AppealStatus.INFORMATION_REQUIRED,
];

const DECIDED_APPEAL_STATUSES: AppealStatus[] = [
  AppealStatus.APPROVED,
  AppealStatus.REJECTED,
  AppealStatus.CLOSED,
];

const GRADED_SUBMISSION_STATUSES: SubmissionStatus[] = [
  SubmissionStatus.GRADED,
  SubmissionStatus.RETURNED,
];

@Injectable()
export class StudentPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resourceAuth: ResourceAuthorizationService,
  ) {}

  private round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  private reference(prefix: string): string {
    return `${prefix}-${new Date().getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
  }

  private async context(principal: AuthPrincipal): Promise<StudentContext> {
    const student = await this.prisma.student.findFirst({
      where: {
        userId: principal.userId,
        deletedAt: null,
        school: {
          organizationId: principal.activeOrganizationId ?? undefined,
          deletedAt: null,
        },
        ...(principal.activeSchoolId ? { schoolId: principal.activeSchoolId } : {}),
      },
      include: {
        school: {
          select: { id: true, name: true, currency: true, timezone: true, organizationId: true },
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
      throw new ForbiddenException('Student profile not linked to the active school');
    }

    await this.resourceAuth.assertCanAccessStudent(principal, student.id);

    const enrollments = [...student.enrollments].sort(
      (a, b) => b.academicYear.startDate.getTime() - a.academicYear.startDate.getTime(),
    );
    const enrollment =
      enrollments.find((item) => item.academicYearId === principal.activeAcademicYearId) ??
      enrollments.find((item) => item.academicYear.isCurrent) ??
      enrollments[0] ??
      null;
    const terms = enrollment?.academicYear.terms ?? [];
    const now = new Date();
    const term =
      terms.find((item) => item.isCurrent) ??
      terms.find((item) => now >= item.startDate && now <= item.endDate) ??
      terms.find((item) => item.startDate <= now) ??
      terms[terms.length - 1] ??
      null;

    return {
      studentId: student.id,
      schoolId: student.schoolId,
      organizationId: student.school.organizationId,
      schoolName: student.school.name,
      schoolCurrency: student.school.currency,
      schoolTimezone: student.school.timezone,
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

  private async attendance(context: StudentContext): Promise<StudentAttendanceView> {
    const records = await this.prisma.attendanceRecord.findMany({
      where: {
        studentId: context.studentId,
        schoolId: context.schoolId,
        ...(context.academicYearStart && context.academicYearEnd
          ? {
              date: { gte: context.academicYearStart, lte: context.academicYearEnd },
            }
          : {}),
      },
      orderBy: { date: 'desc' },
      select: { id: true, date: true, status: true, period: true, note: true },
    });

    const byStatus: Record<string, number> = {};
    records.forEach((record) => {
      byStatus[record.status] = (byStatus[record.status] ?? 0) + 1;
    });

    const present = byStatus.PRESENT ?? 0;
    const absent = byStatus.ABSENT ?? 0;
    const late = byStatus.LATE ?? 0;
    const excused = byStatus.EXCUSED ?? 0;
    const halfDay = byStatus.HALF_DAY ?? 0;
    const considered = records.length - excused;
    const weighted = present + late * 0.5 + halfDay * 0.5;

    return {
      total: records.length,
      present,
      absent,
      late,
      excused,
      rate: considered > 0 ? this.round((weighted / considered) * 100) : 0,
      byStatus,
      absences: records
        .filter((record) => record.status === 'ABSENT' || record.status === 'LATE')
        .slice(0, 10)
        .map((record) => ({
          id: record.id,
          date: record.date,
          status: record.status,
          period: record.period,
          note: record.note,
        })),
    };
  }

  private async marks(context: StudentContext): Promise<StudentMarkView[]> {
    const [submissions, attempts] = await Promise.all([
      this.prisma.submission.findMany({
        where: {
          studentId: context.studentId,
          status: { in: GRADED_SUBMISSION_STATUSES },
          score: { not: null },
          assignment: {
            deletedAt: null,
            schoolId: context.schoolId,
            publishedAt: { not: null },
            maxScore: { gt: 0 },
          },
        },
        select: {
          id: true,
          score: true,
          gradedAt: true,
          assignment: {
            select: {
              title: true,
              maxScore: true,
              subject: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { gradedAt: 'desc' },
      }),
      this.prisma.examAttempt.findMany({
        where: {
          studentId: context.studentId,
          status: AttemptStatus.GRADED,
          exam: {
            deletedAt: null,
            schoolId: context.schoolId,
            status: { in: [ExamStatus.PUBLISHED, ExamStatus.GRADED, ExamStatus.ARCHIVED] },
          },
        },
        select: {
          id: true,
          score: true,
          percentage: true,
          gradedAt: true,
          exam: {
            select: {
              title: true,
              totalMarks: true,
              termId: true,
              subject: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { gradedAt: 'desc' },
      }),
    ]);

    const submissionMarks = submissions
      .filter((item) => item.score !== null && item.assignment.maxScore > 0)
      .map<StudentMarkView>((item) => ({
        id: item.id,
        resultType: 'ASSIGNMENT',
        title: item.assignment.title,
        subject: item.assignment.subject.name,
        score: item.score ?? 0,
        maxScore: item.assignment.maxScore,
        percentage: this.round(((item.score ?? 0) / item.assignment.maxScore) * 100),
        gradedAt: item.gradedAt,
        termId: null,
        termName: null,
        termSequence: null,
      }));

    const examMarks = attempts
      .map<StudentMarkView>((item) => {
        const score = item.score ?? 0;
        const maxScore = item.exam.totalMarks || 100;
        const term = context.terms.find((candidate) => candidate.id === item.exam.termId) ?? null;
        return {
          id: item.id,
          resultType: 'EXAM',
          title: item.exam.title,
          subject: item.exam.subject.name,
          score,
          maxScore,
          percentage:
            item.percentage !== null ? item.percentage : this.round((score / maxScore) * 100),
          gradedAt: item.gradedAt,
          termId: term?.id ?? null,
          termName: term?.name ?? null,
          termSequence: term?.sequence ?? null,
        };
      })
      .filter((item) => item.score > 0 || item.percentage > 0);

    return [...submissionMarks, ...examMarks].sort(
      (a, b) => (b.gradedAt?.getTime() ?? 0) - (a.gradedAt?.getTime() ?? 0),
    );
  }

  private subjectPerformance(marks: StudentMarkView[]): StudentSubjectPerformance[] {
    const grouped = new Map<
      string,
      { subjectId: string; subject: string; total: number; count: number; latest: number }
    >();

    marks.forEach((mark) => {
      const current = grouped.get(mark.subject) ?? {
        subjectId: mark.subject,
        subject: mark.subject,
        total: 0,
        count: 0,
        latest: 0,
      };
      current.total += mark.percentage;
      current.count += 1;
      if (!current.latest) current.latest = mark.percentage;
      grouped.set(mark.subject, current);
    });

    return [...grouped.values()]
      .map((item) => ({
        subjectId: item.subjectId,
        subject: item.subject,
        gradedCount: item.count,
        averagePercentage: this.round(item.total / item.count),
        latestPercentage: this.round(item.latest),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  }

  private termProgress(context: StudentContext, marks: StudentMarkView[]): StudentTermProgress {
    const averages = context.terms
      .map((term) => {
        const values = marks.filter((mark) => mark.termId === term.id);
        return {
          term,
          average: values.length
            ? this.round(values.reduce((sum, mark) => sum + mark.percentage, 0) / values.length)
            : null,
        };
      })
      .filter((item) => item.average !== null);

    if (!averages.length) {
      return {
        currentTerm: context.termName,
        previousTerm: null,
        currentAverage: null,
        previousAverage: null,
        delta: null,
        direction: 'insufficient-data',
      };
    }

    const foundIndex = averages.findIndex((item) => item.term.id === context.termId);
    const currentIndex = foundIndex >= 0 ? foundIndex : averages.length - 1;
    const current = averages[currentIndex];
    const previous = averages[currentIndex - 1] ?? null;
    const currentAverage = current.average as number;
    const previousAverage = previous?.average ?? null;
    const delta = previousAverage === null ? null : this.round(currentAverage - previousAverage);

    return {
      currentTerm: current.term.name,
      previousTerm: previous?.term.name ?? null,
      currentAverage,
      previousAverage,
      delta,
      direction:
        delta === null ? 'insufficient-data' : delta > 0.5 ? 'up' : delta < -0.5 ? 'down' : 'flat',
    };
  }

  private async assignments(context: StudentContext): Promise<StudentAssignmentView[]> {
    if (!context.classId) return [];

    const now = new Date();
    const records = await this.prisma.assignment.findMany({
      where: {
        schoolId: context.schoolId,
        classId: context.classId,
        deletedAt: null,
        publishedAt: { not: null, lte: now },
      },
      orderBy: { dueAt: 'asc' },
      take: 50,
      select: {
        id: true,
        title: true,
        dueAt: true,
        maxScore: true,
        allowLate: true,
        subject: { select: { name: true } },
        submissions: {
          where: { studentId: context.studentId },
          take: 1,
          select: {
            status: true,
            submittedAt: true,
            score: true,
            feedback: true,
          },
        },
      },
    });

    return records.map((record) => {
      const submission = record.submissions[0] ?? null;
      const submitted = Boolean(submission?.submittedAt);
      const closed =
        submission?.status === SubmissionStatus.GRADED ||
        submission?.status === SubmissionStatus.RETURNED;
      return {
        id: record.id,
        title: record.title,
        subject: record.subject.name,
        dueAt: record.dueAt,
        maxScore: record.maxScore,
        allowLate: record.allowLate,
        submissionStatus: submission?.status ?? null,
        submittedAt: submission?.submittedAt ?? null,
        score: submission?.score ?? null,
        feedback: submission?.feedback ?? null,
        canSubmit: !submitted && !closed && (record.allowLate || record.dueAt >= now),
      };
    });
  }

  private async upcomingExams(context: StudentContext): Promise<StudentDashboardItem[]> {
    if (!context.classId) return [];

    const exams = await this.prisma.exam.findMany({
      where: {
        schoolId: context.schoolId,
        classId: context.classId,
        deletedAt: null,
        status: { in: [ExamStatus.SCHEDULED, ExamStatus.PUBLISHED, ExamStatus.ONGOING] },
        startsAt: { gte: new Date() },
      },
      orderBy: { startsAt: 'asc' },
      take: 10,
      select: {
        id: true,
        title: true,
        startsAt: true,
        subject: { select: { name: true } },
      },
    });

    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      subject: exam.subject.name,
      startsAt: exam.startsAt,
    }));
  }

  private async timetable(context: StudentContext): Promise<StudentTimetableView[]> {
    if (!context.classId) return [];

    const entries = await this.prisma.timetableEntry.findMany({
      where: {
        schoolId: context.schoolId,
        classId: context.classId,
        ...(context.sectionId ? { sectionId: context.sectionId } : {}),
        ...(context.academicYearId ? { academicYearId: context.academicYearId } : {}),
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      select: {
        id: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        subject: { select: { name: true } },
        teacher: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
        room: { select: { name: true } },
      },
    });

    return entries.map((entry) => ({
      id: entry.id,
      dayOfWeek: entry.dayOfWeek,
      startTime: entry.startTime,
      endTime: entry.endTime,
      subject: entry.subject.name,
      teacher: entry.teacher ? `${entry.teacher.firstName} ${entry.teacher.lastName}`.trim() : null,
      room: entry.room?.name ?? null,
    }));
  }

  private currentDayOfWeek(context: StudentContext): number {
    const weekday = new Intl.DateTimeFormat('en-US', {
      timeZone: context.schoolTimezone || 'Africa/Addis_Ababa',
      weekday: 'short',
    }).format(new Date());
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
  }

  private async teacherContacts(context: StudentContext): Promise<StudentTeacherContact[]> {
    if (!context.classId) return [];

    const [assignments, entries] = await Promise.all([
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
          subject: { select: { name: true } },
          teacher: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              userId: true,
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
          subject: { select: { name: true } },
          teacher: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              userId: true,
            },
          },
        },
      }),
    ]);

    const contacts = new Map<string, StudentTeacherContact>();
    [...assignments, ...entries].forEach((item) => {
      const teacher = item.teacher;
      if (!teacher?.userId) return;
      const current = contacts.get(teacher.id) ?? {
        id: teacher.id,
        userId: teacher.userId,
        name: `${teacher.firstName} ${teacher.lastName}`.trim(),
        subjects: [],
      };
      if (!current.subjects.includes(item.subject.name)) current.subjects.push(item.subject.name);
      contacts.set(teacher.id, current);
    });

    return [...contacts.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private async messages(context: StudentContext, principal: AuthPrincipal) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.message.findMany({
        where: {
          recipientId: principal.userId,
          ...(context.organizationId ? { organizationId: context.organizationId } : {}),
          sender: { teacher: { schoolId: context.schoolId } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          subject: true,
          body: true,
          readAt: true,
          createdAt: true,
          sender: {
            select: {
              firstName: true,
              lastName: true,
              teacher: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.prisma.message.count({
        where: {
          recipientId: principal.userId,
          readAt: null,
          ...(context.organizationId ? { organizationId: context.organizationId } : {}),
          sender: { teacher: { schoolId: context.schoolId } },
        },
      }),
    ]);

    return {
      unreadCount,
      items: items.map<StudentMessageView>((item) => ({
        id: item.id,
        subject: item.subject,
        body: item.body,
        teacher: item.sender.teacher
          ? `${item.sender.teacher.firstName} ${item.sender.teacher.lastName}`.trim()
          : `${item.sender.firstName} ${item.sender.lastName}`.trim(),
        readAt: item.readAt,
        createdAt: item.createdAt,
      })),
    };
  }

  async overview(principal: AuthPrincipal): Promise<StudentPortalOverview> {
    const context = await this.context(principal);
    const [
      attendanceData,
      marks,
      assignmentData,
      exams,
      schedule,
      announcements,
      events,
      inbox,
      requests,
      appeals,
      finance,
    ] = await Promise.all([
      this.attendance(context),
      this.marks(context),
      this.assignments(context),
      this.upcomingExams(context),
      this.timetable(context),
      this.prisma.announcement.findMany({
        where: {
          schoolId: context.schoolId,
          publishedAt: { not: null, lte: new Date() },
          OR: [
            { classId: null, audience: 'ALL' },
            ...(context.classId ? [{ classId: context.classId }] : []),
          ],
        },
        orderBy: { publishedAt: 'desc' },
        take: 5,
        select: { id: true, title: true, publishedAt: true },
      }),
      this.prisma.academicCalendarEvent.findMany({
        where: { schoolId: context.schoolId, startDate: { gte: new Date() } },
        orderBy: { startDate: 'asc' },
        take: 5,
        select: { id: true, title: true, startDate: true, endDate: true },
      }),
      this.prisma.message.count({
        where: {
          recipientId: principal.userId,
          readAt: null,
          ...(context.organizationId ? { organizationId: context.organizationId } : {}),
        },
      }),
      this.prisma.studentServiceRequest.findMany({
        where: { studentId: context.studentId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.studentAppeal.findMany({
        where: { studentId: context.studentId },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      this.prisma.invoice.aggregate({
        where: {
          studentId: context.studentId,
          deletedAt: null,
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        _sum: { balanceMinor: true },
      }),
    ]);

    const teacherMessages = await this.messages(context, principal);
    const unreadNotifications = await this.prisma.notification.count({
      where: { userId: principal.userId, readAt: null },
    });
    const averagePercentage = marks.length
      ? this.round(marks.reduce((sum, mark) => sum + mark.percentage, 0) / marks.length)
      : 0;
    const subjects = this.subjectPerformance(marks);
    const outstanding = assignmentData.filter(
      (item) => !item.submittedAt && !item.submissionStatus?.startsWith('GRADE'),
    );
    const warnings: string[] = [];
    if (attendanceData.total > 0 && attendanceData.rate < 80) {
      warnings.push(`Attendance is ${attendanceData.rate}%, below the 80% threshold.`);
    }
    subjects
      .filter((item) => item.averagePercentage < 50)
      .forEach((item) => warnings.push(`${item.subject} average is ${item.averagePercentage}%.`));
    if (outstanding.length > 0) {
      warnings.push(
        `${outstanding.length} unsubmitted assignment${outstanding.length === 1 ? '' : 's'} are still outstanding.`,
      );
    }

    return {
      profile: {
        studentNumber: context.studentNumber,
        name: context.studentName,
        status: context.studentStatus,
        school: context.schoolName,
        academicYear: context.academicYearName,
        semester: context.termName,
        gradeLevel: context.gradeLevel,
        className: context.className,
        section: context.sectionName,
      },
      attendance: attendanceData,
      performance: {
        gradedCount: marks.length,
        averagePercentage,
        gpa: this.round(averagePercentage / 25),
        gpaScale: 4,
        subjects,
      },
      assignments: {
        upcoming: assignmentData
          .filter((item) => item.canSubmit && item.dueAt >= new Date())
          .slice(0, 5)
          .map((item) => ({
            id: item.id,
            title: item.title,
            subject: item.subject,
            dueAt: item.dueAt,
          })),
        outstanding: outstanding.slice(0, 10).map((item) => ({
          id: item.id,
          title: item.title,
          subject: item.subject,
          dueAt: item.dueAt,
        })),
      },
      exams: { upcoming: exams },
      schedule: schedule.filter((item) => item.dayOfWeek === this.currentDayOfWeek(context)),
      results: marks.slice(0, 5),
      announcements: announcements.map((item) => ({
        id: item.id,
        title: item.title,
        publishedAt: item.publishedAt,
      })),
      events: events.map((item) => ({
        id: item.id,
        title: item.title,
        startDate: item.startDate,
        endDate: item.endDate,
      })),
      inbox: {
        unreadMessages: inbox,
        unreadTeacherMessages: teacherMessages.unreadCount,
        unreadNotifications,
      },
      requests: {
        pending: requests.filter((item) => PENDING_REQUEST_STATUSES.includes(item.status)).length,
        items: requests.map((item) => this.requestView(item)),
      },
      appeals: {
        pending: appeals.filter((item) => PENDING_APPEAL_STATUSES.includes(item.status)).length,
        items: appeals.map((item) => this.appealView(item)),
      },
      warnings,
      progress: this.termProgress(context, marks),
      finance: {
        currency: context.schoolCurrency,
        outstandingMinor: finance._sum.balanceMinor ?? 0,
      },
    };
  }

  private requestView(request: {
    id: string;
    referenceNumber: string;
    category: string;
    priority: string;
    subject: string;
    description: string;
    status: string;
    reviewNote: string | null;
    createdAt: Date;
    resolvedAt: Date | null;
  }): StudentRequestView {
    return {
      id: request.id,
      referenceNumber: request.referenceNumber,
      category: request.category,
      priority: request.priority,
      subject: request.subject,
      description: request.description,
      status: request.status,
      reviewNote: request.reviewNote,
      createdAt: request.createdAt,
      resolvedAt: request.resolvedAt,
    };
  }

  private appealView(appeal: {
    id: string;
    referenceNumber: string;
    resultType: string;
    resultId: string | null;
    resultTitle: string;
    originalResult: string | null;
    requestedOutcome: string;
    reason: string;
    status: string;
    reviewNote: string | null;
    decisionNote: string | null;
    revisedResult: string | null;
    decidedAt: Date | null;
    createdAt: Date;
  }): StudentAppealView {
    return {
      id: appeal.id,
      referenceNumber: appeal.referenceNumber,
      resultType: appeal.resultType,
      resultId: appeal.resultId,
      resultTitle: appeal.resultTitle,
      originalResult: appeal.originalResult,
      requestedOutcome: appeal.requestedOutcome,
      reason: appeal.reason,
      status: appeal.status,
      reviewNote: appeal.reviewNote,
      decisionNote: appeal.decisionNote,
      revisedResult: appeal.revisedResult,
      decidedAt: appeal.decidedAt,
      createdAt: appeal.createdAt,
    };
  }

  async listAssignments(principal: AuthPrincipal) {
    const context = await this.context(principal);
    return this.assignments(context);
  }

  async submitAssignment(
    principal: AuthPrincipal,
    assignmentId: string,
    dto: SubmitOwnAssignmentDto,
  ) {
    const context = await this.context(principal);
    if (!context.classId) throw new ForbiddenException('No active class enrollment found');

    const assignment = await this.prisma.assignment.findFirst({
      where: {
        id: assignmentId,
        schoolId: context.schoolId,
        classId: context.classId,
        deletedAt: null,
        publishedAt: { not: null, lte: new Date() },
      },
      select: { id: true, dueAt: true, allowLate: true },
    });

    if (!assignment) throw new NotFoundException('Assignment not found for your class');

    const existing = await this.prisma.submission.findUnique({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: context.studentId,
        },
      },
      select: { status: true },
    });

    if (existing && GRADED_SUBMISSION_STATUSES.includes(existing.status)) {
      throw new DomainException(
        'SUBMISSION_ALREADY_GRADED',
        'This assignment has already been graded and cannot be changed',
        HttpStatus.CONFLICT,
      );
    }

    const now = new Date();
    const isLate = now > assignment.dueAt;
    if (isLate && !assignment.allowLate) {
      throw new DomainException(
        'SUBMISSION_CLOSED',
        'The deadline has passed and late submissions are not accepted',
        HttpStatus.BAD_REQUEST,
      );
    }

    return this.prisma.submission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: context.studentId,
        },
      },
      update: {
        content: dto.content,
        attachments: dto.attachments ?? [],
        status: isLate ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
        submittedAt: now,
      },
      create: {
        assignmentId,
        studentId: context.studentId,
        content: dto.content,
        attachments: dto.attachments ?? [],
        status: isLate ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED,
        submittedAt: now,
      },
    });
  }

  async listTimetable(principal: AuthPrincipal) {
    const context = await this.context(principal);
    const week = await this.timetable(context);
    return {
      today: this.currentDayOfWeek(context),
      entries: week,
    };
  }

  async listAttendance(principal: AuthPrincipal) {
    const context = await this.context(principal);
    return this.attendance(context);
  }

  async listResults(principal: AuthPrincipal) {
    const context = await this.context(principal);
    const marks = await this.marks(context);
    return {
      items: marks,
      subjects: this.subjectPerformance(marks),
      progress: this.termProgress(context, marks),
      gpa: marks.length
        ? this.round(marks.reduce((sum, mark) => sum + mark.percentage, 0) / marks.length / 25)
        : 0,
      gpaScale: 4,
    };
  }

  async listTeachers(principal: AuthPrincipal) {
    const context = await this.context(principal);
    return this.teacherContacts(context);
  }

  async listMessages(principal: AuthPrincipal) {
    const context = await this.context(principal);
    return this.messages(context, principal);
  }

  async sendTeacherMessage(principal: AuthPrincipal, dto: SendTeacherMessageDto) {
    const context = await this.context(principal);
    const teachers = await this.teacherContacts(context);
    const teacher = teachers.find((item) => item.id === dto.teacherId);
    if (!teacher) throw new ForbiddenException('You are not assigned to this teacher');

    return this.prisma.message.create({
      data: {
        organizationId: context.organizationId || null,
        senderId: principal.userId,
        recipientId: teacher.userId,
        subject: dto.subject,
        body: dto.body,
      },
    });
  }

  async markMessageRead(principal: AuthPrincipal, messageId: string) {
    const context = await this.context(principal);
    const message = await this.prisma.message.findFirst({
      where: {
        id: messageId,
        recipientId: principal.userId,
        sender: { teacher: { schoolId: context.schoolId } },
      },
      select: { id: true, readAt: true },
    });
    if (!message) throw new NotFoundException('Message not found');
    if (message.readAt) return { id: message.id, readAt: message.readAt };

    return this.prisma.message.update({
      where: { id: message.id },
      data: { readAt: new Date() },
      select: { id: true, readAt: true },
    });
  }

  async listRequests(principal: AuthPrincipal) {
    const context = await this.context(principal);
    const items = await this.prisma.studentServiceRequest.findMany({
      where: { studentId: context.studentId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return {
      pending: items.filter((item) => PENDING_REQUEST_STATUSES.includes(item.status)).length,
      items: items.map((item) => this.requestView(item)),
    };
  }

  async createRequest(principal: AuthPrincipal, dto: CreateServiceRequestDto) {
    const context = await this.context(principal);
    return this.prisma.studentServiceRequest.create({
      data: {
        schoolId: context.schoolId,
        studentId: context.studentId,
        submittedById: principal.userId,
        referenceNumber: this.reference('SR'),
        category: dto.category,
        priority: dto.priority ?? 'NORMAL',
        subject: dto.subject,
        description: dto.description,
        attachments: dto.attachments ?? [],
      },
    });
  }

  async reviewRequest(principal: AuthPrincipal, id: string, dto: ReviewServiceRequestDto) {
    const request = await this.prisma.studentServiceRequest.findFirst({
      where: {
        id,
        ...(principal.isPlatformAdmin
          ? {}
          : { school: { organizationId: principal.activeOrganizationId ?? '' } }),
      },
      select: { id: true, schoolId: true },
    });
    if (!request) throw new NotFoundException('Student request not found');
    await this.resourceAuth.assertSchoolScope(principal, request.schoolId);

    const resolved = RESOLVED_REQUEST_STATUSES.includes(dto.status);
    return this.prisma.studentServiceRequest.update({
      where: { id: request.id },
      data: {
        status: dto.status,
        reviewNote: dto.reviewNote,
        reviewedById: principal.userId,
        reviewedAt: new Date(),
        resolvedAt: resolved ? new Date() : null,
      },
    });
  }

  async listAppeals(principal: AuthPrincipal) {
    const context = await this.context(principal);
    const [items, resultData] = await Promise.all([
      this.prisma.studentAppeal.findMany({
        where: { studentId: context.studentId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.listResults(principal),
    ]);

    return {
      pending: items.filter((item) => PENDING_APPEAL_STATUSES.includes(item.status)).length,
      items: items.map((item) => this.appealView(item)),
      appealableResults: resultData.items.map((item) => ({
        resultId: item.id,
        resultType: item.resultType,
        title: `${item.title} - ${item.subject}`,
        originalResult: `${item.score}/${item.maxScore} (${item.percentage}%)`,
      })),
    };
  }

  async createAppeal(principal: AuthPrincipal, dto: CreateAppealDto) {
    const context = await this.context(principal);
    let resultTitle = dto.resultTitle;
    let originalResult = dto.originalResult ?? null;

    if (
      dto.resultId &&
      (dto.resultType === AppealResultType.EXAM || dto.resultType === AppealResultType.ASSIGNMENT)
    ) {
      const results = await this.listResults(principal);
      const result = results.items.find(
        (item) => item.id === dto.resultId && item.resultType === dto.resultType,
      );
      if (!result) throw new NotFoundException('Published result not found for this appeal');
      resultTitle = `${result.title} - ${result.subject}`;
      originalResult = `${result.score}/${result.maxScore} (${result.percentage}%)`;
    } else if (dto.resultType === AppealResultType.ATTENDANCE && dto.resultId) {
      const record = await this.prisma.attendanceRecord.findFirst({
        where: { id: dto.resultId, studentId: context.studentId, schoolId: context.schoolId },
        select: { date: true, status: true },
      });
      if (!record) throw new NotFoundException('Attendance record not found for this appeal');
      resultTitle = `${record.status} on ${record.date.toISOString().slice(0, 10)}`;
      originalResult = record.status;
    }

    const existing = await this.prisma.studentAppeal.findFirst({
      where: {
        studentId: context.studentId,
        resultId: dto.resultId ?? null,
        status: { in: PENDING_APPEAL_STATUSES },
      },
      select: { id: true },
    });
    if (existing) {
      throw new DomainException(
        'APPEAL_ALREADY_PENDING',
        'An appeal is already pending for this result',
        HttpStatus.CONFLICT,
      );
    }

    return this.prisma.studentAppeal.create({
      data: {
        schoolId: context.schoolId,
        studentId: context.studentId,
        submittedById: principal.userId,
        referenceNumber: this.reference('AP'),
        resultType: dto.resultType,
        resultId: dto.resultId ?? null,
        resultTitle,
        originalResult,
        requestedOutcome: dto.requestedOutcome,
        reason: dto.reason,
        attachments: dto.attachments ?? [],
      },
    });
  }

  async reviewAppeal(principal: AuthPrincipal, id: string, dto: ReviewAppealDto) {
    const appeal = await this.prisma.studentAppeal.findFirst({
      where: {
        id,
        ...(principal.isPlatformAdmin
          ? {}
          : { school: { organizationId: principal.activeOrganizationId ?? '' } }),
      },
      select: { id: true, schoolId: true },
    });
    if (!appeal) throw new NotFoundException('Student appeal not found');
    await this.resourceAuth.assertSchoolScope(principal, appeal.schoolId);

    const decided = DECIDED_APPEAL_STATUSES.includes(dto.status);
    return this.prisma.studentAppeal.update({
      where: { id: appeal.id },
      data: {
        status: dto.status,
        reviewNote: dto.reviewNote,
        decisionNote: dto.decisionNote,
        revisedResult: dto.revisedResult,
        reviewerId: principal.userId,
        decidedAt: decided ? new Date() : null,
      },
    });
  }
}
