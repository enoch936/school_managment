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
import { CommunicationService } from './communication.service';
import {
  AnnouncementQueryDto,
  CreateAnnouncementDto,
  MessageQueryDto,
  NotificationQueryDto,
  SendMessageDto,
} from './dto/communication.dto';

@ApiTags('communication')
@ApiBearerAuth()
@Controller('communication')
export class CommunicationController {
  constructor(private readonly communicationService: CommunicationService) {}

  @Post('announcements')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_MANAGE)
  @Audit('announcement.create', 'Announcement')
  createAnnouncement(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.communicationService.createAnnouncement(
      tenant.organizationId,
      principal.userId,
      dto,
    );
  }

  @Get('announcements')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_READ)
  listAnnouncements(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: AnnouncementQueryDto,
  ) {
    return this.communicationService.listAnnouncements(tenant.organizationId, principal, query);
  }

  @Get('announcements/feed')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_READ)
  feed(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: AnnouncementQueryDto,
  ) {
    return this.communicationService.listFeed(tenant.organizationId, principal.userId, query);
  }

  @Get('announcements/:id')
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_READ)
  findAnnouncement(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communicationService.findAnnouncement(tenant.organizationId, principal, id);
  }

  @Post('announcements/:id/publish')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ANNOUNCEMENT_MANAGE)
  @Audit('announcement.publish', 'Announcement')
  publishAnnouncement(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communicationService.publishAnnouncement(tenant.organizationId, id);
  }

  @Post('messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('message.send', 'Message')
  sendMessage(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: SendMessageDto,
  ) {
    return this.communicationService.sendMessage(tenant.organizationId, principal.userId, dto);
  }

  @Get('messages')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  listMessages(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: MessageQueryDto,
  ) {
    return this.communicationService.listMessages(tenant.organizationId, principal.userId, query);
  }

  @Get('messages/thread/:otherUserId')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  thread(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('otherUserId', new ParseUUIDPipe()) otherUserId: string,
    @Query() query: MessageQueryDto,
  ) {
    return this.communicationService.findThread(
      tenant.organizationId,
      principal.userId,
      otherUserId,
      query,
    );
  }

  @Get('messages/:id')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  findMessage(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communicationService.findMessage(tenant.organizationId, principal.userId, id);
  }

  @Post('messages/:id/read')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('message.read', 'Message')
  markRead(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communicationService.markRead(tenant.organizationId, principal.userId, id);
  }

  @Get('notifications')
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  listNotifications(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: NotificationQueryDto,
  ) {
    return this.communicationService.listNotifications(
      tenant.organizationId,
      principal.userId,
      query,
    );
  }

  @Post('notifications/:id/read')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.MESSAGE_SEND)
  @Audit('notification.read', 'Notification')
  markNotificationRead(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.communicationService.markNotificationRead(
      tenant.organizationId,
      principal.userId,
      id,
    );
  }
}
