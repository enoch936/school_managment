import { Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { Queue } from 'bullmq';
import Redis, { type RedisOptions } from 'ioredis';
import type { QueueName } from './queue.constants';

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private readonly queues = new Map<QueueName, Queue>();

  private connectionOptions(blocking = false): RedisOptions {
    const url = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    return {
      host: url.hostname,
      port: Number(url.port || 6379),
      username: url.username || undefined,
      password: url.password || undefined,
      db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) || 0 : 0,
      lazyConnect: true,
      maxRetriesPerRequest: blocking ? null : 2,
      retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
      ...(blocking ? {} : { enableOfflineQueue: false }),
    };
  }

  workerConnectionOptions(): RedisOptions {
    return this.connectionOptions(true);
  }

  private getQueue(name: QueueName): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, {
        connection: this.connectionOptions(),
        skipWaitingForReady: true,
        defaultJobOptions: {
          attempts: 2,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: true,
          removeOnFail: true,
        },
      });
      queue.on('error', (error: Error) => {
        this.logger.warn(`Queue ${name} error: ${error.message}`);
      });
      this.queues.set(name, queue);
    }
    return queue;
  }

  async isAvailable(): Promise<boolean> {
    const client = new Redis({ ...this.connectionOptions(), lazyConnect: false });
    client.on('error', () => undefined);
    try {
      await Promise.race([
        client.ping(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Redis timeout')), 1500),
        ),
      ]);
      return true;
    } catch (error) {
      this.logger.warn(
        `Redis is unavailable; background workers will not start: ${(error as Error).message}`,
      );
      return false;
    } finally {
      client.disconnect();
    }
  }

  async enqueue<T>(name: QueueName, jobId: string, data: T): Promise<string> {
    try {
      const queue = this.getQueue(name);
      const existing = await queue.getJob(jobId);
      if (existing) return existing.id ?? jobId;
      const job = await queue.add(name, data, { jobId });
      return job.id ?? jobId;
    } catch (error) {
      const message = (error as Error).message;
      this.logger.warn(`Could not enqueue ${name} job ${jobId}: ${message}`);
      throw new ServiceUnavailableException(`Background queue is unavailable: ${message}`);
    }
  }

  async remove(name: QueueName, jobId: string): Promise<void> {
    try {
      const job = await this.getQueue(name).getJob(jobId);
      if (job) await job.remove();
    } catch (error) {
      this.logger.warn(`Could not remove ${name} job ${jobId}: ${(error as Error).message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    for (const queue of this.queues.values()) {
      try {
        await queue.close();
      } catch (error) {
        this.logger.warn(`Failed to close queue: ${(error as Error).message}`);
      }
    }
    this.queues.clear();
  }
}
