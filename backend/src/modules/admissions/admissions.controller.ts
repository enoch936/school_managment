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
import { AdmissionsService } from './admissions.service';
import {
  AdmissionQueryDto,
  ChecklistQueryDto,
  CreateAdmissionApplicationDto,
  CreateChecklistItemDto,
  ReviewAdmissionDto,
  UpdateAdmissionApplicationDto,
  UpdateChecklistItemDto,
  VerifyChecklistItemDto,
} from './dto/admission.dto';

@ApiTags('admissions')
@ApiBearerAuth()
@Controller('admissions')
export class AdmissionsController {
  constructor(private readonly admissionsService: AdmissionsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.create', 'AdmissionApplication')
  create(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateAdmissionApplicationDto,
  ) {
    return this.admissionsService.create(tenant.organizationId, principal.userId, dto);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ADMISSION_READ)
  findAll(@ActiveTenant() tenant: TenantContext, @Query() query: AdmissionQueryDto) {
    return this.admissionsService.findAll(tenant.organizationId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ADMISSION_READ)
  findOne(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.admissionsService.findOne(tenant.organizationId, id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.update', 'AdmissionApplication')
  update(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAdmissionApplicationDto,
  ) {
    return this.admissionsService.update(tenant.organizationId, id, dto);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.submit', 'AdmissionApplication')
  submit(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.admissionsService.submit(tenant.organizationId, id);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.review', 'AdmissionApplication')
  review(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewAdmissionDto,
  ) {
    return this.admissionsService.review(tenant.organizationId, id, principal.userId, dto);
  }

  @Get(':id/checklist')
  @RequirePermissions(PERMISSIONS.ADMISSION_READ)
  listChecklists(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ChecklistQueryDto,
  ) {
    return this.admissionsService.listChecklists(tenant.organizationId, id, query);
  }

  @Post(':id/checklist')
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.checklist.create', 'AdmissionChecklistItem')
  createChecklist(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateChecklistItemDto,
  ) {
    return this.admissionsService.createChecklist(tenant.organizationId, id, dto);
  }

  @Patch(':id/checklist/:checklistId')
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.checklist.update', 'AdmissionChecklistItem')
  updateChecklist(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('checklistId', new ParseUUIDPipe()) checklistId: string,
    @Body() dto: UpdateChecklistItemDto,
  ) {
    return this.admissionsService.updateChecklist(tenant.organizationId, id, checklistId, dto);
  }

  @Post(':id/checklist/:checklistId/verify')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  @Audit('admission.checklist.verify', 'AdmissionChecklistItem')
  verifyChecklist(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('checklistId', new ParseUUIDPipe()) checklistId: string,
    @Body() dto: VerifyChecklistItemDto,
  ) {
    return this.admissionsService.verifyChecklist(
      tenant.organizationId,
      id,
      checklistId,
      principal.userId,
      dto.notes,
    );
  }
}
