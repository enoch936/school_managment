import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  ConflictException,
  DomainException,
  NotFoundException,
} from '../../common/exceptions/domain.exception';
import { PaginationQueryDto, paginate } from '../../common/pagination/pagination.dto';
import {
  AssetQueryDto,
  CreateInventoryItemDto,
  CreatePurchaseRequestDto,
  CreateSchoolAssetDto,
  CreateStockMovementDto,
  InventoryQueryDto,
  PurchaseRequestQueryDto,
  UpdateInventoryItemDto,
  UpdateSchoolAssetDto,
} from './dto/inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertSchool(schoolId: string, organizationId: string): Promise<void> {
    const school = await this.prisma.school.findFirst({
      where: { id: schoolId, organizationId, deletedAt: null },
      select: { id: true },
    });
    if (!school) {
      throw new DomainException(
        'INVALID_SCHOOL',
        'The selected school does not belong to your organization',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private async organizationSchoolIds(organizationId: string): Promise<string[]> {
    const schools = await this.prisma.school.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true },
    });
    return schools.map((school) => school.id);
  }

  private async findItem(organizationId: string, id: string) {
    const item = await this.prisma.inventoryItem.findFirst({
      where: { id, schoolId: { in: await this.organizationSchoolIds(organizationId) } },
    });
    if (!item) throw new NotFoundException('Inventory item', id);
    return item;
  }

  private async findAsset(organizationId: string, id: string) {
    const asset = await this.prisma.schoolAsset.findFirst({
      where: { id, school: { organizationId } },
    });
    if (!asset) throw new NotFoundException('School asset', id);
    return asset;
  }

  private async findPurchaseRequest(organizationId: string, id: string) {
    const request = await this.prisma.purchaseRequest.findFirst({
      where: { id, school: { organizationId } },
    });
    if (!request) throw new NotFoundException('Purchase request', id);
    return request;
  }

  async createItem(organizationId: string, dto: CreateInventoryItemDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    if (dto.sku) {
      const duplicate = await this.prisma.inventoryItem.findFirst({
        where: { schoolId: dto.schoolId, sku: dto.sku },
        select: { id: true },
      });
      if (duplicate) throw new ConflictException('An inventory item with this SKU already exists');
    }
    return this.prisma.inventoryItem.create({
      data: {
        schoolId: dto.schoolId,
        name: dto.name,
        sku: dto.sku,
        category: dto.category,
        unit: dto.unit ?? 'pcs',
        quantity: dto.quantity ?? 0,
        reorderLevel: dto.reorderLevel ?? 0,
        unitCostMinor: dto.unitCostMinor ?? 0,
      },
    });
  }

  async findAllItems(organizationId: string, query: InventoryQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.InventoryItemWhereInput = {
      schoolId: { in: await this.organizationSchoolIds(organizationId) },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };

    if (query.lowStockOnly) {
      const items = await this.prisma.inventoryItem.findMany({
        where,
        orderBy: { name: 'asc' },
        take: 10000,
      });
      const lowStock = items.filter((item) => item.quantity <= item.reorderLevel);
      const pageItems = lowStock.slice(query.skip, query.skip + query.take);
      return paginate(pageItems, lowStock.length, query.page, query.pageSize);
    }

    const [items, total] = await Promise.all([
      this.prisma.inventoryItem.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { name: 'asc' },
      }),
      this.prisma.inventoryItem.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findItemById(organizationId: string, id: string) {
    return this.findItem(organizationId, id);
  }

  async updateItem(organizationId: string, id: string, dto: UpdateInventoryItemDto) {
    await this.findItem(organizationId, id);
    return this.prisma.inventoryItem.update({
      where: { id },
      data: {
        name: dto.name,
        category: dto.category,
        unit: dto.unit,
        reorderLevel: dto.reorderLevel,
        unitCostMinor: dto.unitCostMinor,
      },
    });
  }

  async deleteItem(organizationId: string, id: string) {
    await this.findItem(organizationId, id);
    return this.prisma.inventoryItem.delete({ where: { id } });
  }

  async recordMovement(
    organizationId: string,
    itemId: string,
    userId: string,
    dto: CreateStockMovementDto,
  ) {
    if (dto.quantity === 0) {
      throw new DomainException('INVALID_QUANTITY', 'Movement quantity cannot be zero');
    }
    if (dto.type !== 'ADJUSTMENT' && dto.quantity <= 0) {
      throw new DomainException(
        'INVALID_QUANTITY',
        'IN and OUT movements require a positive quantity',
      );
    }

    const schoolIds = await this.organizationSchoolIds(organizationId);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findFirst({
        where: {
          id: itemId,
          schoolId: { in: schoolIds },
        },
      });
      if (!item) throw new NotFoundException('Inventory item', itemId);

      const delta =
        dto.type === 'IN' ? dto.quantity : dto.type === 'OUT' ? -dto.quantity : dto.quantity;
      const updatedCount = await tx.inventoryItem.updateMany({
        where: {
          id: itemId,
          ...(delta < 0 ? { quantity: { gte: -delta } } : {}),
        },
        data: {
          quantity: delta < 0 ? { decrement: -delta } : { increment: delta },
        },
      });
      if (updatedCount.count === 0) {
        throw new DomainException(
          'INSUFFICIENT_STOCK',
          `Cannot remove ${dto.quantity} units when only ${item.quantity} are available`,
          HttpStatus.CONFLICT,
        );
      }

      const movement = await tx.stockMovement.create({
        data: {
          itemId,
          type: dto.type,
          quantity: dto.quantity,
          reason: dto.reason,
          actorId: userId,
        },
      });
      const updated = await tx.inventoryItem.findFirstOrThrow({ where: { id: itemId } });
      return { movement, item: updated };
    });
  }

  async listMovements(organizationId: string, itemId: string, query: PaginationQueryDto) {
    await this.findItem(organizationId, itemId);
    const where: Prisma.StockMovementWhereInput = { itemId };
    const [items, total] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.stockMovement.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async createAsset(organizationId: string, dto: CreateSchoolAssetDto) {
    await this.assertSchool(dto.schoolId, organizationId);
    const duplicate = await this.prisma.schoolAsset.findFirst({
      where: { schoolId: dto.schoolId, assetCode: dto.assetCode },
      select: { id: true },
    });
    if (duplicate) throw new ConflictException('An asset with this code already exists');

    if (dto.assignedToStaffId) {
      await this.assertStaffInSchool(dto.assignedToStaffId, dto.schoolId, organizationId);
    }

    return this.prisma.schoolAsset.create({
      data: {
        schoolId: dto.schoolId,
        assetCode: dto.assetCode,
        name: dto.name,
        category: dto.category,
        location: dto.location,
        purchaseDate: dto.purchaseDate ? new Date(dto.purchaseDate) : null,
        purchaseCostMinor: dto.purchaseCostMinor ?? 0,
        currentValueMinor: dto.currentValueMinor ?? dto.purchaseCostMinor ?? 0,
        assignedToStaffId: dto.assignedToStaffId,
        notes: dto.notes,
        status: 'IN_USE',
      },
    });
  }

  private async assertStaffInSchool(staffId: string, schoolId: string, organizationId: string) {
    const staff = await this.prisma.staff.findFirst({
      where: { id: staffId, schoolId, deletedAt: null, school: { organizationId } },
      select: { id: true },
    });
    if (!staff) {
      throw new DomainException(
        'INVALID_STAFF',
        'The selected staff member does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  async findAllAssets(organizationId: string, query: AssetQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.SchoolAssetWhereInput = {
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.schoolAsset.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { assetCode: 'asc' },
      }),
      this.prisma.schoolAsset.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findAssetById(organizationId: string, id: string) {
    return this.findAsset(organizationId, id);
  }

  async updateAsset(organizationId: string, id: string, dto: UpdateSchoolAssetDto) {
    const asset = await this.findAsset(organizationId, id);
    if (asset.status === 'DISPOSED') {
      throw new DomainException(
        'INVALID_ASSET_STATE',
        'A disposed asset cannot be modified',
        HttpStatus.CONFLICT,
      );
    }
    if (dto.assignedToStaffId) {
      await this.assertStaffInSchool(dto.assignedToStaffId, asset.schoolId, organizationId);
    }
    return this.prisma.schoolAsset.update({
      where: { id },
      data: {
        name: dto.name,
        location: dto.location,
        currentValueMinor: dto.currentValueMinor,
        assignedToStaffId: dto.assignedToStaffId,
        status: dto.status,
        notes: dto.notes,
      },
    });
  }

  async disposeAsset(organizationId: string, id: string) {
    const asset = await this.findAsset(organizationId, id);
    if (asset.status === 'DISPOSED') {
      throw new DomainException(
        'INVALID_ASSET_STATE',
        'Asset is already disposed',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.schoolAsset.update({
      where: { id },
      data: { status: 'DISPOSED', disposalDate: new Date(), assignedToStaffId: null },
    });
  }

  async createPurchaseRequest(
    organizationId: string,
    userId: string,
    dto: CreatePurchaseRequestDto,
  ) {
    await this.assertSchool(dto.schoolId, organizationId);
    return this.prisma.purchaseRequest.create({
      data: {
        schoolId: dto.schoolId,
        requestedById: userId,
        title: dto.title,
        description: dto.description,
        estimatedCostMinor: dto.estimatedCostMinor,
        status: 'PENDING',
      },
    });
  }

  async findAllPurchaseRequests(organizationId: string, query: PurchaseRequestQueryDto) {
    if (query.schoolId) await this.assertSchool(query.schoolId, organizationId);
    const where: Prisma.PurchaseRequestWhereInput = {
      school: { organizationId },
      ...(query.schoolId ? { schoolId: query.schoolId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.search ? { title: { contains: query.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.purchaseRequest.findMany({
        where,
        skip: query.skip,
        take: query.take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.purchaseRequest.count({ where }),
    ]);
    return paginate(items, total, query.page, query.pageSize);
  }

  async findPurchaseRequestById(organizationId: string, id: string) {
    return this.findPurchaseRequest(organizationId, id);
  }

  private async decidePurchaseRequest(
    organizationId: string,
    id: string,
    userId: string,
    status: 'APPROVED' | 'REJECTED',
  ) {
    const request = await this.findPurchaseRequest(organizationId, id);
    if (request.status !== 'PENDING') {
      throw new DomainException(
        'INVALID_PURCHASE_STATE',
        `Cannot ${status.toLowerCase()} a request in ${request.status} state`,
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.purchaseRequest.update({
      where: { id },
      data: {
        status,
        approvedById: status === 'APPROVED' ? userId : null,
        approvedAt: status === 'APPROVED' ? new Date() : null,
      },
    });
  }

  async approvePurchaseRequest(organizationId: string, id: string, userId: string) {
    return this.decidePurchaseRequest(organizationId, id, userId, 'APPROVED');
  }

  async rejectPurchaseRequest(organizationId: string, id: string, userId: string) {
    return this.decidePurchaseRequest(organizationId, id, userId, 'REJECTED');
  }
}
