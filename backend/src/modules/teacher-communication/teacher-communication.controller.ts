import {
  Body,
  Controller,
  Delete,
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
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import { TeacherCommunicationService } from './teacher-communication.service';
import {
  CommunicationAttachmentUploadDto,
  CommunicationQueryDto,
  CreateDiscussionSessionDto,
  CreateOfficeHourDto,
  CreateSubjectGroupDto,
  RespondConsultationDto,
  SendCommunicationMessageDto,
  UpdateDiscussionSessionStatusDto,
  UpdateOfficeHourDto,
} from './dto/teacher-communication.dto';

@ApiTags('teacher-communication')
@ApiBearerAuth()
@Controller('teacher-communication')
export class TeacherCommunicationController {
  constructor(private readonly communication: TeacherCommunicationService) {}

  @Get('overview')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  overview(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.communication.listTeacherOverview(
      principal,
      tenant.organizationId,
      tenant.schoolId,
    );
  }

  @Get('conversations')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  conversations(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: CommunicationQueryDto,
  ) {
    return this.communication.listTeacherConversations(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      query,
    );
  }

  @Get('conversations/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  conversation(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: CommunicationQueryDto,
  ) {
    return this.communication.getTeacherConversation(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      query,
    );
  }

  @Post('conversations/:id/messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.message.send', 'CommunicationMessage')
  sendMessage(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SendCommunicationMessageDto,
  ) {
    return this.communication.sendTeacherMessage(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      dto,
    );
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  @Audit('teacher.communication.message.read', 'CommunicationConversation')
  markRead(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communication.markTeacherConversationRead(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
    );
  }

  @Post('conversations/:id/messages/:messageId/pin')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.message.pin', 'CommunicationMessage')
  pinMessage(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.communication.pinTeacherMessage(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      messageId,
      true,
    );
  }

  @Delete('conversations/:id/messages/:messageId/pin')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.message.unpin', 'CommunicationMessage')
  unpinMessage(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('messageId', new ParseUUIDPipe()) messageId: string,
  ) {
    return this.communication.pinTeacherMessage(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      messageId,
      false,
    );
  }

  @Post('groups')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.group.create', 'CommunicationConversation')
  createGroup(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateSubjectGroupDto,
  ) {
    return this.communication.createSubjectGroup(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      dto,
    );
  }

  @Get('office-hours')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  officeHours(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.communication.listTeacherOfficeHours(
      principal,
      tenant.organizationId,
      tenant.schoolId,
    );
  }

  @Post('office-hours')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.office-hour.create', 'CommunicationOfficeHour')
  createOfficeHour(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateOfficeHourDto,
  ) {
    return this.communication.createOfficeHour(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      dto,
    );
  }

  @Patch('office-hours/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.office-hour.update', 'CommunicationOfficeHour')
  updateOfficeHour(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateOfficeHourDto,
  ) {
    return this.communication.updateOfficeHour(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      dto,
    );
  }

  @Delete('office-hours/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.office-hour.delete', 'CommunicationOfficeHour')
  deleteOfficeHour(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communication.deleteOfficeHour(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
    );
  }

  @Get('sessions')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  sessions(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.communication.listTeacherSessions(
      principal,
      tenant.organizationId,
      tenant.schoolId,
    );
  }

  @Post('sessions')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.session.create', 'CommunicationDiscussionSession')
  createSession(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateDiscussionSessionDto,
  ) {
    return this.communication.createDiscussionSession(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      dto,
    );
  }

  @Patch('sessions/:id/status')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.session.status', 'CommunicationDiscussionSession')
  updateSessionStatus(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDiscussionSessionStatusDto,
  ) {
    return this.communication.updateDiscussionSessionStatus(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      dto,
    );
  }

  @Get('consultations')
  @RequirePermissions(PERMISSIONS.MESSAGE_READ)
  consultations(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.communication.listTeacherConsultations(
      principal,
      tenant.organizationId,
      tenant.schoolId,
    );
  }

  @Patch('consultations/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.consultation.respond', 'CommunicationConsultation')
  respondConsultation(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RespondConsultationDto,
  ) {
    return this.communication.respondConsultation(
      principal,
      tenant.organizationId,
      tenant.schoolId,
      id,
      dto,
    );
  }

  @Post('attachments')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('teacher.communication.attachment.upload', 'CommunicationMessage')
  uploadAttachment(
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CommunicationAttachmentUploadDto,
  ) {
    return this.communication.uploadAttachment(principal, dto);
  }
}
