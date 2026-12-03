import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { AppealReviewsController } from './appeal-reviews.controller';
import { StudentAppealsController } from './student-appeals.controller';
import { StudentAppealsService } from './student-appeals.service';
import { StudentContextService } from './student-context.service';
import { StudentPortalController } from './student-portal.controller';
import { StudentPortalService } from './student-portal.service';

@Module({
  imports: [NotificationsModule],
  controllers: [StudentPortalController, StudentAppealsController, AppealReviewsController],
  providers: [StudentPortalService, StudentAppealsService, StudentContextService],
  exports: [StudentPortalService, StudentAppealsService, StudentContextService],
})
export class StudentPortalModule {}
