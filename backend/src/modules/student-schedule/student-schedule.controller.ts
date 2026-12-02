import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PERMISSIONS } from '../../common/constants/permissions';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { Audit } from '../audit/audit.decorator';
import {
  AddStudentCalendarItemDto,
  StudentScheduleExportDto,
  StudentScheduleQueryDto,
} from './dto/student-schedule.dto';
import { StudentScheduleService } from './student-schedule.service';

@ApiTags('student-portal-schedule')
@ApiBearerAuth()
@Controller('student-portal/schedule')
export class StudentScheduleController {
  constructor(private readonly service: StudentScheduleService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  schedule(@CurrentUser() principal: AuthPrincipal, @Query() query: StudentScheduleQueryDto) {
    return this.service.getSchedule(principal, query);
  }

  @Get('export')
  @RequirePermissions(PERMISSIONS.TIMETABLE_READ)
  async export(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: StudentScheduleExportDto,
    @Res() response: Response,
  ) {
    const result = await this.service.exportSchedule(principal, query);
    response.setHeader('Content-Type', result.contentType);
    response.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    response.send(result.content);
  }

  @Get('activities')
  @RequirePermissions(PERMISSIONS.PERSONAL_CALENDAR_READ)
  activities(@CurrentUser() principal: AuthPrincipal, @Query() query: StudentScheduleQueryDto) {
    return this.service.listActivities(principal, query);
  }

  @Get('notifications')
  @RequirePermissions(PERMISSIONS.NOTIFICATION_READ)
  notifications(@CurrentUser() principal: AuthPrincipal) {
    return this.service.getSchedule(principal, { view: 'day' }).then((result) => ({
      unreadCount: result.notifications.filter((item) => !item.readAt).length,
      items: result.notifications,
    }));
  }

  @Post('notifications/:id/read')
  @RequirePermissions(PERMISSIONS.NOTIFICATION_MANAGE)
  @Audit('student.schedule.notification-read', 'Notification')
  markNotificationRead(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.markNotificationRead(principal, id);
  }

  @Post('calendar')
  @RequirePermissions(PERMISSIONS.PERSONAL_CALENDAR_MANAGE)
  @Audit('student.calendar.add', 'StudentCalendarItem')
  addCalendarItem(@CurrentUser() principal: AuthPrincipal, @Body() dto: AddStudentCalendarItemDto) {
    return this.service.addCalendarItem(principal, dto.sourceId, dto.source);
  }

  @Delete('calendar/:id')
  @RequirePermissions(PERMISSIONS.PERSONAL_CALENDAR_MANAGE)
  @Audit('student.calendar.remove', 'StudentCalendarItem')
  removeCalendarItem(
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.service.removeCalendarItem(principal, id);
  }
}
