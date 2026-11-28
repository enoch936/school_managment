import { HttpStatus, Injectable } from '@nestjs/common';
import { NotificationChannel, Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { DomainException, NotFoundException } from '../../common/exceptions/domain.exception';
import { paginate } from '../../common/pagination/pagination.dto';
import {
  AnnouncementQueryDto,
  CreateAnnouncementDto,
  MessageQueryDto,
  NotificationQueryDto,
  SendMessageDto,
} from './dto/communication.dto';

@Injectable()
export class CommunicationService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertSchool(schoolId: string, organizationId: string): Promise<void> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!school) {
      throw new DomainException(
        'INVALID_SCHOOL',
        'The selected school does not belong to your organization',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async assertUserInOrganization(userId: string, organizationId: string): Promise<void> {
    const membership = await this.prisma.userOrganization.findFirst({
      where: { userId, organizationId },
      select: { userId: true },
    });
    if (!membership) {
      throw new DomainException(
        'INVALID_RECIPIENT',
        'The selected user does not belong to your organization',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private targetValue(dto: CreateAnnouncementDto): string | null {
    return dto.audience === 'CLASS' ? (dto.classId ?? null) : (dto.targetId ?? null);
  }

  private canManageAnnouncements(principal: AuthPrincipal): boolean {
    return principal.isPlatformAdmin || principal.permissions.has(PERMISSIONS.ANNOUNCEMENT_MANAGE);
  }

  private async assertAudience(organizationId: string, dto: CreateAnnouncementDto) {
    if (dto.audience === 'ALL') return;
    if (dto.audience === 'CLASS') {
      if (!dto.classId) {
        throw new DomainException('MISSING_CLASS', 'CLASS announcements require a classId');
      }
      const classRecord = await this.prisma.class.findFirst({
        where: { id: dto.classId, schoolId: dto.schoolId, deletedAt: null },
        select: { id: true },
      });
      if (!classRecord) {
        throw new DomainException(
          'INVALID_CLASS',
          'The selected class does not belong to this school',
          HttpStatus.BAD_REQUEST,
        );
      }
      return;
    }
    const targetId = dto.targetId;
    if (!targetId) {
      throw new DomainException(
        'MISSING_TARGET',
        `${dto.audience} announcements require a targetId`,
      );
    }
    if (dto.audience === 'ROLE') {
      const role = await this.prisma.role.findFirst({
        where: {
          id: targetId,
          OR: [{ organizationId }, { organizationId: null, isSystem: true }],
        },
        select: { id: true },
      });
      if (!role)
        throw new DomainException('INVALID_ROLE', 'Role is not available in your organization');
      return;
    }
    const student = await this.prisma.student.findFirst({
      where: {
        id: targetId,
        deletedAt: null,
        school: { organizationId },
        ...(dto.schoolId ? { schoolId: dto.schoolId } : {}),
      },
      select: { id: true },
    });
    if (!student)
      throw new DomainException('INVALID_STUDENT', 'Student is not in this organization');
  }

  async createAnnouncement(organizationId: string, userId: string, dto: CreateAnnouncementDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    await this.assertAudience(organizationId, dto);
    return this.prisma.announcement.create({
      data: {
        schoolId: dto.schoolId,
        title: dto.title,
        body: dto.body,
        audience: dto.audience,
        classId: this.targetValue(dto),
        createdById: userId,
      },
    });
  }

  private async announcementWhereForUser(
    organizationId: string,
    userId: string,
    query: AnnouncementQueryDto,
  ): Promise<Prisma.AnnouncementWhereInput> {
    const roles = await this.prisma.userRole.findMany({
      where: { userId },
      select: { roleId: true },
    });
    const student = await this.prisma.student.findFirst({
      where: { userId, deletedAt: null, school: { organizationId } },
      select: { id: true },
    });
    const enrollments = student
      ? await this.prisma.enrollment.findMany({
          where: { studentId: student.id, status: 'ACTIVE' },
          select: { classId: true },
        })
      : [];
    const targetIds = [
      ...roles.map((role) => role.roleId),
      ...(student ? [student.id] : []),
      userId,
    ];
    return {
      school: { organizationId },
      publishedAt: { not: null },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.audience ? { audience: query.audience } : {}),
      ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
      OR: [
        { audience: 'ALL' },
        { audience: 'ROLE', classId: { in: roles.map((role) => role.roleId) } },
        { audience: 'STUDENT', classId: { in: targetIds } },
        { audience: 'CLASS', classId: { in: enrollments.map((enrollment) => enrollment.classId) } },
      ],
    };
  }

  private async findAnnouncementRecord(organizationId: string, id: string) {
    const announcement = await this.prisma.announcement.findFirst({
      where: { id, school: { organizationId } },
    });
    if (!announcement) throw new NotFoundException('Announcement', id);
    return announcement;
  }

  async listAnnouncements(
    organizationId: string,
    principal: AuthPrincipal,
    query: AnnouncementQueryDto,
  ) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.AnnouncementWhereInput = this.canManageAnnouncements(principal)
      ? {
          school: { organizationId },
          ...(query.schoolId ? { schoolId: query.schoolId } : {}),
          ...(query.audience ? { audience: query.audience } : {}),
          ...(query.publishedOnly ? { publishedAt: { not: null } } : {}),
          ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
        }
      : await this.announcementWhereForUser(organizationId, principal.userId, query);
    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.announcement.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findAnnouncement(organizationId: string, principal: AuthPrincipal, id: string) {
    if (this.canManageAnnouncements(principal)) {
      return this.findAnnouncementRecord(organizationId, id);
    }
    const where = await this.announcementWhereForUser(
      organizationId,
      principal.userId,
      new AnnouncementQueryDto(),
    );
    const announcement = await this.prisma.announcement.findFirst({ where: { ...where, id } });
    if (!announcement) throw new NotFoundException('Announcement', id);
    return announcement;
  }

  async publishAnnouncement(organizationId: string, id: string) {
    const announcement = await this.findAnnouncementRecord(organizationId, id);
    if (announcement.publishedAt) {
      throw new DomainException(
        'ALREADY_PUBLISHED',
        'Announcement has already been published',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.announcement.update({
      where: { id },
      data: { publishedAt: new Date() },
    });
  }

  async listFeed(organizationId: string, userId: string, query: AnnouncementQueryDto) {
    const where = await this.announcementWhereForUser(organizationId, userId, query);
    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { publishedAt: 'desc' },
      }),
      this.prisma.announcement.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async sendMessage(organizationId: string, senderId: string, dto: SendMessageDto) {
    if (dto.recipientId === senderId) {
      throw new DomainException('SELF_MESSAGE', 'You cannot message yourself');
    }
    await this.assertUserInOrganization(dto.recipientId, organizationId);

    return this.prisma.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          organizationId,
          senderId,
          recipientId: dto.recipientId,
          subject: dto.subject,
          body: dto.body,
          attachments: (dto.attachments ?? {}) as Prisma.InputJsonValue,
        },
      });
      await tx.notification.create({
        data: {
          organizationId,
          userId: dto.recipientId,
          channel: NotificationChannel.IN_APP,
          type: 'MESSAGE_RECEIVED',
          title: dto.subject ?? 'New message',
          body: dto.body.slice(0, 500),
          data: { messageId: message.id, senderId } as Prisma.InputJsonValue,
        },
      });
      return message;
    });
  }

  private async organizationUserIds(organizationId: string): Promise<string[]> {
    const memberships = await this.prisma.userOrganization.findMany({
      where: { organizationId },
      select: { userId: true },
    });
    return memberships.map((membership) => membership.userId);
  }

  private messageTenantScope(organizationId: string): Prisma.MessageWhereInput {
    return { OR: [{ organizationId }, { organizationId: null }] };
  }

  private notificationTenantScope(organizationId: string): Prisma.NotificationWhereInput {
    return { OR: [{ organizationId }, { organizationId: null }] };
  }

  async listMessages(organizationId: string, userId: string, query: MessageQueryDto) {
    const userIds = await this.organizationUserIds(organizationId);
    const box = query.box ?? 'INBOX';
    const where: Prisma.MessageWhereInput = {
      ...this.messageTenantScope(organizationId),
      ...(box === 'SENT'
        ? { senderId: userId, recipientId: { in: userIds } }
        : { recipientId: userId, senderId: { in: userIds } }),
    };
    const [items, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, firstName: true, lastName: true, email: true } },
          recipient: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      }),
      this.prisma.message.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findThread(
    organizationId: string,
    userId: string,
    otherUserId: string,
    query: MessageQueryDto,
  ) {
    await this.assertUserInOrganization(otherUserId, organizationId);
    const where: Prisma.MessageWhereInput = {
      AND: [
        this.messageTenantScope(organizationId),
        {
          OR: [
            { senderId: userId, recipientId: otherUserId },
            { senderId: otherUserId, recipientId: userId },
          ],
        },
      ],
    };
    const [items, total] = await Promise.all([
      this.prisma.message.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.message.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findMessage(organizationId: string, userId: string, id: string) {
    await this.organizationUserIds(organizationId);
    const message = await this.prisma.message.findFirst({
      where: {
        id,
        AND: [
          this.messageTenantScope(organizationId),
          { OR: [{ senderId: userId }, { recipientId: userId }] },
        ],
      },
    });
    if (!message) throw new NotFoundException('Message', id);
    return message;
  }

  async markRead(organizationId: string, userId: string, id: string) {
    await this.organizationUserIds(organizationId);
    const message = await this.prisma.message.findFirst({
      where: { id, recipientId: userId, ...this.messageTenantScope(organizationId) },
    });
    if (!message) throw new NotFoundException('Message', id);
    if (message.readAt) return message;
    return this.prisma.message.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }

  async listNotifications(organizationId: string, userId: string, query: NotificationQueryDto) {
    await this.organizationUserIds(organizationId);
    const where: Prisma.NotificationWhereInput = {
      ...this.notificationTenantScope(organizationId),
      userId,
      channel: NotificationChannel.IN_APP,
      ...(query.unreadOnly ? { readAt: null } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async markNotificationRead(organizationId: string, userId: string, id: string) {
    await this.organizationUserIds(organizationId);
    const notification = await this.prisma.notification.findFirst({
      where: { id, userId, ...this.notificationTenantScope(organizationId) },
    });
    if (!notification) throw new NotFoundException('Notification', id);
    if (notification.readAt) return notification;
    return this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
  }
}
