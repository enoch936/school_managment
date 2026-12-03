import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { StudentPortalModule } from '../student-portal/student-portal.module';
import { SafeguardingCommunicationController } from './safeguarding-communication.controller';
import { StudentCommunicationController } from './student-communication.controller';
import { TeacherCommunicationController } from './teacher-communication.controller';
import { TeacherCommunicationService } from './teacher-communication.service';

@Module({
  imports: [NotificationsModule, StudentPortalModule],
  controllers: [
    StudentCommunicationController,
    TeacherCommunicationController,
    SafeguardingCommunicationController,
  ],
  providers: [TeacherCommunicationService],
  exports: [TeacherCommunicationService],
})
export class TeacherCommunicationModule {}
