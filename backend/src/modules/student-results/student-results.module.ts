import { Module } from '@nestjs/common';
import { StudentPortalModule } from '../student-portal/student-portal.module';
import { StudentResultsAdminController } from './student-results-admin.controller';
import { StudentResultsController } from './student-results.controller';
import { StudentResultsPdfService } from './student-results-pdf.service';
import { StudentResultsService } from './student-results.service';

@Module({
  imports: [StudentPortalModule],
  controllers: [StudentResultsController, StudentResultsAdminController],
  providers: [StudentResultsService, StudentResultsPdfService],
  exports: [StudentResultsService, StudentResultsPdfService],
})
export class StudentResultsModule {}
