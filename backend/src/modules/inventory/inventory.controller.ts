import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActiveTenant, TenantContext } from '../../common/decorators/active-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { PaginationQueryDto } from '../../common/pagination/pagination.dto';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Audit } from '../audit/audit.decorator';
import { InventoryService } from './inventory.service';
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

@ApiTags('inventory')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Post('items')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.item.create', 'InventoryItem')
  createItem(@ActiveTenant() tenant: TenantContext, @Body() dto: CreateInventoryItemDto) {
    return this.inventoryService.createItem(tenant.organizationId, dto);
  }

  @Get('items')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findAllItems(@ActiveTenant() tenant: TenantContext, @Query() query: InventoryQueryDto) {
    return this.inventoryService.findAllItems(tenant.organizationId, query);
  }

  @Get('items/low-stock')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  lowStock(@ActiveTenant() tenant: TenantContext, @Query() query: InventoryQueryDto) {
    return this.inventoryService.findAllItems(
      tenant.organizationId,
      Object.assign(new InventoryQueryDto(), query, { lowStockOnly: true }),
    );
  }

  @Get('items/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findItem(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventoryService.findItemById(tenant.organizationId, id);
  }

  @Patch('items/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.item.update', 'InventoryItem')
  updateItem(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateInventoryItemDto,
  ) {
    return this.inventoryService.updateItem(tenant.organizationId, id, dto);
  }

  @Delete('items/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.item.delete', 'InventoryItem')
  deleteItem(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventoryService.deleteItem(tenant.organizationId, id);
  }

  @Post('items/:id/movements')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.movement.create', 'StockMovement')
  recordMovement(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateStockMovementDto,
  ) {
    return this.inventoryService.recordMovement(tenant.organizationId, id, principal.userId, dto);
  }

  @Get('items/:id/movements')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  listMovements(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.inventoryService.listMovements(tenant.organizationId, id, query);
  }

  @Post('assets')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.asset.create', 'SchoolAsset')
  createAsset(@ActiveTenant() tenant: TenantContext, @Body() dto: CreateSchoolAssetDto) {
    return this.inventoryService.createAsset(tenant.organizationId, dto);
  }

  @Get('assets')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findAllAssets(@ActiveTenant() tenant: TenantContext, @Query() query: AssetQueryDto) {
    return this.inventoryService.findAllAssets(tenant.organizationId, query);
  }

  @Get('assets/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findAsset(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.inventoryService.findAssetById(tenant.organizationId, id);
  }

  @Patch('assets/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.asset.update', 'SchoolAsset')
  updateAsset(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSchoolAssetDto,
  ) {
    return this.inventoryService.updateAsset(tenant.organizationId, id, dto);
  }

  @Post('assets/:id/dispose')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.asset.dispose', 'SchoolAsset')
  disposeAsset(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.inventoryService.disposeAsset(tenant.organizationId, id);
  }

  @Post('purchase-requests')
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.purchase.create', 'PurchaseRequest')
  createPurchase(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreatePurchaseRequestDto,
  ) {
    return this.inventoryService.createPurchaseRequest(
      tenant.organizationId,
      principal.userId,
      dto,
    );
  }

  @Get('purchase-requests')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findAllPurchases(@ActiveTenant() tenant: TenantContext, @Query() query: PurchaseRequestQueryDto) {
    return this.inventoryService.findAllPurchaseRequests(tenant.organizationId, query);
  }

  @Get('purchase-requests/:id')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  findPurchase(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.inventoryService.findPurchaseRequestById(tenant.organizationId, id);
  }

  @Post('purchase-requests/:id/approve')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.purchase.approve', 'PurchaseRequest')
  approvePurchase(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.inventoryService.approvePurchaseRequest(
      tenant.organizationId,
      id,
      principal.userId,
    );
  }

  @Post('purchase-requests/:id/reject')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.INVENTORY_MANAGE)
  @Audit('inventory.purchase.reject', 'PurchaseRequest')
  rejectPurchase(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.inventoryService.rejectPurchaseRequest(tenant.organizationId, id, principal.userId);
  }
}
