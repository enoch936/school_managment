import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { TeacherCommunicationService } from './teacher-communication.service';
import {
  CommunicationAttachmentUploadDto,
  CommunicationQueryDto,
  CreateConsultationDto,
  CreateDirectConversationDto,
  ReportCommunicationDto,
  SendCommunicationMessageDto,
} from './dto/teacher-communication.dto';

@ApiTags('student-portal-communication')
@ApiBearerAuth()
@Controller('student-portal/communication')
export class StudentCommunicationController {
  constructor(private readonly communication: TeacherCommunicationService) {}

  @Get('overview')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  overview(@CurrentUser() principal: AuthPrincipal) {
    return this.communication.getStudentOverview(principal);
  }

  @Get('conversations')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  conversations(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: CommunicationQueryDto,
  ) {
    return this.communication.listStudentConversations(principal, query);
  }

  @Post('conversations')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.communication.conversation.create', 'CommunicationConversation')
  createConversation(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateDirectConversationDto,
  ) {
    return this.communication.createStudentDirectConversation(principal, dto);
  }

  @Get('conversations/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  conversation(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: CommunicationQueryDto,
  ) {
    return this.communication.getStudentConversation(principal, id, query);
  }

  @Post('conversations/:id/messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.communication.message.send', 'CommunicationMessage')
  sendMessage(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SendCommunicationMessageDto,
  ) {
    return this.communication.sendStudentMessage(principal, id, dto);
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  @Audit('student.communication.message.read', 'CommunicationConversation')
  markRead(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communication.markStudentConversationRead(principal, id);
  }

  @Get('office-hours')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  officeHours(@CurrentUser() principal: AuthPrincipal) {
    return this.communication.listStudentOfficeHours(principal);
  }

  @Get('consultations')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  consultations(@CurrentUser() principal: AuthPrincipal) {
    return this.communication.listStudentConsultations(principal);
  }

  @Post('consultations')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.communication.consultation.request', 'CommunicationConsultation')
  requestConsultation(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateConsultationDto,
  ) {
    return this.communication.requestConsultation(principal, dto);
  }

  @Post('consultations/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.communication.consultation.cancel', 'CommunicationConsultation')
  cancelConsultation(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communication.cancelStudentConsultation(principal, id);
  }

  @Post('attachments')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('student.communication.attachment.upload', 'CommunicationMessage')
  uploadAttachment(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CommunicationAttachmentUploadDto,
  ) {
    return this.communication.uploadAttachment(principal, dto);
  }

  @Post('messages/:id/report')
  @RequirePermissions(PERMISSIONS.MESSAGE_REPORT)
  @Audit('student.communication.message.report', 'CommunicationReport')
  reportMessage(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReportCommunicationDto,
  ) {
    return this.communication.reportMessage(principal, id, dto);
  }

  @Post('blocks/:userId')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_REPORT)
  @Audit('student.communication.user.block', 'CommunicationBlock')
  blockUser(
    @CurrentUser() principal: AuthPrincipal,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.communication.blockUser(principal, userId);
  }

  @Delete('blocks/:userId')
  @RequirePermissions(PERMISSIONS.MESSAGE_REPORT)
  @Audit('student.communication.user.unblock', 'CommunicationBlock')
  unblockUser(
    @CurrentUser() principal: AuthPrincipal,
    @Param('userId', new ParseUUIDPipe()) userId: string,
  ) {
    return this.communication.unblockUser(principal, userId);
  }
}
