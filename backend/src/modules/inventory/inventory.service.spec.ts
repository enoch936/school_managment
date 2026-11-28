import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { InventoryService } from './inventory.service';

describe('InventoryService', () => {
  let service: InventoryService;
  let prisma: Record<string, any>;

  beforeEach(async () => {
    prisma = {
      school: {
        findFirst: jest.fn().mockResolvedValue({ id: 'sch-1' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'sch-1' }]),
      },
      staff: { findFirst: jest.fn().mockResolvedValue({ id: 'staff-1' }) },
      inventoryItem: {
        findFirst: jest.fn().mockResolvedValue({ id: 'item-1', schoolId: 'sch-1', quantity: 5 }),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      stockMovement: {
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
      schoolAsset: {
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
      },
      purchaseRequest: {
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [InventoryService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get<InventoryService>(InventoryService);
  });

  it('rejects an OUT movement that would create negative stock', async () => {
    const tx = {
      inventoryItem: {
        findFirst: jest.fn().mockResolvedValue({ id: 'item-1', schoolId: 'sch-1', quantity: 5 }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      stockMovement: { create: jest.fn() },
    };
    prisma.$transaction.mockImplementation((callback: any) => callback(tx));

    await expect(
      service.recordMovement('org-1', 'item-1', 'user-1', {
        type: 'OUT',
        quantity: 8,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' });
    expect(tx.stockMovement.create).not.toHaveBeenCalled();
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ quantity: { gte: 8 } }),
        data: { quantity: { decrement: 8 } },
      }),
    );
  });

  it('updates quantity and persists an IN movement atomically', async () => {
    const tx = {
      inventoryItem: {
        findFirst: jest.fn().mockResolvedValue({ id: 'item-1', schoolId: 'sch-1', quantity: 5 }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findFirstOrThrow: jest.fn().mockResolvedValue({ id: 'item-1', quantity: 8 }),
      },
      stockMovement: { create: jest.fn().mockResolvedValue({ id: 'mov-1' }) },
    };
    prisma.$transaction.mockImplementation((callback: any) => callback(tx));

    const result = await service.recordMovement('org-1', 'item-1', 'user-1', {
      type: 'IN',
      quantity: 3,
      reason: 'restock',
    });

    expect(result.item.quantity).toBe(8);
    expect(tx.inventoryItem.updateMany).toHaveBeenCalledWith({
      where: { id: 'item-1' },
      data: { quantity: { increment: 3 } },
    });
    expect(tx.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'IN', quantity: 3, actorId: 'user-1' }),
      }),
    );
  });

  it('does not allow purchase requests to be approved twice', async () => {
    prisma.purchaseRequest.findFirst.mockResolvedValue({ id: 'pr-1', status: 'APPROVED' });

    await expect(service.approvePurchaseRequest('org-1', 'pr-1', 'user-1')).rejects.toMatchObject({
      code: 'INVALID_PURCHASE_STATE',
    });
  });

  it('only reads assets from the active organization', async () => {
    await expect(service.findAssetById('org-2', 'asset-1')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    expect(prisma.schoolAsset.findFirst).toHaveBeenCalledWith({
      where: { id: 'asset-1', school: { organizationId: 'org-2' } },
    });
  });
});
