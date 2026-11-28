import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import type { AppConfig } from '../../config/configuration';
import { EXPORT_QUEUE, IMPORT_QUEUE } from './queue.constants';
import { QueueService } from './queue.service';
import { ExportReportProcessor } from './processors/export-report.processor';
import { ImportStudentsProcessor } from './processors/import-students.processor';

@Injectable()
export class QueueBootstrap implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(QueueBootstrap.name);
  private readonly workers: Worker[] = [];

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly queueService: QueueService,
    private readonly importProcessor: ImportStudentsProcessor,
    private readonly exportProcessor: ExportReportProcessor,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.get('QUEUE_WORKERS_ENABLED', { infer: true })) {
      this.logger.warn('Queue workers are disabled by configuration');
      return;
    }
    if (!(await this.queueService.isAvailable())) return;

    const concurrency = this.config.get('QUEUE_CONCURRENCY', { infer: true });
    const connection = this.queueService.workerConnectionOptions();

    const importWorker = new Worker(
      IMPORT_QUEUE,
      async (job) => this.importProcessor.process(job as never),
      { connection, concurrency },
    );
    const exportWorker = new Worker(
      EXPORT_QUEUE,
      async (job) => this.exportProcessor.process(job as never),
      { connection, concurrency },
    );

    for (const worker of [importWorker, exportWorker]) {
      worker.on('error', (error: Error) => {
        this.logger.warn(`Queue worker error: ${error.message}`);
      });
      worker.on('failed', (job, error) => {
        this.logger.warn(`Job ${job?.id ?? 'unknown'} failed: ${error.message}`);
      });
      this.workers.push(worker);
    }
    this.logger.log(`Started ${this.workers.length} background queue workers`);
  }

  async onModuleDestroy(): Promise<void> {
    for (const worker of this.workers) {
      try {
        await worker.close();
      } catch (error) {
        this.logger.warn(`Failed to close worker: ${(error as Error).message}`);
      }
    }
    this.workers.length = 0;
  }
}
