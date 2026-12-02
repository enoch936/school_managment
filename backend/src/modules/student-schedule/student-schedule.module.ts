import { Module } from '@nestjs/common';
import { StudentPortalModule } from '../student-portal/student-portal.module';
import { StudentScheduleController } from './student-schedule.controller';
import { StudentScheduleService } from './student-schedule.service';

@Module({
  imports: [StudentPortalModule],
  controllers: [StudentScheduleController],
  providers: [StudentScheduleService],
  exports: [StudentScheduleService],
})
export class StudentScheduleModule {}
