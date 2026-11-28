import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActiveTenant, TenantContext } from '../../common/decorators/active-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Audit } from '../audit/audit.decorator';
import { PayrollService } from './payroll.service';
import {
  CreatePayrollRunDto,
  PayrollQueryDto,
  PayslipQueryDto,
  UpdatePayslipDto,
} from './dto/payroll.dto';

@ApiTags('payroll')
@ApiBearerAuth()
@Controller('payroll')
export class PayrollController {
  constructor(private readonly payrollService: PayrollService) {}

  @Post('runs')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  @Audit('payroll.create', 'PayrollRun')
  create(@ActiveTenant() tenant: TenantContext, @Body() dto: CreatePayrollRunDto) {
    return this.payrollService.create(tenant.organizationId, dto);
  }

  @Get('runs')
  @RequirePermissions(PERMISSIONS.PAYROLL_READ)
  findAll(@ActiveTenant() tenant: TenantContext, @Query() query: PayrollQueryDto) {
    return this.payrollService.findAll(tenant.organizationId, query);
  }

  @Get('runs/:id')
  @RequirePermissions(PERMISSIONS.PAYROLL_READ)
  findOne(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.payrollService.findOne(tenant.organizationId, id);
  }

  @Post('runs/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  @Audit('payroll.approve', 'PayrollRun')
  approve(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.payrollService.approve(tenant.organizationId, id, principal.userId);
  }

  @Get('runs/:id/payslips')
  @RequirePermissions(PERMISSIONS.PAYROLL_READ)
  listPayslips(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PayslipQueryDto,
  ) {
    return this.payrollService.listPayslips(tenant.organizationId, id, query);
  }

  @Get('runs/:id/payslips/:payslipId')
  @RequirePermissions(PERMISSIONS.PAYROLL_READ)
  getPayslip(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('payslipId', new ParseUUIDPipe()) payslipId: string,
  ) {
    return this.payrollService.findPayslip(tenant.organizationId, id, payslipId);
  }

  @Patch('runs/:id/payslips/:payslipId')
  @RequirePermissions(PERMISSIONS.PAYROLL_MANAGE)
  @Audit('payroll.payslip.update', 'Payslip')
  updatePayslip(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('payslipId', new ParseUUIDPipe()) payslipId: string,
    @Body() dto: UpdatePayslipDto,
  ) {
    return this.payrollService.updatePayslip(tenant.organizationId, id, payslipId, dto);
  }
}
