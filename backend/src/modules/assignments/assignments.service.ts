import { ForbiddenException, Injectable, HttpStatus } from '@nestjs/common';
import { Prisma, SubmissionStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainException, NotFoundException } from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import { ResourceAuthorizationService } from '../authorization/resource-authorization.service';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import {
  AssignmentQueryDto,
  CreateAssignmentDto,
  GradeSubmissionDto,
  SubmitAssignmentDto,
} from './dto/assignment.dto';

@Injectable()
export class AssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resourceAuth: ResourceAuthorizationService,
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

  private isRestrictedStudent(principal: AuthPrincipal): boolean {
    const roles = new Set(principal.memberships.map((m) => m.roleKey));
    const isAdmin =
      principal.isPlatformAdmin ||
      ['school_owner', 'school_admin', 'principal', 'vice_principal', 'registrar'].some((role) =>
        roles.has(role),
      );
    return roles.has('student') && !isAdmin;
  }

  private async getOwnStudentId(principal: AuthPrincipal): Promise<string | null> {
    if (!this.isRestrictedStudent(principal)) return null;
    const student = await this.prisma.student.findFirst({
      where: { userId: principal.userId, deletedAt: null },
      select: { id: true },
    });
    return student?.id ?? null;
  }

  private async assertStudentCanViewAssignment(
    principal: AuthPrincipal,
    assignment: { id: string; classId: string; publishedAt: Date | null },
  ) {
    if (!this.isRestrictedStudent(principal)) return;
    if (!assignment.publishedAt) {
      throw new ForbiddenException('This assignment has not been published');
    }

    const student = await this.prisma.student.findFirst({
      where: { userId: principal.userId, deletedAt: null },
      select: {
        id: true,
        enrollments: { where: { status: 'ACTIVE' }, select: { classId: true } },
      },
    });
    if (
      !student ||
      !student.enrollments.some((enrollment) => enrollment.classId === assignment.classId)
    ) {
      throw new ForbiddenException('This assignment is not assigned to your class');
    }
  }

  async create(principal: AuthPrincipal, dto: CreateAssignmentDto) {
    const organizationId = principal.activeOrganizationId ?? '';
    await this.resourceAuth.assertSchoolScope(principal, dto.schoolId);
    await this.resourceAuth.assertTeacherAssignment(principal, dto.classId, dto.subjectId);
    await this.assertSchoolInOrganization(dto.schoolId, organizationId);

    return this.prisma.assignment.create({
      data: {
        schoolId: dto.schoolId,
        classId: dto.classId,
        subjectId: dto.subjectId,
        teacherId: dto.teacherId,
        title: dto.title,
        description: dto.description,
        maxScore: dto.maxScore ?? 100,
        dueAt: new Date(dto.dueAt),
        allowLate: dto.allowLate ?? false,
      },
      include: {
        class: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async findAll(principal: AuthPrincipal, query: AssignmentQueryDto) {
    const organizationId = principal.activeOrganizationId ?? '';
    const schoolIds = await this.getOrganizationSchoolIds(organizationId);

    if (this.isRestrictedStudent(principal)) {
      const student = await this.prisma.student.findFirst({
        where: { userId: principal.userId, deletedAt: null },
        select: { enrollments: { where: { status: 'ACTIVE' }, select: { classId: true } } },
      });
      const classIds = student?.enrollments.map((enrollment) => enrollment.classId) ?? [];
      if (!student || !classIds.length) return paginate([], 0, query.page, query.pageSize);
      query.classId = classIds.includes(query.classId ?? '') ? query.classId : undefined;
      return this.findAllForClassIds(principal, query, classIds, schoolIds);
    }

    return this.findAllForClassIds(principal, query, undefined, schoolIds);
  }

  private async findAllForClassIds(
    principal: AuthPrincipal,
    query: AssignmentQueryDto,
    classIds: string[] | undefined,
    schoolIds: string[],
  ) {
    const skip = (query.page - 1) * query.pageSize;
    const take = query.pageSize;
    const where: Prisma.AssignmentWhereInput = {
      deletedAt: null,
      schoolId:
        query.schoolId && schoolIds.includes(query.schoolId) ? query.schoolId : { in: schoolIds },
      ...(query.classId
        ? { classId: query.classId }
        : classIds
          ? { classId: { in: classIds } }
          : {}),
      ...(this.isRestrictedStudent(principal) ? { publishedAt: { not: null } } : {}),
      ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      ...(query.teacherId ? { teacherId: query.teacherId } : {}),
      ...(query.publishedOnly ? { publishedAt: { not: null } } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.assignment.findMany({
        where,
        skip,
        take,
        orderBy: { dueAt: 'asc' },
        include: {
          class: { select: { id: true, name: true } },
          subject: { select: { id: true, name: true, code: true } },
          _count: { select: { submissions: true } },
        },
      }),
      this.prisma.assignment.count({ where }),
    ]);

    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(organizationId: string, id: string) {
    const schoolIds = await this.getOrganizationSchoolIds(organizationId);
    const assignment = await this.prisma.assignment.findFirst({
      where: { id, schoolId: { in: schoolIds }, deletedAt: null },
      include: {
        class: { select: { id: true, name: true } },
        subject: { select: { id: true, name: true, code: true } },
        submissions: {
          include: {
            student: { select: { id: true, firstName: true, lastName: true, studentNumber: true } },
          },
        },
      },
    });

    if (!assignment) {
      throw new NotFoundException('Assignment not found');
    }
    return assignment;
  }

  async findOneForPrincipal(principal: AuthPrincipal, id: string) {
    const organizationId = principal.activeOrganizationId ?? '';
    const assignment = await this.findOne(organizationId, id);
    await this.assertStudentCanViewAssignment(principal, assignment);
    if (!this.isRestrictedStudent(principal)) return assignment;

    const studentId = await this.getOwnStudentId(principal);
    return {
      ...assignment,
      submissions: assignment.submissions.filter(
        (submission) => submission.student.id === studentId,
      ),
    };
  }

  async publish(organizationId: string, id: string) {
    const assignment = await this.findOne(organizationId, id);
    return this.prisma.assignment.update({
      where: { id: assignment.id },
      data: { publishedAt: new Date() },
    });
  }

  async submit(principal: AuthPrincipal, assignmentId: string, dto: SubmitAssignmentDto) {
    const organizationId = principal.activeOrganizationId ?? '';
    await this.resourceAuth.assertCanAccessStudent(principal, dto.studentId);
    const assignment = await this.findOne(organizationId, assignmentId);
    await this.assertStudentCanViewAssignment(principal, assignment);

    const now = new Date();
    const isLate = now > assignment.dueAt;
    if (isLate && !assignment.allowLate) {
      throw new DomainException(
        'SUBMISSION_CLOSED',
        'The deadline has passed and late submissions are not accepted',
        HttpStatus.BAD_REQUEST,
      );
    }

    const status: SubmissionStatus = isLate ? SubmissionStatus.LATE : SubmissionStatus.SUBMITTED;

    return this.prisma.submission.upsert({
      where: {
        assignmentId_studentId: {
          assignmentId,
          studentId: dto.studentId,
        },
      },
      update: {
        content: dto.content,
        attachments: dto.attachments ?? [],
        status,
        submittedAt: now,
      },
      create: {
        assignmentId,
        studentId: dto.studentId,
        content: dto.content,
        attachments: dto.attachments ?? [],
        status,
        submittedAt: now,
      },
      include: {
        student: { select: { id: true, firstName: true, lastName: true } },
      },
    });
  }

  async listSubmissions(organizationId: string, assignmentId: string) {
    await this.findOne(organizationId, assignmentId);

    return this.prisma.submission.findMany({
      where: { assignmentId },
      include: {
        student: { select: { id: true, firstName: true, lastName: true, studentNumber: true } },
      },
      orderBy: { submittedAt: 'desc' },
    });
  }

  async listSubmissionsForPrincipal(principal: AuthPrincipal, assignmentId: string) {
    const organizationId = principal.activeOrganizationId ?? '';
    const assignment = await this.findOne(organizationId, assignmentId);
    await this.assertStudentCanViewAssignment(principal, assignment);
    const submissions = await this.listSubmissions(organizationId, assignmentId);
    if (!this.isRestrictedStudent(principal)) return submissions;
    const studentId = await this.getOwnStudentId(principal);
    return submissions.filter((submission) => submission.student.id === studentId);
  }

  async gradeSubmission(
    principal: AuthPrincipal,
    assignmentId: string,
    submissionId: string,
    dto: GradeSubmissionDto,
  ) {
    const organizationId = principal.activeOrganizationId ?? '';
    const assignment = await this.findOne(organizationId, assignmentId);

    // Enforce teacher-class assignment validation
    await this.resourceAuth.assertTeacherAssignment(
      principal,
      assignment.classId,
      assignment.subjectId,
    );

    if (dto.score > assignment.maxScore) {
      throw new DomainException(
        'INVALID_SCORE',
        `Score cannot exceed maximum assignment score of ${assignment.maxScore}`,
        HttpStatus.BAD_REQUEST,
      );
    }

    const submission = await this.prisma.submission.findFirst({
      where: { id: submissionId, assignmentId },
    });
    if (!submission) {
      throw new NotFoundException('Submission not found for this assignment');
    }

    return this.prisma.submission.update({
      where: { id: submissionId },
      data: {
        score: dto.score,
        feedback: dto.feedback,
        status: SubmissionStatus.GRADED,
        gradedById: principal.userId,
        gradedAt: new Date(),
      },
      include: {
        student: { select: { id: true, firstName: true, lastName: true, studentNumber: true } },
      },
    });
  }
}
