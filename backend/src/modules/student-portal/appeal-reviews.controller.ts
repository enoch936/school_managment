import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { StudentAppealsService } from './student-appeals.service';
import {
  AppealAttachmentUploadDto,
  AppealMessageDto,
  AppealReviewQueueQueryDto,
  ReviewAppealTransitionDto,
} from './dto/student-appeals.dto';

@ApiTags('student-appeal-reviews')
@ApiBearerAuth()
@Controller('student-portal/appeal-reviews')
export class AppealReviewsController {
  constructor(private readonly appeals: StudentAppealsService) {}

  @Get('queue')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  queue(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: AppealReviewQueueQueryDto,
  ) {
    return this.appeals.listReviewQueue(principal, query);
  }

  @Post('attachments')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('student.appeal.attachment.upload', 'StudentAppeal')
  uploadAttachment(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: AppealAttachmentUploadDto,
  ) {
    return this.appeals.uploadAttachment(principal, dto);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  detail(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.appeals.getReviewAppeal(principal, id);
  }

  @Post(':id/messages')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('student.appeal.message.send', 'StudentAppeal')
  sendMessage(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AppealMessageDto,
  ) {
    return this.appeals.sendReviewerMessage(principal, id, dto);
  }

  @Patch(':id/transition')
  @RequirePermissions(PERMISSIONS.GRADE_MANAGE)
  @Audit('student.appeal.transition', 'StudentAppeal')
  transition(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewAppealTransitionDto,
  ) {
    return this.appeals.transitionAppeal(principal, id, dto);
  }
}
