import { Module } from '@nestjs/common';
import { StudentContextService } from './student-context.service';
import { StudentPortalController } from './student-portal.controller';
import { StudentPortalService } from './student-portal.service';

@Module({
  controllers: [StudentPortalController],
  providers: [StudentPortalService, StudentContextService],
  exports: [StudentPortalService, StudentContextService],
})
export class StudentPortalModule {}
