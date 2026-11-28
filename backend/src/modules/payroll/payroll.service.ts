import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ConflictException,
  DomainException,
  NotFoundException,
} from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import {
  CreatePayrollRunDto,
  PayrollQueryDto,
  PayslipQueryDto,
  UpdatePayslipDto,
} from './dto/payroll.dto';

export function calculateNetMinor(
  basicMinor: number,
  allowancesMinor: number,
  deductionsMinor: number,
): number {
  const netMinor = basicMinor + allowancesMinor - deductionsMinor;
  if (netMinor < 0) {
    throw new DomainException(
      'INVALID_PAYROLL_AMOUNT',
      'Deductions cannot exceed basic pay plus allowances',
      HttpStatus.BAD_REQUEST,
    );
  }
  return netMinor;
}

@Injectable()
export class PayrollService {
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

  private async findRun(organizationId: string, id: string) {
    const run = await this.prisma.payrollRun.findFirst({
      where: { id, school: { organizationId } },
    });
    if (!run) throw new NotFoundException('Payroll run', id);
    return run;
  }

  private async assertPayslip(organizationId: string, runId: string, payslipId: string) {
    const payslip = await this.prisma.payslip.findFirst({
      where: {
        id: payslipId,
        payrollRunId: runId,
        payrollRun: { school: { organizationId } },
      },
    });
    if (!payslip) throw new NotFoundException('Payslip', payslipId);
    return payslip;
  }

  async create(organizationId: string, dto: CreatePayrollRunDto) {
    await this.assertSchool(dto.schoolId, organizationId);

    const periodStart = new Date(dto.periodStart);
    const periodEnd = new Date(dto.periodEnd);
    if (
      Number.isNaN(periodStart.getTime()) ||
      Number.isNaN(periodEnd.getTime()) ||
      periodStart > periodEnd
    ) {
      throw new DomainException('INVALID_PERIOD', 'periodStart must be on or before periodEnd');
    }

    const uniqueStaffIds = [...new Set(dto.payslips.map((p) => p.staffId))];
    if (uniqueStaffIds.length !== dto.payslips.length) {
      throw new ConflictException('A staff member cannot appear twice in the same payroll run');
    }

    return this.prisma.$transaction(async (tx) => {
      const staff = await tx.staff.findMany({
        where: {
          id: { in: uniqueStaffIds },
          schoolId: dto.schoolId,
          deletedAt: null,
          school: { organizationId },
        },
        select: { id: true },
      });
      if (staff.length !== uniqueStaffIds.length) {
        throw new DomainException(
          'INVALID_STAFF',
          'All payslips must reference active staff from this school and organization',
          HttpStatus.BAD_REQUEST,
        );
      }

      let totalGrossMinor = 0;
      let totalNetMinor = 0;
      const payslipData: Prisma.PayslipCreateWithoutPayrollRunInput[] = dto.payslips.map(
        (payslip) => {
          const allowancesMinor = payslip.allowancesMinor ?? 0;
          const deductionsMinor = payslip.deductionsMinor ?? 0;
          const netMinor = calculateNetMinor(payslip.basicMinor, allowancesMinor, deductionsMinor);
          totalGrossMinor += payslip.basicMinor + allowancesMinor;
          totalNetMinor += netMinor;
          return {
            staff: { connect: { id: payslip.staffId } },
            basicMinor: payslip.basicMinor,
            allowancesMinor,
            deductionsMinor,
            netMinor,
            status: 'DRAFT',
            notes: payslip.notes,
          };
        },
      );

      return tx.payrollRun.create({
        data: {
          schoolId: dto.schoolId,
          periodStart,
          periodEnd,
          status: 'DRAFT',
          totalGrossMinor,
          totalNetMinor,
          payslips: { create: payslipData },
        },
        include: { payslips: true },
      });
    });
  }

  async findAll(organizationId: string, query: PayrollQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.PayrollRunWhereInput = {
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payrollRun.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { periodStart: 'desc' },
        include: { _count: { select: { payslips: true } } },
      }),
      this.prisma.payrollRun.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findOne(organizationId: string, id: string) {
    const run = await this.prisma.payrollRun.findFirst({
      where: { id, school: { organizationId } },
      include: {
        school: { select: { id: true, name: true } },
        payslips: {
          include: {
            staff: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!run) throw new NotFoundException('Payroll run', id);
    return run;
  }

  async approve(organizationId: string, id: string, userId: string) {
    const run = await this.findRun(organizationId, id);
    if (run.status !== 'DRAFT') {
      throw new DomainException(
        'INVALID_PAYROLL_STATE',
        `Cannot approve a payroll run in ${run.status} state`,
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const approved = await tx.payrollRun.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: userId, approvedAt: new Date() },
      });
      await tx.payslip.updateMany({
        where: { payrollRunId: id },
        data: { status: 'APPROVED' },
      });
      return approved;
    });
  }

  async listPayslips(organizationId: string, runId: string, query: PayslipQueryDto) {
    await this.findRun(organizationId, runId);
    const where: Prisma.PayslipWhereInput = {
      payrollRunId: runId,
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payslip.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'asc' },
        include: {
          staff: { select: { id: true, employeeCode: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.payslip.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findPayslip(organizationId: string, runId: string, payslipId: string) {
    return this.assertPayslip(organizationId, runId, payslipId);
  }

  async updatePayslip(
    organizationId: string,
    runId: string,
    payslipId: string,
    dto: UpdatePayslipDto,
  ) {
    const run = await this.findRun(organizationId, runId);
    if (run.status !== 'DRAFT') {
      throw new DomainException(
        'PAYROLL_LOCKED',
        'Approved payroll runs cannot be edited',
        HttpStatus.CONFLICT,
      );
    }
    await this.assertPayslip(organizationId, runId, payslipId);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.payslip.findFirst({ where: { id: payslipId, payrollRunId: runId } });
      if (!current) throw new NotFoundException('Payslip', payslipId);
      const basicMinor = dto.basicMinor ?? current.basicMinor;
      const allowancesMinor = dto.allowancesMinor ?? current.allowancesMinor;
      const deductionsMinor = dto.deductionsMinor ?? current.deductionsMinor;
      const netMinor = calculateNetMinor(basicMinor, allowancesMinor, deductionsMinor);

      const updated = await tx.payslip.update({
        where: { id: payslipId },
        data: {
          basicMinor,
          allowancesMinor,
          deductionsMinor,
          netMinor,
          notes: dto.notes ?? current.notes,
        },
      });
      const all = await tx.payslip.findMany({ where: { payrollRunId: runId } });
      const totalGrossMinor = all.reduce(
        (sum, item) => sum + item.basicMinor + item.allowancesMinor,
        0,
      );
      const totalNetMinor = all.reduce((sum, item) => sum + item.netMinor, 0);
      await tx.payrollRun.update({
        where: { id: runId },
        data: { totalGrossMinor, totalNetMinor },
      });
      return updated;
    });
  }
}
