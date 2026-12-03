import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActiveTenant, TenantContext } from '../../common/decorators/active-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { TeacherCommunicationService } from './teacher-communication.service';
import {
  CommunicationReportQueryDto,
  ReviewCommunicationReportDto,
} from './dto/teacher-communication.dto';

@ApiTags('safeguarding-communication')
@ApiBearerAuth()
@Controller('safeguarding/communication')
export class SafeguardingCommunicationController {
  constructor(private readonly communication: TeacherCommunicationService) {}

  @Get('reports')
  @RequirePermissions(PERMISSIONS.SAFEGUARDING_REVIEW)
  reports(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: CommunicationReportQueryDto,
  ) {
    return this.communication.listSafeguardingReports(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      query,
    );
  }

  @Get('reports/:id')
  @RequirePermissions(PERMISSIONS.SAFEGUARDING_REVIEW)
  report(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communication.getSafeguardingReport(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
    );
  }

  @Patch('reports/:id')
  @RequirePermissions(PERMISSIONS.SAFEGUARDING_REVIEW)
  @Audit('safeguarding.communication.report.review', 'CommunicationReport')
  review(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewCommunicationReportDto,
  ) {
    return this.communication.reviewSafeguardingReport(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      dto,
    );
  }
}
