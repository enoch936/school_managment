import { Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, Prisma, StudentCalendarSource, TimetableScheduleKind } from '@prisma/client';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { PrismaService } from '../../database/prisma.service';
import { StudentContext, StudentContextService } from '../student-portal/student-context.service';
import {
  STUDENT_SCHEDULE_VIEWS,
  StudentScheduleExportDto,
  StudentScheduleQueryDto,
  StudentScheduleView,
} from './dto/student-schedule.dto';

export const SCHEDULE_NOTIFICATION_TYPES = [
  'TIMETABLE_ROOM_CHANGE',
  'TIMETABLE_CANCELLATION',
  'TIMETABLE_SUBSTITUTE_TEACHER',
  'TIMETABLE_TIME_CHANGE',
  'TIMETABLE_PUBLISHED',
  'SCHEDULE_CHANGE',
] as const;

interface SchoolNow {
  dateKey: string;
  minutes: number;
}

interface ScheduleRange {
  startKey: string;
  endKey: string;
  from: Date;
  toExclusive: Date;
  dates: string[];
}

export interface StudentScheduleEntryView {
  id: string;
  date: string;
  dayOfWeek: number;
  periodNumber: number | null;
  startTime: string;
  endTime: string;
  subject: string;
  subjectCode: string | null;
  teacher: string | null;
  originalTeacher: string | null;
  room: string | null;
  originalRoom: string | null;
  teacherId: string | null;
  roomId: string | null;
  scheduleKind: TimetableScheduleKind;
  rotationWeek: number | null;
  variant: string | null;
  isCancelled: boolean;
  cancellationReason: string | null;
  hasRoomChange: boolean;
  hasSubstituteTeacher: boolean;
  changes: Array<{
    id: string;
    type: string;
    reason: string | null;
    publishedAt: string;
  }>;
}

export interface StudentScheduleExamView {
  id: string;
  title: string;
  subject: string;
  date: string;
  startsAt: string;
  endsAt: string | null;
  status: string;
}

export interface StudentScheduleAssignmentView {
  id: string;
  title: string;
  subject: string;
  dueAt: string;
  submissionStatus: string | null;
  daysUntilDue: number;
}

export interface StudentScheduleActivityView {
  source: StudentCalendarSource;
  sourceId: string;
  title: string;
  subtitle: string | null;
  startsAt: string | null;
  endsAt: string | null;
  saved: boolean;
}

export interface StudentCalendarItemView {
  id: string;
  source: StudentCalendarSource;
  sourceId: string;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
}

export interface StudentScheduleConflictView {
  type: 'CLASS_OVERLAP' | 'TEACHER_OVERLAP' | 'ROOM_OVERLAP' | 'EXAM_OVERLAP';
  date: string;
  message: string;
  entryIds: string[];
}

export interface StudentFreePeriodView {
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
}

export interface StudentScheduleAnalytics {
  conflicts: StudentScheduleConflictView[];
  freePeriods: StudentFreePeriodView[];
  today: {
    date: string;
    completed: StudentScheduleEntryView[];
    ongoing: StudentScheduleEntryView[];
    remaining: StudentScheduleEntryView[];
  };
  countdown: {
    now: string;
    nextClass: (StudentScheduleEntryView & { minutesUntil: number; isOngoing: boolean }) | null;
  };
}

type TimetableEntryRecord = Prisma.TimetableEntryGetPayload<{
  include: {
    class: true;
    section: true;
    subject: true;
    teacher: true;
    room: true;
    roomChangeRoom: true;
    substituteTeacher: true;
    changes: true;
  };
}>;

type TimetableChangeRecord = TimetableEntryRecord['changes'][number];

@Injectable()
export class StudentScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentContext: StudentContextService,
  ) {}

  async getSchedule(principal: AuthPrincipal, query: StudentScheduleQueryDto) {
    const context = await this.studentContext.resolve(principal);
    const view = query.view ?? 'day';
    const now = this.nowInSchool(context.schoolTimezone);
    const range = this.buildRange(view, query.date, now.dateKey);
    const rotationWeek = query.rotationWeek ?? this.computeRotationWeek(context, range.startKey);
    const variant = query.variant ?? 'A';
    const upcomingRange = this.buildRange('exam-week', now.dateKey, now.dateKey);

    const [entries, upcomingEntries, exams, assignments, events, calendarItems, notifications] =
      await Promise.all([
        this.loadTimetableEntries(context, range),
        this.loadTimetableEntries(context, upcomingRange),
        this.loadExams(context, range),
        this.loadAssignments(context, range),
        this.loadEvents(context, range),
        this.prisma.studentCalendarItem.findMany({
          where: {
            studentId: context.studentId,
            schoolId: context.schoolId,
            userId: principal.userId,
            OR: [{ startsAt: { gte: range.from, lt: range.toExclusive } }, { startsAt: null }],
          },
          orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.notification.findMany({
          where: {
            userId: principal.userId,
            type: { in: [...SCHEDULE_NOTIFICATION_TYPES] },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
      ]);

    const entryViews = this.buildEntryViews(entries, range, rotationWeek, variant);
    const upcomingViews = this.buildEntryViews(
      upcomingEntries,
      upcomingRange,
      rotationWeek,
      variant,
    );
    const examViews = this.buildExamViews(exams);
    const assignmentViews = this.buildAssignmentViews(assignments, now.dateKey);
    const savedKeys = new Set(calendarItems.map((item) => `${item.source}:${item.sourceId}`));
    const activityViews = this.buildActivityViews(
      events,
      exams,
      assignments,
      entries,
      range,
      rotationWeek,
      variant,
      savedKeys,
    );
    const calendarViews = this.buildCalendarViews(calendarItems);

    return {
      context: this.scheduleContext(context, now.dateKey),
      view,
      range: { from: range.startKey, to: range.endKey },
      rotation: {
        week: rotationWeek,
        cycleLength: 2,
        variant,
        variants: this.entryVariants(entries),
      },
      schoolDay: {
        start: context.schoolDefaultDayStartTime,
        end: context.schoolDefaultDayEndTime,
      },
      entries: entryViews,
      exams: examViews,
      assignments: assignmentViews,
      activities: activityViews,
      calendarItems: calendarViews,
      notifications: notifications.map((notification) => ({
        id: notification.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        readAt: this.isoOrNull(notification.readAt),
        createdAt: notification.createdAt.toISOString(),
        data: (notification.data ?? {}) as Record<string, unknown>,
      })),
      analytics: this.buildAnalytics(entryViews, upcomingViews, examViews, range, context, now),
    };
  }

  async exportSchedule(principal: AuthPrincipal, query: StudentScheduleExportDto) {
    const schedule = await this.getSchedule(principal, query);
    const format = query.format ?? 'csv';
    const content =
      format === 'ics'
        ? this.toIcs(schedule as StudentScheduleExportPayload)
        : this.toCsv(schedule as StudentScheduleExportPayload);
    return {
      filename: `student-timetable-${schedule.range.from}-to-${schedule.range.to}.${format}`,
      contentType: format === 'ics' ? 'text/calendar; charset=utf-8' : 'text/csv; charset=utf-8',
      content,
    };
  }

  async listActivities(principal: AuthPrincipal, query: StudentScheduleQueryDto) {
    const context = await this.studentContext.resolve(principal);
    const now = this.nowInSchool(context.schoolTimezone);
    const range = this.buildRange(query.view ?? 'month', query.date, now.dateKey);
    const rotationWeek = query.rotationWeek ?? this.computeRotationWeek(context, range.startKey);
    const variant = query.variant ?? 'A';
    const [events, exams, assignments, entries, saved] = await Promise.all([
      this.loadEvents(context, range),
      this.loadExams(context, range),
      this.loadAssignments(context, range),
      this.loadTimetableEntries(context, range),
      this.prisma.studentCalendarItem.findMany({
        where: { studentId: context.studentId, schoolId: context.schoolId },
        select: { source: true, sourceId: true },
      }),
    ]);
    const savedKeys = new Set(saved.map((item) => `${item.source}:${item.sourceId}`));
    return this.buildActivityViews(
      events,
      exams,
      assignments,
      entries,
      range,
      rotationWeek,
      variant,
      savedKeys,
    );
  }

  async addCalendarItem(principal: AuthPrincipal, sourceId: string, source: StudentCalendarSource) {
    const context = await this.studentContext.resolve(principal);
    const details = await this.resolveCalendarSource(context, source, sourceId);

    return this.prisma.studentCalendarItem.upsert({
      where: {
        studentId_source_sourceId: {
          studentId: context.studentId,
          source,
          sourceId,
        },
      },
      update: {
        title: details.title,
        startsAt: details.startsAt,
        endsAt: details.endsAt,
        metadata: details.metadata as Prisma.InputJsonValue,
      },
      create: {
        schoolId: context.schoolId,
        studentId: context.studentId,
        userId: principal.userId,
        source,
        sourceId,
        title: details.title,
        startsAt: details.startsAt,
        endsAt: details.endsAt,
        metadata: details.metadata as Prisma.InputJsonValue,
      },
    });
  }

  async removeCalendarItem(principal: AuthPrincipal, id: string) {
    const context = await this.studentContext.resolve(principal);
    const item = await this.prisma.studentCalendarItem.findFirst({
      where: {
        id,
        studentId: context.studentId,
        schoolId: context.schoolId,
        userId: principal.userId,
      },
      select: { id: true },
    });
    if (!item) throw new NotFoundException('Calendar item not found');
    await this.prisma.studentCalendarItem.delete({ where: { id } });
    return { id, removed: true };
  }

  async markNotificationRead(principal: AuthPrincipal, id: string) {
    const result = await this.prisma.notification.updateMany({
      where: {
        id,
        userId: principal.userId,
        type: { in: [...SCHEDULE_NOTIFICATION_TYPES] },
      },
      data: { readAt: new Date() },
    });
    if (result.count === 0) throw new NotFoundException('Schedule notification not found');
    return { id, read: true };
  }

  private scheduleContext(context: StudentContext, today: string) {
    return {
      studentId: context.studentId,
      schoolId: context.schoolId,
      schoolName: context.schoolName,
      schoolTimezone: context.schoolTimezone,
      studentName: context.studentName,
      className: context.className,
      sectionName: context.sectionName,
      academicYearId: context.academicYearId,
      academicYearName: context.academicYearName,
      termId: context.termId,
      termName: context.termName,
      today,
      classId: context.classId,
      sectionId: context.sectionId,
    };
  }

  private async loadTimetableEntries(context: StudentContext, _range: ScheduleRange) {
    if (!context.classId || !context.academicYearId) return [];
    return this.prisma.timetableEntry.findMany({
      where: {
        schoolId: context.schoolId,
        academicYearId: context.academicYearId,
        classId: context.classId,
        ...(context.sectionId
          ? { OR: [{ sectionId: context.sectionId }, { sectionId: null }] }
          : {}),
      },
      include: {
        class: true,
        section: true,
        subject: true,
        teacher: true,
        room: true,
        roomChangeRoom: true,
        substituteTeacher: true,
        changes: { orderBy: { publishedAt: 'desc' } },
      },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  private async loadExams(context: StudentContext, range: ScheduleRange) {
    if (!context.classId || !context.academicYearId) return [];
    return this.prisma.exam.findMany({
      where: {
        schoolId: context.schoolId,
        classId: context.classId,
        academicYearId: context.academicYearId,
        status: { in: [ExamStatus.SCHEDULED, ExamStatus.PUBLISHED, ExamStatus.ONGOING] },
        startsAt: { gte: range.from, lt: range.toExclusive },
      },
      include: { subject: { select: { name: true } } },
      orderBy: { startsAt: 'asc' },
    });
  }

  private async loadAssignments(context: StudentContext, range: ScheduleRange) {
    if (!context.classId) return [];
    return this.prisma.assignment.findMany({
      where: {
        schoolId: context.schoolId,
        classId: context.classId,
        deletedAt: null,
        publishedAt: { not: null, lte: new Date() },
        dueAt: { gte: range.from, lt: range.toExclusive },
      },
      include: {
        subject: { select: { name: true } },
        submissions: {
          where: { studentId: context.studentId },
          select: { status: true },
          take: 1,
        },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  private async loadEvents(context: StudentContext, range: ScheduleRange) {
    return this.prisma.academicCalendarEvent.findMany({
      where: {
        schoolId: context.schoolId,
        startDate: { lte: range.toExclusive },
        endDate: { gte: range.from },
      },
      orderBy: { startDate: 'asc' },
    });
  }

  private buildEntryViews(
    entries: TimetableEntryRecord[],
    range: ScheduleRange,
    rotationWeek: number,
    variant: string,
  ): StudentScheduleEntryView[] {
    const result: StudentScheduleEntryView[] = [];
    for (const entry of entries) {
      const dates = this.occurrenceDates(range, entry.dayOfWeek);
      if (entry.variant && entry.variant !== variant) continue;
      if (entry.scheduleKind === TimetableScheduleKind.ALTERNATIVE && entry.variant !== variant) {
        continue;
      }
      if (
        entry.scheduleKind === TimetableScheduleKind.ROTATING &&
        entry.rotationWeek !== null &&
        entry.rotationWeek !== rotationWeek
      ) {
        continue;
      }
      for (const date of dates) {
        if (!this.isEntryEffective(entry, date)) continue;
        result.push({
          id: `${entry.id}:${date}`,
          date,
          dayOfWeek: entry.dayOfWeek,
          periodNumber: entry.periodNumber,
          startTime: entry.startTime,
          endTime: entry.endTime,
          subject: entry.subject.name,
          subjectCode: entry.subject.code ?? null,
          teacher: entry.substituteTeacher
            ? this.personName(entry.substituteTeacher.firstName, entry.substituteTeacher.lastName)
            : entry.teacher
              ? this.personName(entry.teacher.firstName, entry.teacher.lastName)
              : null,
          originalTeacher: entry.teacher
            ? this.personName(entry.teacher.firstName, entry.teacher.lastName)
            : null,
          room: entry.roomChangeRoom?.name ?? entry.room?.name ?? null,
          originalRoom: entry.room?.name ?? null,
          teacherId: entry.substituteTeacher?.id ?? entry.teacherId ?? null,
          roomId: entry.roomChangeRoom?.id ?? entry.roomId ?? null,
          scheduleKind: entry.scheduleKind,
          rotationWeek: entry.rotationWeek,
          variant: entry.variant,
          isCancelled: entry.isCancelled,
          cancellationReason: entry.cancellationReason,
          hasRoomChange: Boolean(entry.roomChangeRoomId && entry.roomChangeRoom),
          hasSubstituteTeacher: Boolean(entry.substituteTeacherId && entry.substituteTeacher),
          changes: entry.changes.map((change: TimetableChangeRecord) => ({
            id: change.id,
            type: change.type,
            reason: change.reason,
            publishedAt: change.publishedAt.toISOString(),
          })),
        });
      }
    }
    return result.sort(
      (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
    );
  }

  private buildExamViews(
    exams: Awaited<ReturnType<StudentScheduleService['loadExams']>>,
  ): StudentScheduleExamView[] {
    return exams.map((exam) => ({
      id: exam.id,
      title: exam.title,
      subject: exam.subject.name,
      date: this.toDateKey(exam.startsAt) ?? '',
      startsAt: this.isoOrNull(exam.startsAt) ?? '',
      endsAt: this.isoOrNull(exam.endsAt),
      status: exam.status,
    }));
  }

  private buildAssignmentViews(
    assignments: Awaited<ReturnType<StudentScheduleService['loadAssignments']>>,
    today: string,
  ): StudentScheduleAssignmentView[] {
    return assignments.map((assignment) => ({
      id: assignment.id,
      title: assignment.title,
      subject: assignment.subject.name,
      dueAt: assignment.dueAt.toISOString(),
      submissionStatus: assignment.submissions[0]?.status ?? null,
      daysUntilDue: this.daysBetween(today, this.toDateKey(assignment.dueAt) ?? today),
    }));
  }

  private buildActivityViews(
    events: Awaited<ReturnType<StudentScheduleService['loadEvents']>>,
    exams: Awaited<ReturnType<StudentScheduleService['loadExams']>>,
    assignments: Awaited<ReturnType<StudentScheduleService['loadAssignments']>>,
    entries: TimetableEntryRecord[],
    range: ScheduleRange,
    rotationWeek: number,
    variant: string,
    savedKeys: Set<string>,
  ): StudentScheduleActivityView[] {
    const activities: StudentScheduleActivityView[] = events.map((event) => ({
      source: StudentCalendarSource.SCHOOL_EVENT,
      sourceId: event.id,
      title: event.title,
      subtitle: event.description ?? event.type,
      startsAt: this.dateToIso(event.startDate),
      endsAt: this.dateToIso(event.endDate),
      saved: savedKeys.has(`${StudentCalendarSource.SCHOOL_EVENT}:${event.id}`),
    }));

    for (const exam of exams) {
      activities.push({
        source: StudentCalendarSource.EXAM,
        sourceId: exam.id,
        title: exam.title,
        subtitle: `${exam.subject.name} exam`,
        startsAt: this.isoOrNull(exam.startsAt),
        endsAt: this.isoOrNull(exam.endsAt),
        saved: savedKeys.has(`${StudentCalendarSource.EXAM}:${exam.id}`),
      });
    }

    for (const assignment of assignments) {
      activities.push({
        source: StudentCalendarSource.ASSIGNMENT,
        sourceId: assignment.id,
        title: assignment.title,
        subtitle: `${assignment.subject.name} assignment`,
        startsAt: assignment.dueAt.toISOString(),
        endsAt: assignment.dueAt.toISOString(),
        saved: savedKeys.has(`${StudentCalendarSource.ASSIGNMENT}:${assignment.id}`),
      });
    }

    const seenEntries = new Set<string>();
    for (const entry of entries) {
      if (entry.variant && entry.variant !== variant) continue;
      if (entry.scheduleKind === TimetableScheduleKind.ALTERNATIVE && entry.variant !== variant) {
        continue;
      }
      if (
        entry.scheduleKind === TimetableScheduleKind.ROTATING &&
        entry.rotationWeek !== null &&
        entry.rotationWeek !== rotationWeek
      ) {
        continue;
      }
      const date = this.occurrenceDates(range, entry.dayOfWeek).find((item) =>
        this.isEntryEffective(entry, item),
      );
      if (!date || seenEntries.has(entry.id)) continue;
      seenEntries.add(entry.id);
      activities.push({
        source: StudentCalendarSource.TIMETABLE,
        sourceId: entry.id,
        title: `${entry.subject.name} (${entry.startTime}-${entry.endTime})`,
        subtitle:
          this.personName(entry.teacher?.firstName ?? '', entry.teacher?.lastName ?? '') || null,
        startsAt: this.dateTimeToIso(date, entry.startTime),
        endsAt: this.dateTimeToIso(date, entry.endTime),
        saved: savedKeys.has(`${StudentCalendarSource.TIMETABLE}:${entry.id}`),
      });
    }

    return activities.sort(
      (a, b) =>
        (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.title.localeCompare(b.title),
    );
  }

  private buildCalendarViews(
    items: Array<{
      id: string;
      source: StudentCalendarSource;
      sourceId: string;
      title: string;
      startsAt: Date | null;
      endsAt: Date | null;
    }>,
  ): StudentCalendarItemView[] {
    return items.map((item) => ({
      id: item.id,
      source: item.source,
      sourceId: item.sourceId,
      title: item.title,
      startsAt: this.isoOrNull(item.startsAt),
      endsAt: this.isoOrNull(item.endsAt),
    }));
  }

  private async resolveCalendarSource(
    context: StudentContext,
    source: StudentCalendarSource,
    sourceId: string,
  ): Promise<{ title: string; startsAt: Date | null; endsAt: Date | null; metadata: object }> {
    if (source === StudentCalendarSource.SCHOOL_EVENT) {
      const event = await this.prisma.academicCalendarEvent.findFirst({
        where: { id: sourceId, schoolId: context.schoolId },
        select: { title: true, startDate: true, endDate: true, type: true },
      });
      if (!event) throw new NotFoundException('School activity not found');
      return {
        title: event.title,
        startsAt: event.startDate,
        endsAt: event.endDate,
        metadata: { type: event.type },
      };
    }

    if (source === StudentCalendarSource.EXAM) {
      const exam = await this.prisma.exam.findFirst({
        where: {
          id: sourceId,
          schoolId: context.schoolId,
          classId: context.classId ?? '',
          status: { in: [ExamStatus.SCHEDULED, ExamStatus.PUBLISHED, ExamStatus.ONGOING] },
        },
        select: { title: true, startsAt: true, endsAt: true },
      });
      if (!exam) throw new NotFoundException('Exam not found for your class');
      return {
        title: exam.title,
        startsAt: exam.startsAt,
        endsAt: exam.endsAt,
        metadata: {},
      };
    }

    if (source === StudentCalendarSource.ASSIGNMENT) {
      const assignment = await this.prisma.assignment.findFirst({
        where: {
          id: sourceId,
          schoolId: context.schoolId,
          classId: context.classId ?? '',
          deletedAt: null,
          publishedAt: { not: null, lte: new Date() },
        },
        select: { title: true, dueAt: true },
      });
      if (!assignment) throw new NotFoundException('Assignment not found for your class');
      return {
        title: `${assignment.title} (due)`,
        startsAt: assignment.dueAt,
        endsAt: assignment.dueAt,
        metadata: {},
      };
    }

    const entry = await this.prisma.timetableEntry.findFirst({
      where: {
        id: sourceId,
        schoolId: context.schoolId,
        classId: context.classId ?? '',
        ...(context.sectionId
          ? { OR: [{ sectionId: context.sectionId }, { sectionId: null }] }
          : {}),
      },
      include: { subject: { select: { name: true } } },
    });
    if (!entry) throw new NotFoundException('Timetable entry not found for your class');
    const date = this.nextOccurrence(entry.dayOfWeek);
    return {
      title: `${entry.subject.name} (${entry.startTime}-${entry.endTime})`,
      startsAt: new Date(this.dateTimeToIso(date, entry.startTime)),
      endsAt: new Date(this.dateTimeToIso(date, entry.endTime)),
      metadata: { dayOfWeek: entry.dayOfWeek },
    };
  }

  private buildAnalytics(
    entries: StudentScheduleEntryView[],
    upcomingEntries: StudentScheduleEntryView[],
    exams: StudentScheduleExamView[],
    range: ScheduleRange,
    context: StudentContext,
    now: SchoolNow,
  ): StudentScheduleAnalytics {
    const activeEntries = entries.filter((entry) => !entry.isCancelled);
    const todayEntries = activeEntries.filter((entry) => entry.date === now.dateKey);
    const completed = todayEntries.filter(
      (entry) => this.timeToMinutes(entry.endTime) <= now.minutes,
    );
    const ongoing = todayEntries.filter(
      (entry) =>
        this.timeToMinutes(entry.startTime) <= now.minutes &&
        this.timeToMinutes(entry.endTime) > now.minutes,
    );
    const remaining = todayEntries.filter(
      (entry) => this.timeToMinutes(entry.startTime) > now.minutes,
    );

    const nextEntry = upcomingEntries.find((entry) => {
      if (entry.isCancelled) return false;
      if (entry.date > now.dateKey) return true;
      if (entry.date < now.dateKey) return false;
      return this.timeToMinutes(entry.endTime) > now.minutes;
    });

    const conflicts: StudentScheduleConflictView[] = [];
    const byDate = new Map<string, StudentScheduleEntryView[]>();
    for (const entry of activeEntries) {
      const list = byDate.get(entry.date) ?? [];
      list.push(entry);
      byDate.set(entry.date, list);
    }
    for (const [date, list] of byDate.entries()) {
      for (let i = 0; i < list.length; i += 1) {
        for (let j = i + 1; j < list.length; j += 1) {
          const left = list[i];
          const right = list[j];
          if (!this.overlaps(left.startTime, left.endTime, right.startTime, right.endTime)) {
            continue;
          }
          const type =
            left.teacherId && left.teacherId === right.teacherId
              ? 'TEACHER_OVERLAP'
              : left.roomId && left.roomId === right.roomId
                ? 'ROOM_OVERLAP'
                : 'CLASS_OVERLAP';
          conflicts.push({
            type,
            date,
            message: `${left.subject} overlaps with ${right.subject} from ${right.startTime} to ${right.endTime}`,
            entryIds: [left.id, right.id],
          });
        }
      }
    }
    for (const exam of exams) {
      if (!exam.startsAt) continue;
      const examStart = exam.startsAt.slice(11, 16);
      const examEnd = exam.endsAt ? exam.endsAt.slice(11, 16) : examStart;
      const sameDay = activeEntries.filter((entry) => entry.date === exam.date);
      for (const entry of sameDay) {
        if (
          this.overlaps(entry.startTime, entry.endTime, examStart, examEnd) &&
          examEnd !== examStart
        ) {
          conflicts.push({
            type: 'EXAM_OVERLAP',
            date: exam.date,
            message: `${exam.title} overlaps with ${entry.subject}`,
            entryIds: [entry.id],
          });
        }
      }
    }

    const freePeriods: StudentFreePeriodView[] = [];
    const dayStart = this.timeToMinutes(context.schoolDefaultDayStartTime);
    const dayEnd = this.timeToMinutes(context.schoolDefaultDayEndTime);
    for (const date of range.dates) {
      const dayEntries = activeEntries
        .filter((entry) => entry.date === date)
        .sort((a, b) => a.startTime.localeCompare(b.startTime));
      if (dayEntries.length === 0) continue;
      let cursor = dayStart;
      for (const entry of dayEntries) {
        const start = this.timeToMinutes(entry.startTime);
        const end = this.timeToMinutes(entry.endTime);
        this.pushFreePeriod(freePeriods, date, cursor, start);
        cursor = Math.max(cursor, end);
      }
      this.pushFreePeriod(freePeriods, date, cursor, dayEnd);
    }

    return {
      conflicts,
      freePeriods: freePeriods.sort(
        (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
      ),
      today: { date: now.dateKey, completed, ongoing, remaining },
      countdown: {
        now: `${now.dateKey}T${this.minutesToTime(now.minutes)}:00`,
        nextClass: nextEntry
          ? {
              ...nextEntry,
              minutesUntil: Math.max(0, this.timeToMinutes(nextEntry.startTime) - now.minutes),
              isOngoing:
                nextEntry.date === now.dateKey &&
                this.timeToMinutes(nextEntry.startTime) <= now.minutes,
            }
          : null,
      },
    };
  }

  private pushFreePeriod(
    target: StudentFreePeriodView[],
    date: string,
    fromMinutes: number,
    toMinutes: number,
  ) {
    if (toMinutes - fromMinutes < 15) return;
    target.push({
      date,
      startTime: this.minutesToTime(fromMinutes),
      endTime: this.minutesToTime(toMinutes),
      minutes: toMinutes - fromMinutes,
    });
  }

  private overlaps(
    leftStart: string,
    leftEnd: string,
    rightStart: string,
    rightEnd: string,
  ): boolean {
    return (
      this.timeToMinutes(leftStart) < this.timeToMinutes(rightEnd) &&
      this.timeToMinutes(leftEnd) > this.timeToMinutes(rightStart)
    );
  }

  private isEntryEffective(entry: TimetableEntryRecord, date: string): boolean {
    const from = this.toDateKey(entry.effectiveFrom);
    const to = this.toDateKey(entry.effectiveTo);
    if (from && date < from) return false;
    if (to && date > to) return false;
    return true;
  }

  private occurrenceDates(range: ScheduleRange, dayOfWeek: number): string[] {
    return range.dates.filter((date) => new Date(`${date}T00:00:00Z`).getUTCDay() === dayOfWeek);
  }

  private entryVariants(entries: TimetableEntryRecord[]): string[] {
    return Array.from(
      new Set(
        entries.map((entry) => entry.variant).filter((value): value is string => Boolean(value)),
      ),
    ).sort();
  }

  private computeRotationWeek(context: StudentContext, dateKey: string): number {
    if (!context.academicYearStart) return 1;
    const days = this.daysBetween(this.toDateKey(context.academicYearStart) ?? dateKey, dateKey);
    return (((days % 2) + 2) % 2) + 1;
  }

  private nextOccurrence(dayOfWeek: number): string {
    const now = new Date();
    for (let offset = 0; offset < 14; offset += 1) {
      const date = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset),
      );
      if (date.getUTCDay() === dayOfWeek) return this.toDateKey(date) ?? '';
    }
    return this.toDateKey(now) ?? '';
  }

  private buildRange(view: StudentScheduleView, dateInput?: string, today?: string): ScheduleRange {
    const anchorKey = (dateInput ?? today ?? this.toDateKey(new Date()) ?? '').slice(0, 10);
    const anchor = new Date(`${anchorKey}T00:00:00Z`);
    let start = anchor;
    let end = anchor;

    if (view === 'week') {
      start = this.addDays(anchor, -anchor.getUTCDay());
      end = this.addDays(start, 6);
    } else if (view === 'month') {
      start = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1));
      end = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0));
    } else if (view === 'exam-week') {
      end = this.addDays(anchor, 13);
    }

    const startKey = this.toDateKey(start) ?? anchorKey;
    const endKey = this.toDateKey(end) ?? anchorKey;
    const dates: string[] = [];
    for (let cursor = start; cursor <= end; cursor = this.addDays(cursor, 1)) {
      dates.push(this.toDateKey(cursor) ?? '');
      if (dates.length > 60) break;
    }

    return {
      startKey,
      endKey,
      from: new Date(`${startKey}T00:00:00Z`),
      toExclusive: new Date(`${this.toDateKey(this.addDays(end, 1))}T00:00:00Z`),
      dates,
    };
  }

  private addDays(value: Date, days: number): Date {
    const result = new Date(value.getTime());
    result.setUTCDate(result.getUTCDate() + days);
    return result;
  }

  private daysBetween(fromKey: string, toKey: string): number {
    const from = new Date(`${fromKey}T00:00:00Z`).getTime();
    const to = new Date(`${toKey}T00:00:00Z`).getTime();
    return Math.round((to - from) / 86_400_000);
  }

  private nowInSchool(timezone: string): SchoolNow {
    const now = new Date();
    let parts: Intl.DateTimeFormatPart[];
    try {
      parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now);
    } catch {
      parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(now);
    }
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((item) => item.type === type)?.value ?? '00';
    const year = part('year');
    const month = part('month');
    const day = part('day');
    const hour = Number(part('hour'));
    const minute = Number(part('minute'));
    return {
      dateKey: `${year}-${month}-${day}`,
      minutes: hour * 60 + minute,
    };
  }

  private timeToMinutes(value: string): number {
    const [hours, minutes] = value.split(':').map(Number);
    return (hours ?? 0) * 60 + (minutes ?? 0);
  }

  private minutesToTime(minutes: number): string {
    const normalized = Math.max(0, Math.min(24 * 60, minutes));
    const hours = Math.floor(normalized / 60);
    const rest = normalized % 60;
    return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
  }

  private personName(firstName: string, lastName: string): string {
    return `${firstName} ${lastName}`.trim();
  }

  private toDateKey(value: Date | string | null | undefined): string | null {
    if (!value) return null;
    const date = typeof value === 'string' ? new Date(value) : value;
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
  }

  private isoOrNull(value: Date | null | undefined): string | null {
    return value ? value.toISOString() : null;
  }

  private dateToIso(value: Date): string {
    return `${this.toDateKey(value)}T00:00:00.000Z`;
  }

  private dateTimeToIso(dateKey: string, time: string): string {
    return `${dateKey}T${time}:00.000Z`;
  }

  private escapeCsv(value: unknown): string {
    const text = value === null || value === undefined ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  }

  private toCsv(schedule: StudentScheduleExportPayload): string {
    const rows: string[] = [
      ['Type', 'Date', 'Start', 'End', 'Subject', 'Title', 'Teacher', 'Room', 'Status', 'Details']
        .map((cell) => this.escapeCsv(cell))
        .join(','),
    ];
    for (const entry of schedule.entries) {
      rows.push(
        [
          'CLASS',
          entry.date,
          entry.startTime,
          entry.endTime,
          entry.subject,
          '',
          entry.teacher ?? '',
          entry.room ?? '',
          entry.isCancelled
            ? 'CANCELLED'
            : entry.hasRoomChange || entry.hasSubstituteTeacher
              ? 'CHANGED'
              : 'SCHEDULED',
          entry.cancellationReason ?? entry.changes.map((change) => change.type).join('; '),
        ]
          .map((cell) => this.escapeCsv(cell))
          .join(','),
      );
    }
    for (const exam of schedule.exams) {
      rows.push(
        [
          'EXAM',
          exam.date,
          exam.startsAt.slice(11, 16),
          exam.endsAt?.slice(11, 16) ?? '',
          exam.subject,
          exam.title,
          '',
          '',
          exam.status,
          '',
        ]
          .map((cell) => this.escapeCsv(cell))
          .join(','),
      );
    }
    for (const assignment of schedule.assignments) {
      rows.push(
        [
          'ASSIGNMENT',
          assignment.dueAt.slice(0, 10),
          '',
          assignment.dueAt.slice(11, 16),
          assignment.subject,
          assignment.title,
          '',
          '',
          assignment.submissionStatus ?? 'PENDING',
          `${assignment.daysUntilDue} days`,
        ]
          .map((cell) => this.escapeCsv(cell))
          .join(','),
      );
    }
    for (const activity of schedule.activities) {
      rows.push(
        [
          'EVENT',
          activity.startsAt?.slice(0, 10) ?? '',
          activity.startsAt?.slice(11, 16) ?? '',
          activity.endsAt?.slice(11, 16) ?? '',
          '',
          activity.title,
          '',
          '',
          activity.source,
          activity.subtitle ?? '',
        ]
          .map((cell) => this.escapeCsv(cell))
          .join(','),
      );
    }
    return rows.join('\r\n');
  }

  private escapeIcs(value: string): string {
    return value
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\n/g, '\\n');
  }

  private toIcs(schedule: StudentScheduleExportPayload): string {
    const stamp = new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, '');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//School Management//Student Timetable//EN',
    ];
    const addEvent = (uid: string, title: string, start: string, end: string, details: string) => {
      const startIcs = start.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      const endIcs = end.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${this.escapeIcs(uid)}@school-management`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${startIcs}`,
        `DTEND:${endIcs}`,
        `SUMMARY:${this.escapeIcs(title)}`,
        `DESCRIPTION:${this.escapeIcs(details)}`,
        'END:VEVENT',
      );
    };
    for (const entry of schedule.entries) {
      addEvent(
        `class-${entry.id}`,
        entry.subject,
        this.dateTimeToIso(entry.date, entry.startTime),
        this.dateTimeToIso(entry.date, entry.endTime),
        [entry.teacher, entry.room, entry.isCancelled ? 'CANCELLED' : '']
          .filter(Boolean)
          .join(' | '),
      );
    }
    for (const exam of schedule.exams) {
      if (!exam.startsAt) continue;
      addEvent(
        `exam-${exam.id}`,
        exam.title,
        exam.startsAt,
        exam.endsAt ?? exam.startsAt,
        exam.subject,
      );
    }
    for (const assignment of schedule.assignments) {
      addEvent(
        `assignment-${assignment.id}`,
        `${assignment.title} (due)`,
        assignment.dueAt,
        assignment.dueAt,
        assignment.subject,
      );
    }
    for (const activity of schedule.activities) {
      if (!activity.startsAt) continue;
      addEvent(
        `${activity.source.toLowerCase()}-${activity.sourceId}`,
        activity.title,
        activity.startsAt,
        activity.endsAt ?? activity.startsAt,
        activity.subtitle ?? activity.source,
      );
    }
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }
}

interface StudentScheduleExportPayload {
  entries: StudentScheduleEntryView[];
  exams: StudentScheduleExamView[];
  assignments: StudentScheduleAssignmentView[];
  activities: StudentScheduleActivityView[];
}

export const STUDENT_SCHEDULE_VIEW_VALUES = STUDENT_SCHEDULE_VIEWS;

export const isStudentScheduleView = (value: string): value is StudentScheduleView =>
  (STUDENT_SCHEDULE_VIEWS as readonly string[]).includes(value);
