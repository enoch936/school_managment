import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { StudentResultsService } from './student-results.service';
import {
  AdminPaperQueryDto,
  AdminWeightsQueryDto,
  CreateTranscriptAuthorizationDto,
  GradeAnswerDto,
  TranscriptAuthorizationQueryDto,
  UpdateAttemptFeedbackDto,
  UpdateExamReleaseSettingsDto,
  UpsertAssessmentWeightDto,
} from './dto/student-results.dto';

@ApiTags('student-results-admin')
@ApiBearerAuth()
@Controller('student-results/admin')
export class StudentResultsAdminController {
  constructor(private readonly service: StudentResultsService) {}

  @Get('weights')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  weights(@CurrentUser() principal: AuthPrincipal, @Query() query: AdminWeightsQueryDto) {
    return this.service.listWeights(principal, query);
  }

  @Put('weights')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('assessment-weight.upsert', 'AssessmentWeight')
  upsertWeight(@CurrentUser() principal: AuthPrincipal, @Body() dto: UpsertAssessmentWeightDto) {
    return this.service.upsertWeight(principal, dto);
  }

  @Delete('weights/:id')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('assessment-weight.delete', 'AssessmentWeight')
  deleteWeight(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.deleteWeight(principal, id);
  }

  @Patch('exams/:examId/release-settings')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('exam.release-settings.update', 'Exam')
  updateReleaseSettings(
    @CurrentUser() principal: AuthPrincipal,
    @Param('examId', new ParseUUIDPipe()) examId: string,
    @Body() dto: UpdateExamReleaseSettingsDto,
  ) {
    return this.service.updateExamReleaseSettings(principal, examId, dto);
  }

  @Get('papers')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  papers(@CurrentUser() principal: AuthPrincipal, @Query() query: AdminPaperQueryDto) {
    return this.service.listAdminPapers(principal, query);
  }

  @Post('papers/:attemptId/release')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('marked-paper.release', 'ExamAttempt')
  releasePaper(
    @CurrentUser() principal: AuthPrincipal,
    @Param('attemptId', new ParseUUIDPipe()) attemptId: string,
  ) {
    return this.service.releasePaper(principal, attemptId);
  }

  @Delete('papers/:attemptId/release')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('marked-paper.revoke-release', 'ExamAttempt')
  revokePaper(
    @CurrentUser() principal: AuthPrincipal,
    @Param('attemptId', new ParseUUIDPipe()) attemptId: string,
  ) {
    return this.service.revokePaper(principal, attemptId);
  }

  @Patch('papers/:attemptId/feedback')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('marked-paper.feedback', 'ExamAttempt')
  updateAttemptFeedback(
    @CurrentUser() principal: AuthPrincipal,
    @Param('attemptId', new ParseUUIDPipe()) attemptId: string,
    @Body() dto: UpdateAttemptFeedbackDto,
  ) {
    return this.service.updateAttemptFeedback(principal, attemptId, dto);
  }

  @Patch('answers/:answerId')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('marked-paper.answer.update', 'Answer')
  updateAnswer(
    @CurrentUser() principal: AuthPrincipal,
    @Param('answerId', new ParseUUIDPipe()) answerId: string,
    @Body() dto: GradeAnswerDto,
  ) {
    return this.service.updateAnswer(principal, answerId, dto);
  }

  @Get('transcript-authorizations')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  transcriptAuthorizations(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: TranscriptAuthorizationQueryDto,
  ) {
    return this.service.listTranscriptAuthorizations(principal, query);
  }

  @Post('transcript-authorizations')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('transcript.authorize', 'TranscriptAuthorization')
  createTranscriptAuthorization(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateTranscriptAuthorizationDto,
  ) {
    return this.service.createTranscriptAuthorization(principal, dto);
  }

  @Delete('transcript-authorizations/:id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('transcript.revoke', 'TranscriptAuthorization')
  revokeTranscriptAuthorization(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.revokeTranscriptAuthorization(principal, id);
  }
}
