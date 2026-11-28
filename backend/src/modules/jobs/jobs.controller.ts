import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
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
import { JobsService } from './jobs.service';
import { CreateExportJobDto, CreateImportJobDto, JobQueryDto } from './dto/job.dto';

@ApiTags('jobs')
@ApiBearerAuth()
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Post('imports')
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @Audit('job.import.create', 'ImportJob')
  createImport(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateImportJobDto,
  ) {
    return this.jobsService.createImport(tenant.organizationId, principal.userId, dto);
  }

  @Get('imports')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  listImports(@ActiveTenant() tenant: TenantContext, @Query() query: JobQueryDto) {
    return this.jobsService.findAllImports(tenant.organizationId, query);
  }

  @Get('imports/:id')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  importStatus(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.importStatus(tenant.organizationId, id);
  }

  @Get('imports/:id/status')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  importJobStatus(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.importStatus(tenant.organizationId, id);
  }

  @Post('imports/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @Audit('job.import.cancel', 'ImportJob')
  cancelImport(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.cancelImport(tenant.organizationId, id);
  }

  @Post('exports')
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @Audit('job.export.create', 'ExportJob')
  createExport(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateExportJobDto,
  ) {
    return this.jobsService.createExport(tenant.organizationId, principal.userId, dto);
  }

  @Get('exports')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  listExports(@ActiveTenant() tenant: TenantContext, @Query() query: JobQueryDto) {
    return this.jobsService.findAllExports(tenant.organizationId, query);
  }

  @Get('exports/:id')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  exportStatus(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.exportStatus(tenant.organizationId, id);
  }

  @Get('exports/:id/status')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  exportJobStatus(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.exportStatus(tenant.organizationId, id);
  }

  @Get('exports/:id/download')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  exportDownload(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.exportDownloadUrl(tenant.organizationId, principal.userId, id);
  }

  @Post('exports/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.REPORT_EXPORT)
  @Audit('job.export.cancel', 'ExportJob')
  cancelExport(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.jobsService.cancelExport(tenant.organizationId, id);
  }
}
