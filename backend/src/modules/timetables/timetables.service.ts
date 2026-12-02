import { Injectable, HttpStatus } from '@nestjs/common';
import { Prisma, TimetableChangeType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainException, NotFoundException } from '../../common/exceptions/domain.exception';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateTimetableChangeDto } from './dto/timetable-change.dto';
import { CreateTimetableEntryDto, TimetableQueryDto } from './dto/timetable.dto';

type ChangeableTimetableEntry = Prisma.TimetableEntryGetPayload<{
  include: { class: true; subject: true; teacher: true; room: true };
}>;

@Injectable()
export class TimetablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertSchoolInOrganization(schoolId: string, organizationId: string) {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!school) {
      throw new DomainException(
        'INVALID_SCHOOL',
        'The selected school does not belong to your organization',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async getOrganizationSchoolIds(organizationId: string): Promise<string[]> {
    const schools = await this.prisma.school.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true },
    });
    return schools.map((s) => s.id);
  }

  async createEntry(organizationId: string, dto: CreateTimetableEntryDto) {
    await this.assertSchoolInOrganization(dto.schoolId, organizationId);

    if (dto.startTime >= dto.endTime) {
      throw new DomainException(
        'INVALID_TIME_RANGE',
        'Start time must be before end time',
        HttpStatus.BAD_REQUEST,
      );
    }

    // Fetch existing entries on this day to detect collisions
    const existingEntries = await this.prisma.timetableEntry.findMany({
      where: {
        schoolId: dto.schoolId,
        academicYearId: dto.academicYearId,
        dayOfWeek: dto.dayOfWeek,
      },
      include: {
        class: { select: { name: true } },
        teacher: { select: { firstName: true, lastName: true } },
        room: { select: { name: true } },
      },
    });

    for (const entry of existingEntries) {
      const isOverlapping = entry.startTime < dto.endTime && entry.endTime > dto.startTime;
      if (!isOverlapping) continue;

      // 1. Check Class / Section collision
      const sameClass = entry.classId === dto.classId;
      const sameSection = !dto.sectionId || !entry.sectionId || entry.sectionId === dto.sectionId;
      if (sameClass && sameSection) {
        throw new DomainException(
          'TIMETABLE_CLASS_CONFLICT',
          `Class ${entry.class.name} already has a scheduled session between ${entry.startTime} and ${entry.endTime}`,
          HttpStatus.CONFLICT,
        );
      }

      // 2. Check Teacher collision
      if (dto.teacherId && entry.teacherId === dto.teacherId) {
        const teacherName = entry.teacher
          ? `${entry.teacher.firstName} ${entry.teacher.lastName}`
          : 'Teacher';
        throw new DomainException(
          'TIMETABLE_TEACHER_CONFLICT',
          `${teacherName} is already scheduled for another class between ${entry.startTime} and ${entry.endTime}`,
          HttpStatus.CONFLICT,
        );
      }

      // 3. Check Room collision
      if (dto.roomId && entry.roomId === dto.roomId) {
        const roomName = entry.room ? entry.room.name : 'Room';
        throw new DomainException(
          'TIMETABLE_ROOM_CONFLICT',
          `${roomName} is already occupied between ${entry.startTime} and ${entry.endTime}`,
          HttpStatus.CONFLICT,
        );
      }
    }

    return this.prisma.timetableEntry.create({
      data: {
        schoolId: dto.schoolId,
        academicYearId: dto.academicYearId,
        termId: dto.termId,
        classId: dto.classId,
        sectionId: dto.sectionId,
        subjectId: dto.subjectId,
        teacherId: dto.teacherId,
        roomId: dto.roomId,
        dayOfWeek: dto.dayOfWeek,
        startTime: dto.startTime,
        endTime: dto.endTime,
      },
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        room: { select: { id: true, name: true } },
      },
    });
  }

  async findAll(principal: AuthPrincipal, query: TimetableQueryDto) {
    const organizationId = principal.activeOrganizationId ?? '';
    const schoolIds = await this.getOrganizationSchoolIds(organizationId);

    const where: Prisma.TimetableEntryWhereInput = {
      schoolId:
        query.schoolId && schoolIds.includes(query.schoolId) ? query.schoolId : { in: schoolIds },
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.teacherId ? { teacherId: query.teacherId } : {}),
      ...(query.dayOfWeek ? { dayOfWeek: query.dayOfWeek } : {}),
    };

    const roles = new Set(principal.memberships.map((membership) => membership.roleKey));
    const isAdmin =
      principal.isPlatformAdmin ||
      [
        'school_owner',
        'school_admin',
        'principal',
        'vice_principal',
        'registrar',
        'academic_coordinator',
      ].some((role) => roles.has(role));

    if (roles.has('student') && !isAdmin) {
      const student = await this.prisma.student.findFirst({
        where: { userId: principal.userId, deletedAt: null },
        select: {
          enrollments: {
            where: { status: 'ACTIVE' },
            select: { classId: true, sectionId: true },
          },
        },
      });
      const enrollment = student?.enrollments[0];
      if (!enrollment) return [];
      where.classId = enrollment.classId;
      if (enrollment.sectionId) where.sectionId = enrollment.sectionId;
    } else {
      if (query.classId) where.classId = query.classId;
      if (query.sectionId) where.sectionId = query.sectionId;
    }

    return this.prisma.timetableEntry.findMany({
      where,
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      include: {
        class: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        teacher: { select: { id: true, firstName: true, lastName: true } },
        room: { select: { id: true, name: true } },
      },
    });
  }

  async createChange(
    organizationId: string,
    createdById: string,
    entryId: string,
    dto: CreateTimetableChangeDto,
  ) {
    const schoolIds = await this.getOrganizationSchoolIds(organizationId);
    const entry = await this.prisma.timetableEntry.findFirst({
      where: { id: entryId, schoolId: { in: schoolIds } },
      include: { class: true, subject: true, teacher: true, room: true },
    });
    if (!entry) throw new NotFoundException('Timetable entry not found');

    const roomId = dto.type === TimetableChangeType.ROOM_CHANGE ? dto.roomId : undefined;
    const teacherId =
      dto.type === TimetableChangeType.SUBSTITUTE_TEACHER ? dto.teacherId : undefined;
    const startTime =
      dto.type === TimetableChangeType.TIME_CHANGE
        ? (dto.startTime ?? entry.startTime)
        : entry.startTime;
    const endTime =
      dto.type === TimetableChangeType.TIME_CHANGE ? (dto.endTime ?? entry.endTime) : entry.endTime;

    if (dto.type === TimetableChangeType.ROOM_CHANGE && !roomId) {
      throw new DomainException(
        'ROOM_REQUIRED',
        'A room is required for a room change',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.type === TimetableChangeType.SUBSTITUTE_TEACHER && !teacherId) {
      throw new DomainException(
        'TEACHER_REQUIRED',
        'A teacher is required for a substitute teacher change',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (startTime >= endTime) {
      throw new DomainException(
        'INVALID_TIME_RANGE',
        'Start time must be before end time',
        HttpStatus.BAD_REQUEST,
      );
    }

    const room = roomId
      ? await this.prisma.room.findFirst({
          where: { id: roomId, schoolId: entry.schoolId },
          select: { id: true, name: true },
        })
      : null;
    if (roomId && !room) {
      throw new DomainException(
        'INVALID_ROOM',
        'The selected room does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }

    const teacher = teacherId
      ? await this.prisma.teacher.findFirst({
          where: { id: teacherId, schoolId: entry.schoolId, deletedAt: null },
          select: { id: true, firstName: true, lastName: true },
        })
      : null;
    if (teacherId && !teacher) {
      throw new DomainException(
        'INVALID_TEACHER',
        'The selected teacher does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.assertNoChangeConflicts(entry, dto, roomId, teacherId, startTime, endTime);

    const effectiveDate = dto.effectiveDate
      ? new Date(`${dto.effectiveDate.slice(0, 10)}T00:00:00Z`)
      : null;
    const isCancelled =
      dto.type === TimetableChangeType.CANCELLATION ? true : (dto.isCancelled ?? entry.isCancelled);

    const previousData = {
      startTime: entry.startTime,
      endTime: entry.endTime,
      roomId: entry.roomId,
      roomChangeRoomId: entry.roomChangeRoomId,
      teacherId: entry.teacherId,
      substituteTeacherId: entry.substituteTeacherId,
      isCancelled: entry.isCancelled,
      cancellationReason: entry.cancellationReason,
      effectiveFrom: this.dateKey(entry.effectiveFrom),
      effectiveTo: this.dateKey(entry.effectiveTo),
    };
    const newData = {
      startTime,
      endTime,
      roomId: entry.roomId,
      roomChangeRoomId: roomId ?? entry.roomChangeRoomId,
      teacherId: entry.teacherId,
      substituteTeacherId: teacherId ?? entry.substituteTeacherId,
      isCancelled,
      cancellationReason:
        dto.type === TimetableChangeType.CANCELLATION
          ? (dto.reason ?? entry.cancellationReason)
          : entry.cancellationReason,
      effectiveFrom: this.dateKey(entry.effectiveFrom) ?? this.dateKey(effectiveDate),
      effectiveTo: this.dateKey(entry.effectiveTo),
    };

    const updateData: Prisma.TimetableEntryUncheckedUpdateInput = {
      startTime,
      endTime,
      isCancelled,
      cancellationReason:
        dto.type === TimetableChangeType.CANCELLATION
          ? (dto.reason ?? entry.cancellationReason)
          : entry.cancellationReason,
      cancelledAt: dto.type === TimetableChangeType.CANCELLATION ? new Date() : entry.cancelledAt,
    };
    if (roomId) {
      updateData.roomChangeRoomId = roomId;
      updateData.roomChangeReason = dto.reason;
      updateData.roomChangeAt = new Date();
    }
    if (teacherId) {
      updateData.substituteTeacherId = teacherId;
      updateData.substituteReason = dto.reason;
      updateData.substituteAt = new Date();
    }
    if (effectiveDate && !entry.effectiveFrom) updateData.effectiveFrom = effectiveDate;

    const [updatedEntry, change] = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.timetableEntry.update({
        where: { id: entry.id },
        data: updateData,
        include: {
          class: { select: { name: true } },
          section: { select: { name: true } },
          subject: { select: { name: true } },
          teacher: { select: { firstName: true, lastName: true } },
          room: { select: { name: true } },
        },
      });
      const created = await tx.timetableChange.create({
        data: {
          schoolId: entry.schoolId,
          timetableEntryId: entry.id,
          type: dto.type,
          reason: dto.reason,
          effectiveDate,
          previousData: previousData as Prisma.InputJsonValue,
          newData: newData as Prisma.InputJsonValue,
          createdById,
        },
      });
      return [updated, created] as const;
    });

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        schoolId: entry.schoolId,
        academicYearId: entry.academicYearId,
        classId: entry.classId,
        status: 'ACTIVE',
        ...(entry.sectionId ? { sectionId: entry.sectionId } : {}),
        student: { deletedAt: null, userId: { not: null } },
      },
      select: { student: { select: { userId: true } } },
    });
    const userIds = Array.from(
      new Set(
        enrollments
          .map((item) => item.student.userId)
          .filter((userId): userId is string => Boolean(userId)),
      ),
    );
    const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
      entry.dayOfWeek
    ];
    const title = this.changeTitle(dto.type);
    const body =
      `${entry.subject.name} on ${dayName} ${startTime}-${endTime}. ${dto.reason ?? ''}`.trim();
    const notificationData = {
      timetableEntryId: entry.id,
      timetableChangeId: change.id,
      changeType: dto.type,
      date: this.dateKey(effectiveDate),
      startTime,
      endTime,
      room: room?.name ?? null,
      teacher: teacher ? `${teacher.firstName} ${teacher.lastName}` : null,
    };
    await Promise.all(
      userIds.map((userId) =>
        this.notifications.create({
          userId,
          type: this.changeNotificationType(dto.type),
          title,
          body,
          data: notificationData,
        }),
      ),
    );

    return {
      change,
      entry: updatedEntry,
      notifiedStudents: userIds.length,
    };
  }

  async deleteEntry(organizationId: string, id: string) {
    const schoolIds = await this.getOrganizationSchoolIds(organizationId);
    const entry = await this.prisma.timetableEntry.findFirst({
      where: { id, schoolId: { in: schoolIds } },
    });
    if (!entry) {
      throw new NotFoundException('Timetable entry not found');
    }

    await this.prisma.timetableEntry.delete({ where: { id } });
    return { success: true, id };
  }

  private async assertNoChangeConflicts(
    entry: ChangeableTimetableEntry,
    dto: CreateTimetableChangeDto,
    roomId: string | undefined,
    teacherId: string | undefined,
    startTime: string,
    endTime: string,
  ) {
    const others = await this.prisma.timetableEntry.findMany({
      where: {
        id: { not: entry.id },
        schoolId: entry.schoolId,
        academicYearId: entry.academicYearId,
        dayOfWeek: entry.dayOfWeek,
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
      include: { room: true, roomChangeRoom: true, teacher: true, substituteTeacher: true },
    });
    const explicitDate = dto.effectiveDate?.slice(0, 10);

    for (const other of others) {
      if (
        !this.rangesOverlap(
          this.dateKey(entry.effectiveFrom),
          this.dateKey(entry.effectiveTo),
          this.dateKey(other.effectiveFrom),
          this.dateKey(other.effectiveTo),
          explicitDate,
        )
      ) {
        continue;
      }
      if (roomId && (other.roomId === roomId || other.roomChangeRoomId === roomId)) {
        throw new DomainException(
          'TIMETABLE_ROOM_CONFLICT',
          'The room is already occupied during this time',
          HttpStatus.CONFLICT,
        );
      }
      if (teacherId && (other.teacherId === teacherId || other.substituteTeacherId === teacherId)) {
        throw new DomainException(
          'TIMETABLE_TEACHER_CONFLICT',
          'The teacher is already scheduled during this time',
          HttpStatus.CONFLICT,
        );
      }
      if (
        dto.type === TimetableChangeType.TIME_CHANGE &&
        other.classId === entry.classId &&
        (!entry.sectionId || !other.sectionId || entry.sectionId === other.sectionId)
      ) {
        throw new DomainException(
          'TIMETABLE_CLASS_CONFLICT',
          'The class already has a session during this time',
          HttpStatus.CONFLICT,
        );
      }
    }
  }

  private rangesOverlap(
    fromA: string | null,
    toA: string | null,
    fromB: string | null,
    toB: string | null,
    explicitDate?: string,
  ): boolean {
    if (explicitDate) {
      if (fromB && explicitDate < fromB) return false;
      if (toB && explicitDate > toB) return false;
      return true;
    }
    if (fromA && toB && fromA > toB) return false;
    if (fromB && toA && fromB > toA) return false;
    return true;
  }

  private dateKey(value: Date | null | undefined): string | null {
    if (!value) return null;
    return value.toISOString().slice(0, 10);
  }

  private changeTitle(type: TimetableChangeType): string {
    switch (type) {
      case TimetableChangeType.ROOM_CHANGE:
        return 'Classroom changed';
      case TimetableChangeType.CANCELLATION:
        return 'Class cancelled';
      case TimetableChangeType.SUBSTITUTE_TEACHER:
        return 'Substitute teacher assigned';
      case TimetableChangeType.TIME_CHANGE:
        return 'Class time changed';
      case TimetableChangeType.SCHEDULE_PUBLISHED:
        return 'Timetable published';
    }
  }

  private changeNotificationType(type: TimetableChangeType): string {
    switch (type) {
      case TimetableChangeType.ROOM_CHANGE:
        return 'TIMETABLE_ROOM_CHANGE';
      case TimetableChangeType.CANCELLATION:
        return 'TIMETABLE_CANCELLATION';
      case TimetableChangeType.SUBSTITUTE_TEACHER:
        return 'TIMETABLE_SUBSTITUTE_TEACHER';
      case TimetableChangeType.TIME_CHANGE:
        return 'TIMETABLE_TIME_CHANGE';
      case TimetableChangeType.SCHEDULE_PUBLISHED:
        return 'TIMETABLE_PUBLISHED';
    }
  }
}
