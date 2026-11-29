import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActiveTenant, TenantContext } from '../../common/decorators/active-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Audit } from '../audit/audit.decorator';
import { AssignmentsService } from './assignments.service';
import {
  AssignmentQueryDto,
  CreateAssignmentDto,
  GradeSubmissionDto,
  SubmitAssignmentDto,
} from './dto/assignment.dto';

@ApiTags('assignments')
@ApiBearerAuth()
@Controller('assignments')
export class AssignmentsController {
  constructor(private readonly assignmentsService: AssignmentsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @Audit('assignment.create', 'Assignment')
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateAssignmentDto) {
    return this.assignmentsService.create(user, dto);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  findAll(@CurrentUser() principal: AuthPrincipal, @Query() query: AssignmentQueryDto) {
    return this.assignmentsService.findAll(principal, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  findOne(@CurrentUser() principal: AuthPrincipal, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assignmentsService.findOneForPrincipal(principal, id);
  }

  @Post(':id/publish')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @Audit('assignment.publish', 'Assignment')
  publish(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.assignmentsService.publish(tenant.organizationId, id);
  }

  @Post(':id/submissions')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  @Audit('assignment.submit', 'Submission')
  submit(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SubmitAssignmentDto,
  ) {
    return this.assignmentsService.submit(user, id, dto);
  }

  @Get(':id/submissions')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  listSubmissions(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.assignmentsService.listSubmissionsForPrincipal(principal, id);
  }

  @Patch(':id/submissions/:submissionId/grade')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_MANAGE)
  @Audit('assignment.grade', 'Submission')
  grade(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('submissionId', new ParseUUIDPipe()) submissionId: string,
    @Body() dto: GradeSubmissionDto,
  ) {
    return this.assignmentsService.gradeSubmission(user, id, submissionId, dto);
  }
}
