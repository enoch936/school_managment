import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { DomainException, NotFoundException } from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import { STORAGE_SERVICE, StorageService } from '../../infrastructure/storage/storage.interface';
import {
  CertificateQueryDto,
  CreateCertificateDto,
  CreateDocumentDto,
  DocumentQueryDto,
  UpdateDocumentDto,
} from './dto/document.dto';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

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

  private async assertStudentInSchool(studentId: string, schoolId: string, organizationId: string) {
    const student = await this.prisma.student.findFirst({
      where: {
        id: studentId,
        schoolId,
        deletedAt: null,
        school: { organizationId },
      },
      select: { id: true },
    });
    if (!student) {
      throw new DomainException(
        'INVALID_STUDENT',
        'The selected student does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async assertStaffInSchool(staffId: string, schoolId: string, organizationId: string) {
    const staff = await this.prisma.staff.findFirst({
      where: { id: staffId, schoolId, deletedAt: null, school: { organizationId } },
      select: { id: true },
    });
    if (!staff) {
      throw new DomainException(
        'INVALID_STAFF',
        'The selected staff member does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async findDocument(organizationId: string, id: string) {
    const document = await this.prisma.document.findFirst({
      where: { id, deletedAt: null, school: { organizationId } },
    });
    if (!document) throw new NotFoundException('Document', id);
    return document;
  }

  private async findCertificate(organizationId: string, id: string) {
    const certificate = await this.prisma.certificate.findFirst({
      where: { id, school: { organizationId } },
    });
    if (!certificate) throw new NotFoundException('Certificate', id);
    return certificate;
  }

  private assertStorageKeyOwner(storageKey: string, userId: string): void {
    if (storageKey.startsWith('public/')) return;
    const match = storageKey.match(/^([a-zA-Z0-9_-]{1,64})\/([a-zA-Z0-9_-]{1,64})\//);
    if (!match || match[2] !== userId) {
      throw new DomainException(
        'INVALID_STORAGE_KEY',
        'The selected file was not uploaded by the current user',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async create(organizationId: string, userId: string, dto: CreateDocumentDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    if (dto.studentId)
      await this.assertStudentInSchool(dto.studentId, dto.schoolId, organizationId);
    if (dto.staffId) await this.assertStaffInSchool(dto.staffId, dto.schoolId, organizationId);
    this.assertStorageKeyOwner(dto.storageKey, userId);

    return this.prisma.document.create({
      data: {
        schoolId: dto.schoolId,
        studentId: dto.studentId,
        staffId: dto.staffId,
        type: dto.type,
        title: dto.title,
        storageKey: dto.storageKey,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
        sensitivity: dto.sensitivity,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        uploadedById: userId,
      },
    });
  }

  async findAll(organizationId: string, query: DocumentQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.DocumentWhereInput = {
      deletedAt: null,
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.document.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.document.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(organizationId: string, id: string) {
    return this.findDocument(organizationId, id);
  }

  async update(organizationId: string, userId: string, id: string, dto: UpdateDocumentDto) {
    await this.findDocument(organizationId, id);
    if (dto.storageKey) this.assertStorageKeyOwner(dto.storageKey, userId);
    return this.prisma.document.update({
      where: { id },
      data: {
        title: dto.title,
        type: dto.type,
        storageKey: dto.storageKey,
        sensitivity: dto.sensitivity,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : undefined,
      },
    });
  }

  async softDelete(organizationId: string, id: string) {
    await this.findDocument(organizationId, id);
    return this.prisma.document.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async signedDownloadUrl(organizationId: string, id: string, userId: string) {
    const document = await this.findDocument(organizationId, id);
    return {
      url: await this.storage.getSignedDownloadUrl(document.storageKey, 300, userId),
      expiresInSeconds: 300,
      title: document.title,
    };
  }

  private generateSerialNumber(schoolId: string): string {
    const year = new Date().getFullYear();
    const prefix =
      schoolId
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(0, 6)
        .toUpperCase() || 'SCHOOL';
    return `CERT-${year}-${prefix}-${randomUUID().split('-')[0].toUpperCase()}`;
  }

  async createCertificate(organizationId: string, dto: CreateCertificateDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    await this.assertStudentInSchool(dto.studentId, dto.schoolId, organizationId);

    if (dto.templateId) {
      const template = await this.prisma.documentTemplate.findFirst({
        where: { id: dto.templateId, schoolId: dto.schoolId },
        select: { id: true },
      });
      if (!template) {
        throw new DomainException(
          'INVALID_TEMPLATE',
          'Template does not belong to the selected school',
          HttpStatus.BAD_REQUEST,
        );
      }
    }

    let serialNumber = '';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = this.generateSerialNumber(dto.schoolId);
      const existing = await this.prisma.certificate.findFirst({
        where: { schoolId: dto.schoolId, serialNumber: candidate },
        select: { id: true },
      });
      if (!existing) {
        serialNumber = candidate;
        break;
      }
    }
    if (!serialNumber) {
      throw new DomainException(
        'SERIAL_GENERATION_FAILED',
        'Unable to generate a unique certificate serial number',
        HttpStatus.CONFLICT,
      );
    }

    return this.prisma.certificate.create({
      data: {
        schoolId: dto.schoolId,
        studentId: dto.studentId,
        type: dto.type,
        title: dto.title,
        serialNumber,
        templateId: dto.templateId,
        payload: dto.payload as Prisma.InputJsonValue,
        status: 'DRAFT',
      },
    });
  }

  async findAllCertificates(organizationId: string, query: CertificateQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.CertificateWhereInput = {
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.certificate.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.certificate.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findCertificateById(organizationId: string, id: string) {
    return this.findCertificate(organizationId, id);
  }

  async issue(organizationId: string, id: string, userId: string) {
    const certificate = await this.findCertificate(organizationId, id);
    if (certificate.status !== 'DRAFT') {
      throw new DomainException(
        'INVALID_CERTIFICATE_STATE',
        `Cannot issue a certificate in ${certificate.status} state`,
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.certificate.update({
      where: { id },
      data: { status: 'ISSUED', issuedAt: new Date(), issuedById: userId },
    });
  }

  async revoke(organizationId: string, id: string) {
    const certificate = await this.findCertificate(organizationId, id);
    if (certificate.status !== 'ISSUED') {
      throw new DomainException(
        'INVALID_CERTIFICATE_STATE',
        `Cannot revoke a certificate in ${certificate.status} state`,
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.certificate.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
  }
}
