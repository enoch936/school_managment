import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';

export interface TrendPoint {
  label: string;
  value: number;
}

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

export interface StudentDashboardOverview {
  profile: {
    studentNumber: string;
    name: string;
    status: string;
    school: string;
    academicYear: string | null;
    className: string | null;
    section: string | null;
  };
  attendance: {
    total: number;
    present: number;
    absent: number;
    late: number;
    rate: number;
  };
  performance: {
    gradedCount: number;
    averagePercentage: number;
  };
  assignments: { upcoming: StudentDashboardItem[] };
  exams: { upcoming: StudentDashboardItem[] };
  announcements: StudentDashboardItem[];
  events: StudentDashboardItem[];
  inbox: { unreadMessages: number; unreadNotifications: number };
  finance: { currency: string; outstandingMinor: number };
}

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(organizationId: string) {
    const [students, activeStudents, teachers, classes, schools, outstanding, collected] =
      await this.prisma.$transaction([
        this.prisma.student.count({ where: { school: { organizationId }, deletedAt: null } }),
        this.prisma.student.count({
          where: { school: { organizationId }, deletedAt: null, status: 'ACTIVE' },
        }),
        this.prisma.teacher.count({ where: { school: { organizationId }, deletedAt: null } }),
        this.prisma.class.count({ where: { school: { organizationId }, deletedAt: null } }),
        this.prisma.school.count({ where: { organizationId, deletedAt: null } }),
        this.prisma.invoice.aggregate({
          where: {
            school: { organizationId },
            status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
          },
          _sum: { balanceMinor: true },
        }),
        this.prisma.payment.aggregate({
          where: { school: { organizationId }, status: 'SUCCEEDED' },
          _sum: { amountMinor: true },
        }),
      ]);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const schoolIds = (
      await this.prisma.school.findMany({
        where: { organizationId, deletedAt: null },
        select: { id: true },
      })
    ).map((s) => s.id);

    const attendanceToday = await this.prisma.attendanceRecord.groupBy({
      by: ['status'],
      where: { schoolId: { in: schoolIds }, date: today },
      _count: { _all: true },
    });

    const byStatus: Record<string, number> = {};
    attendanceToday.forEach((a) => (byStatus[a.status] = a._count._all));
    const attendanceTotal = Object.values(byStatus).reduce((a, b) => a + b, 0);
    const present = (byStatus.PRESENT ?? 0) + (byStatus.LATE ?? 0);

    return {
      students: { total: students, active: activeStudents },
      teachers,
      classes,
      schools,
      finance: {
        currency: 'ETB',
        outstandingMinor: outstanding._sum.balanceMinor ?? 0,
        collectedMinor: collected._sum.amountMinor ?? 0,
      },
      attendanceToday: {
        total: attendanceTotal,
        present,
        rate: attendanceTotal ? Math.round((present / attendanceTotal) * 1000) / 10 : 0,
        byStatus,
      },
    };
  }

  async enrollmentTrend(organizationId: string, months = 6): Promise<TrendPoint[]> {
    const since = new Date();
    since.setMonth(since.getMonth() - (months - 1));
    since.setDate(1);
    since.setUTCHours(0, 0, 0, 0);

    const records = await this.prisma.student.findMany({
      where: { school: { organizationId }, createdAt: { gte: since } },
      select: { createdAt: true },
    });

    const buckets = new Map<string, number>();
    for (let i = 0; i < months; i += 1) {
      const d = new Date(since);
      d.setMonth(since.getMonth() + i);
      buckets.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, 0);
    }
    records.forEach((r) => {
      const key = `${r.createdAt.getFullYear()}-${String(r.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
    });

    return [...buckets.entries()].map(([label, value]) => ({ label, value }));
  }

  async studentOverview(principal: AuthPrincipal): Promise<StudentDashboardOverview> {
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
      select: {
        id: true,
        schoolId: true,
        studentNumber: true,
        firstName: true,
        lastName: true,
        status: true,
        school: { select: { name: true } },
        enrollments: {
          where: { status: 'ACTIVE' },
          orderBy: { enrolledAt: 'desc' },
          take: 1,
          select: {
            academicYear: {
              select: { id: true, name: true, startDate: true, endDate: true },
            },
            class: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!student) {
      throw new ForbiddenException('Student profile not linked to the active school');
    }

    const enrollment = student.enrollments[0] ?? null;
    const classId = enrollment?.class.id ?? '';
    const academicYear = enrollment?.academicYear ?? null;
    const now = new Date();
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const [
      attendanceRecords,
      gradedSubmissions,
      upcomingAssignments,
      upcomingExams,
      announcements,
      events,
      unreadMessages,
      unreadNotifications,
      outstanding,
    ] = await this.prisma.$transaction([
      this.prisma.attendanceRecord.findMany({
        where: {
          studentId: student.id,
          ...(academicYear
            ? { date: { gte: academicYear.startDate, lte: academicYear.endDate } }
            : {}),
        },
        select: { status: true },
      }),
      this.prisma.submission.findMany({
        where: {
          studentId: student.id,
          status: { in: ['GRADED', 'RETURNED'] },
          score: { not: null },
        },
        select: { score: true, assignment: { select: { maxScore: true } } },
      }),
      this.prisma.assignment.findMany({
        where: {
          schoolId: student.schoolId,
          classId,
          deletedAt: null,
          publishedAt: { not: null, lte: now },
          dueAt: { gte: now },
        },
        orderBy: { dueAt: 'asc' },
        take: 5,
        select: {
          id: true,
          title: true,
          dueAt: true,
          subject: { select: { name: true } },
        },
      }),
      this.prisma.exam.findMany({
        where: {
          schoolId: student.schoolId,
          classId,
          deletedAt: null,
          status: { in: ['SCHEDULED', 'PUBLISHED', 'ONGOING'] },
          startsAt: { gte: now },
        },
        orderBy: { startsAt: 'asc' },
        take: 5,
        select: {
          id: true,
          title: true,
          startsAt: true,
          subject: { select: { name: true } },
        },
      }),
      this.prisma.announcement.findMany({
        where: {
          schoolId: student.schoolId,
          publishedAt: { not: null, lte: now },
          OR: [{ classId: null, audience: 'ALL' }, { classId }],
        },
        orderBy: { publishedAt: 'desc' },
        take: 5,
        select: { id: true, title: true, publishedAt: true },
      }),
      this.prisma.academicCalendarEvent.findMany({
        where: { schoolId: student.schoolId, startDate: { gte: today } },
        orderBy: { startDate: 'asc' },
        take: 5,
        select: { id: true, title: true, startDate: true, endDate: true },
      }),
      this.prisma.message.count({
        where: {
          recipientId: principal.userId,
          readAt: null,
          ...(principal.activeOrganizationId
            ? { organizationId: principal.activeOrganizationId }
            : {}),
        },
      }),
      this.prisma.notification.count({ where: { userId: principal.userId, readAt: null } }),
      this.prisma.invoice.aggregate({
        where: {
          studentId: student.id,
          deletedAt: null,
          status: { in: ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'] },
        },
        _sum: { balanceMinor: true },
      }),
    ]);

    const attendanceTotal = attendanceRecords.length;
    const present = attendanceRecords.filter((record) => record.status === 'PRESENT').length;
    const late = attendanceRecords.filter((record) => record.status === 'LATE').length;
    const absent = attendanceRecords.filter((record) => record.status === 'ABSENT').length;
    const graded = gradedSubmissions.filter(
      (submission) => submission.score !== null && submission.assignment.maxScore > 0,
    );
    const averagePercentage = graded.length
      ? Math.round(
          graded.reduce(
            (sum, submission) =>
              sum + ((submission.score ?? 0) / submission.assignment.maxScore) * 100,
            0,
          ) / graded.length,
        )
      : 0;

    return {
      profile: {
        studentNumber: student.studentNumber,
        name: `${student.firstName} ${student.lastName}`.trim(),
        status: student.status,
        school: student.school.name,
        academicYear: academicYear?.name ?? null,
        className: enrollment?.class.name ?? null,
        section: enrollment?.section?.name ?? null,
      },
      attendance: {
        total: attendanceTotal,
        present,
        absent,
        late,
        rate: attendanceTotal ? Math.round(((present + late) / attendanceTotal) * 1000) / 10 : 0,
      },
      performance: {
        gradedCount: graded.length,
        averagePercentage,
      },
      assignments: {
        upcoming: upcomingAssignments.map((assignment) => ({
          id: assignment.id,
          title: assignment.title,
          subject: assignment.subject.name,
          dueAt: assignment.dueAt,
        })),
      },
      exams: {
        upcoming: upcomingExams.map((exam) => ({
          id: exam.id,
          title: exam.title,
          subject: exam.subject.name,
          startsAt: exam.startsAt,
        })),
      },
      announcements: announcements.map((announcement) => ({
        id: announcement.id,
        title: announcement.title,
        publishedAt: announcement.publishedAt,
      })),
      events: events.map((event) => ({
        id: event.id,
        title: event.title,
        startDate: event.startDate,
        endDate: event.endDate,
      })),
      inbox: {
        unreadMessages,
        unreadNotifications,
      },
      finance: {
        currency: 'ETB',
        outstandingMinor: outstanding._sum.balanceMinor ?? 0,
      },
    };
  }
}
