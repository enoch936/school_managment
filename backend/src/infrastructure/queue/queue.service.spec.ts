import { Test, TestingModule } from '@nestjs/testing';

jest.mock('bullmq', () => {
  const add = jest.fn().mockResolvedValue({ id: 'job-1' });
  const getJob = jest.fn().mockResolvedValue(undefined);
  const close = jest.fn().mockResolvedValue(undefined);
  const on = jest.fn();
  return {
    Queue: jest.fn().mockImplementation(() => ({ add, getJob, close, on })),
    __add: add,
    __getJob: getJob,
    __close: close,
  };
});

import { QueueService } from './queue.service';
import { IMPORT_QUEUE } from './queue.constants';

describe('QueueService', () => {
  let service: QueueService;
  const bullmq = jest.requireMock('bullmq') as {
    Queue: jest.Mock;
    __add: jest.Mock;
    __getJob: jest.Mock;
    __close: jest.Mock;
  };

  beforeEach(async () => {
    bullmq.Queue.mockClear();
    bullmq.__add.mockClear();
    bullmq.__getJob.mockClear();
    bullmq.__close.mockClear();
    const module: TestingModule = await Test.createTestingModule({
      providers: [QueueService],
    }).compile();
    service = module.get<QueueService>(QueueService);
  });

  it('creates the queue only on first use and enqueues with a stable job id', async () => {
    expect(bullmq.Queue).not.toHaveBeenCalled();

    await service.enqueue(IMPORT_QUEUE, 'job-1', { jobId: 'job-1' });
    await service.enqueue(IMPORT_QUEUE, 'job-2', { jobId: 'job-2' });

    expect(bullmq.Queue).toHaveBeenCalledTimes(1);
    expect(bullmq.__add).toHaveBeenCalledTimes(2);
    expect(bullmq.__add).toHaveBeenNthCalledWith(
      1,
      IMPORT_QUEUE,
      { jobId: 'job-1' },
      expect.objectContaining({ jobId: 'job-1' }),
    );
  });

  it('treats an existing job id as already enqueued', async () => {
    bullmq.__getJob.mockResolvedValue({ id: 'job-1' });

    const result = await service.enqueue(IMPORT_QUEUE, 'job-1', { jobId: 'job-1' });

    expect(result).toBe('job-1');
    expect(bullmq.__add).not.toHaveBeenCalled();
  });
});
