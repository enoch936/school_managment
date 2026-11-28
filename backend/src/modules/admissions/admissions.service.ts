import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma, StudentStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ConflictException,
  DomainException,
  NotFoundException,
} from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import {
  AdmissionQueryDto,
  ChecklistQueryDto,
  CreateAdmissionApplicationDto,
  CreateChecklistItemDto,
  ReviewAdmissionDto,
  UpdateAdmissionApplicationDto,
  UpdateChecklistItemDto,
} from './dto/admission.dto';

const REVIEWABLE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'INTERVIEW', 'OFFERED', 'WAITLISTED'];

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'INTERVIEW', 'REJECTED'],
  UNDER_REVIEW: ['INTERVIEW', 'OFFERED', 'WAITLISTED', 'REJECTED'],
  INTERVIEW: ['OFFERED', 'WAITLISTED', 'REJECTED'],
  OFFERED: ['ACCEPTED', 'WAITLISTED', 'REJECTED'],
  WAITLISTED: ['OFFERED', 'ACCEPTED', 'REJECTED'],
};

const CHECKLIST_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['IN_PROGRESS', 'VERIFIED', 'REJECTED'],
  IN_PROGRESS: ['PENDING', 'VERIFIED', 'REJECTED'],
  REJECTED: ['IN_PROGRESS', 'VERIFIED'],
  VERIFIED: [],
};

@Injectable()
export class AdmissionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertSchool(schoolId: string, organizationId: string): Promise<void> {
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

  private applicationWhere(
    organizationId: string,
    id: string,
  ): Prisma.AdmissionApplicationWhereInput {
    return { id, deletedAt: null, school: { organizationId } };
  }

  private async findApplication(organizationId: string, id: string) {
    const application = await this.prisma.admissionApplication.findFirst({
      where: this.applicationWhere(organizationId, id),
      include: {
        school: { select: { id: true, name: true } },
        checklists: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!application) throw new NotFoundException('Admission application', id);
    return application;
  }

  private async findChecklist(organizationId: string, applicationId: string, checklistId: string) {
    const item = await this.prisma.admissionChecklistItem.findFirst({
      where: {
        id: checklistId,
        applicationId,
        application: { school: { organizationId }, deletedAt: null },
      },
    });
    if (!item) throw new NotFoundException('Admission checklist item', checklistId);
    return item;
  }

  private assertApplicationEditable(status: string): void {
    if (status !== 'DRAFT') {
      throw new DomainException(
        'INVALID_APPLICATION_STATE',
        'Only draft applications can be edited or submitted',
        HttpStatus.CONFLICT,
      );
    }
  }

  async create(organizationId: string, userId: string, dto: CreateAdmissionApplicationDto) {
    await this.assertSchool(dto.schoolId, organizationId);

    if (dto.academicYearId) {
      const year = await this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId: dto.schoolId },
        select: { id: true },
      });
      if (!year) {
        throw new DomainException(
          'INVALID_ACADEMIC_YEAR',
          'Academic year does not belong to the selected school',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    const duplicate = await this.prisma.admissionApplication.findFirst({
      where: { schoolId: dto.schoolId, applicationNumber: dto.applicationNumber },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException('An application with this number already exists at this school');
    }

    return this.prisma.admissionApplication.create({
      data: {
        schoolId: dto.schoolId,
        academicYearId: dto.academicYearId,
        applicationNumber: dto.applicationNumber,
        firstName: dto.firstName,
        middleName: dto.middleName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        gender: dto.gender,
        previousSchool: dto.previousSchool,
        applyingGrade: dto.applyingGrade,
        source: dto.source ?? 'ONLINE',
        notes: dto.notes,
        createdById: userId,
      },
      include: { checklists: true },
    });
  }

  async findAll(organizationId: string, query: AdmissionQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);

    const where: Prisma.AdmissionApplicationWhereInput = {
      deletedAt: null,
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { applicationNumber: { contains: query.search, mode: 'insensitive' } },
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.admissionApplication.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
        include: {
          school: { select: { id: true, name: true } },
          _count: { select: { checklists: true } },
        },
      }),
      this.prisma.admissionApplication.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(organizationId: string, id: string) {
    return this.findApplication(organizationId, id);
  }

  async update(organizationId: string, id: string, dto: UpdateAdmissionApplicationDto) {
    const application = await this.findApplication(organizationId, id);
    this.assertApplicationEditable(application.status);

    if (dto.academicYearId) {
      const year = await this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId: application.schoolId },
        select: { id: true },
      });
      if (!year) {
        throw new DomainException(
          'INVALID_ACADEMIC_YEAR',
          'Academic year does not belong to the selected school',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    return this.prisma.admissionApplication.update({
      where: { id },
      data: {
        academicYearId: dto.academicYearId,
        firstName: dto.firstName,
        middleName: dto.middleName,
        lastName: dto.lastName,
        email: dto.email,
        phone: dto.phone,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        previousSchool: dto.previousSchool,
        applyingGrade: dto.applyingGrade,
        notes: dto.notes,
      },
    });
  }

  async submit(organizationId: string, id: string) {
    const application = await this.findApplication(organizationId, id);
    this.assertApplicationEditable(application.status);

    return this.prisma.admissionApplication.update({
      where: { id },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
  }

  async review(organizationId: string, id: string, userId: string, dto: ReviewAdmissionDto) {
    const application = await this.findApplication(organizationId, id);
    if (!REVIEWABLE_STATUSES.includes(application.status)) {
      throw new DomainException(
        'INVALID_APPLICATION_STATE',
        `Cannot review an application in ${application.status} state`,
        HttpStatus.CONFLICT,
      );
    }
    if (!ALLOWED_TRANSITIONS[application.status]?.includes(dto.status)) {
      throw new DomainException(
        'INVALID_STATE_TRANSITION',
        `Cannot move application from ${application.status} to ${dto.status}`,
        HttpStatus.CONFLICT,
      );
    }
    if (application.enrolledStudentId) {
      throw new DomainException(
        'APPLICATION_ALREADY_ENROLLED',
        'This application already has an enrolled student',
        HttpStatus.CONFLICT,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      let enrolledStudentId: string | undefined;
      if (dto.status === 'ACCEPTED') {
        const duplicate = await tx.student.findFirst({
          where: {
            schoolId: application.schoolId,
            studentNumber: application.applicationNumber,
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new ConflictException(
            'A student with this application number already exists at this school',
          );
        }
        const student = await tx.student.create({
          data: {
            schoolId: application.schoolId,
            studentNumber: application.applicationNumber,
            firstName: application.firstName,
            middleName: application.middleName,
            lastName: application.lastName,
            gender: application.gender,
            dateOfBirth: application.dateOfBirth,
            email: application.email,
            phone: application.phone,
            previousSchool: application.previousSchool,
            status: StudentStatus.ACTIVE,
          },
        });
        enrolledStudentId = student.id;
      }

      return tx.admissionApplication.update({
        where: { id },
        data: {
          status: dto.status,
          notes: dto.notes ?? application.notes,
          decisionAt: new Date(),
          decisionById: userId,
          enrolledStudentId,
        },
        include: { school: { select: { id: true, name: true } }, checklists: true },
      });
    });
  }

  async listChecklists(organizationId: string, applicationId: string, query: ChecklistQueryDto) {
    await this.findApplication(organizationId, applicationId);
    const where: Prisma.AdmissionChecklistItemWhereInput = {
      applicationId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.admissionChecklistItem.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.admissionChecklistItem.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async createChecklist(
    organizationId: string,
    applicationId: string,
    dto: CreateChecklistItemDto,
  ) {
    const application = await this.findApplication(organizationId, applicationId);
    if (application.status === 'ACCEPTED' || application.status === 'REJECTED') {
      throw new DomainException(
        'INVALID_APPLICATION_STATE',
        'Checklist items cannot be added after a final decision',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.admissionChecklistItem.create({
      data: {
        applicationId,
        title: dto.title,
        description: dto.description,
        required: dto.required ?? true,
      },
    });
  }

  async updateChecklist(
    organizationId: string,
    applicationId: string,
    checklistId: string,
    dto: UpdateChecklistItemDto,
  ) {
    const application = await this.findApplication(organizationId, applicationId);
    const item = await this.findChecklist(organizationId, applicationId, checklistId);
    if (application.status === 'ACCEPTED' || application.status === 'REJECTED') {
      throw new DomainException(
        'INVALID_APPLICATION_STATE',
        'Checklist items cannot be changed after a final decision',
        HttpStatus.CONFLICT,
      );
    }
    if (dto.status && !CHECKLIST_TRANSITIONS[item.status]?.includes(dto.status)) {
      throw new DomainException(
        'INVALID_STATE_TRANSITION',
        `Cannot move checklist item from ${item.status} to ${dto.status}`,
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.admissionChecklistItem.update({
      where: { id: checklistId },
      data: {
        title: dto.title,
        description: dto.description,
        required: dto.required,
        status: dto.status,
        notes: dto.notes,
      },
    });
  }

  async verifyChecklist(
    organizationId: string,
    applicationId: string,
    checklistId: string,
    userId: string,
    notes?: string,
  ) {
    await this.findApplication(organizationId, applicationId);
    const item = await this.findChecklist(organizationId, applicationId, checklistId);
    if (item.status === 'VERIFIED') {
      throw new DomainException(
        'INVALID_STATE_TRANSITION',
        'Checklist item is already verified',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.admissionChecklistItem.update({
      where: { id: checklistId },
      data: { status: 'VERIFIED', verifiedById: userId, notes: notes ?? item.notes },
    });
  }
}
