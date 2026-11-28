import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { PayrollService, calculateNetMinor } from './payroll.service';

describe('PayrollService', () => {
  let service: PayrollService;
  let prisma: Record<string, any>;
  let tx: Record<string, any>;

  beforeEach(async () => {
    tx = {
      staff: { findMany: jest.fn().mockResolvedValue([{ id: 'staff-1' }]) },
      payrollRun: { create: jest.fn().mockResolvedValue({ id: 'run-1' }), update: jest.fn() },
      payslip: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    prisma = {
      school: { findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }) },
      payrollRun: {
        findFirst: jest.fn().mockResolvedValue({ id: 'run-1', status: 'DRAFT', schoolId: 'sch-1' }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      payslip: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        update: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation((callback: any) => callback(tx)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [PayrollService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get<PayrollService>(PayrollService);
  });

  it('rejects payslips whose deductions exceed earnings', () => {
    expect(() => calculateNetMinor(10000, 500, 15000)).toThrow('Deductions cannot exceed');
  });

  it('computes net pay in the service instead of trusting client values', async () => {
    expect(calculateNetMinor(10000, 500, 1500)).toBe(9000);

    await service.create('org-1', {
      schoolId: 'sch-1',
      periodStart: '2026-01-01',
      periodEnd: '2026-01-31',
      payslips: [
        { staffId: 'staff-1', basicMinor: 10000, allowancesMinor: 500, deductionsMinor: 1500 },
      ],
    } as any);

    expect(tx.payrollRun.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          totalGrossMinor: 10500,
          totalNetMinor: 9000,
          payslips: {
            create: [
              expect.objectContaining({
                netMinor: 9000,
                staff: { connect: { id: 'staff-1' } },
                status: 'DRAFT',
              }),
            ],
          },
        }),
      }),
    );
  });

  it('rejects payslips for staff outside the school and organization', async () => {
    tx.staff.findMany.mockResolvedValue([]);

    await expect(
      service.create('org-1', {
        schoolId: 'sch-1',
        periodStart: '2026-01-01',
        periodEnd: '2026-01-31',
        payslips: [{ staffId: 'staff-foreign', basicMinor: 10000 }],
      } as any),
    ).rejects.toMatchObject({ code: 'INVALID_STAFF' });
    expect(tx.payrollRun.create).not.toHaveBeenCalled();
  });

  it('locks an approved payroll run against payslip edits', async () => {
    prisma.payrollRun.findFirst.mockResolvedValue({ id: 'run-1', status: 'APPROVED' });

    await expect(
      service.updatePayslip('org-1', 'run-1', 'pay-1', { basicMinor: 20000 }),
    ).rejects.toMatchObject({ code: 'PAYROLL_LOCKED' });
  });
});
