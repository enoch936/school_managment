import { Module } from '@nestjs/common';
import { QueueBootstrap } from './queue.bootstrap';
import { QueueService } from './queue.service';
import { ExportReportProcessor } from './processors/export-report.processor';
import { ImportStudentsProcessor } from './processors/import-students.processor';

@Module({
  providers: [QueueService, ImportStudentsProcessor, ExportReportProcessor, QueueBootstrap],
  exports: [QueueService],
})
export class QueueModule {}
