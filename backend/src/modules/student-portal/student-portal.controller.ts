import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { StudentPortalService } from './student-portal.service';
import {
  CreateAppealDto,
  CreateServiceRequestDto,
  ReviewAppealDto,
  ReviewServiceRequestDto,
  SendTeacherMessageDto,
  SubmitOwnAssignmentDto,
} from './dto/student-portal.dto';

@ApiTags('student-portal')
@ApiBearerAuth()
@Controller('student-portal')
export class StudentPortalController {
  constructor(private readonly studentPortal: StudentPortalService) {}

  @Get('overview')
  @RequirePermissions(PERMISSIONS.PROFILE_READ)
  overview(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.overview(principal);
  }

  @Get('assignments')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_READ)
  assignments(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listAssignments(principal);
  }

  @Post('assignments/:id/submit')
  @RequirePermissions(PERMISSIONS.ASSIGNMENT_SUBMIT)
  @Audit('student.assignment.submit', 'Submission')
  submitAssignment(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SubmitOwnAssignmentDto,
  ) {
    return this.studentPortal.submitAssignment(principal, id, dto);
  }

  @Get('timetable')
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  timetable(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listTimetable(principal);
  }

  @Get('attendance')
  @RequirePermissions(PERMISSIONS.ATTENDANCE_READ)
  attendance(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listAttendance(principal);
  }

  @Get('results')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  results(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listResults(principal);
  }

  @Get('teachers')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  teachers(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listTeachers(principal);
  }

  @Get('messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  messages(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listMessages(principal);
  }

  @Post('messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.message.send', 'Message')
  sendMessage(@CurrentUser() principal: AuthPrincipal, @Body() dto: SendTeacherMessageDto) {
    return this.studentPortal.sendTeacherMessage(principal, dto);
  }

  @Post('messages/:id/read')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  @Audit('student.message.read', 'Message')
  markMessageRead(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.studentPortal.markMessageRead(principal, id);
  }

  @Get('requests')
  @RequirePermissions(PERMISSIONS.SERVICE_REQUEST_READ)
  requests(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listRequests(principal);
  }

  @Post('requests')
  @RequirePermissions(PERMISSIONS.SERVICE_REQUEST_CREATE)
  @Audit('student.request.create', 'StudentServiceRequest')
  createRequest(@CurrentUser() principal: AuthPrincipal, @Body() dto: CreateServiceRequestDto) {
    return this.studentPortal.createRequest(principal, dto);
  }

  @Patch('requests/:id/review')
  @RequirePermissions(PERMISSIONS.STUDENT_MANAGE)
  @Audit('student.request.review', 'StudentServiceRequest')
  reviewRequest(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewServiceRequestDto,
  ) {
    return this.studentPortal.reviewRequest(principal, id, dto);
  }

  @Get('appeals')
  @RequirePermissions(PERMISSIONS.APPEAL_READ)
  appeals(@CurrentUser() principal: AuthPrincipal) {
    return this.studentPortal.listAppeals(principal);
  }

  @Post('appeals')
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.create', 'StudentAppeal')
  createAppeal(@CurrentUser() principal: AuthPrincipal, @Body() dto: CreateAppealDto) {
    return this.studentPortal.createAppeal(principal, dto);
  }

  @Patch('appeals/:id/review')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('student.appeal.review', 'StudentAppeal')
  reviewAppeal(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewAppealDto,
  ) {
    return this.studentPortal.reviewAppeal(principal, id, dto);
  }
}
