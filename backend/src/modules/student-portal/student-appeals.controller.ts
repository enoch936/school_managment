import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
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
  CreateAppealDto,
  UpdateAppealDraftDto,
} from './dto/student-appeals.dto';

@ApiTags('student-portal-appeals')
@ApiBearerAuth()
@Controller('student-portal/appeals')
export class StudentAppealsController {
  constructor(private readonly appeals: StudentAppealsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.APPEAL_READ)
  list(@CurrentUser() principal: AuthPrincipal) {
    return this.appeals.listOwnAppeals(principal);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.create', 'StudentAppeal')
  create(@CurrentUser() principal: AuthPrincipal, @Body() dto: CreateAppealDto) {
    return this.appeals.createAppeal(principal, dto);
  }

  @Post('attachments')
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.attachment.upload', 'StudentAppeal')
  uploadAttachment(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: AppealAttachmentUploadDto,
  ) {
    return this.appeals.uploadAttachment(principal, dto);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.APPEAL_READ)
  detail(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.appeals.getOwnAppeal(principal, id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.update', 'StudentAppeal')
  updateDraft(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateAppealDraftDto,
  ) {
    return this.appeals.updateDraft(principal, id, dto);
  }

  @Post(':id/submit')
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.submit', 'StudentAppeal')
  submit(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.appeals.submitDraft(principal, id);
  }

  @Post(':id/messages')
  @RequirePermissions(PERMISSIONS.APPEAL_CREATE)
  @Audit('student.appeal.message.send', 'StudentAppeal')
  sendMessage(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AppealMessageDto,
  ) {
    return this.appeals.sendStudentMessage(principal, id, dto);
  }
}
