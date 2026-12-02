import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { ResourceAuthorizationService } from '../authorization/resource-authorization.service';

export interface StudentContext {
  studentId: string;
  schoolId: string;
  organizationId: string;
  schoolName: string;
  schoolCurrency: string;
  schoolTimezone: string;
  schoolDefaultDayStartTime: string;
  schoolDefaultDayEndTime: string;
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

@Injectable()
export class StudentContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resourceAuth: ResourceAuthorizationService,
  ) {}

  async resolve(principal: AuthPrincipal): Promise<StudentContext> {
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
          select: {
            id: true,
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
