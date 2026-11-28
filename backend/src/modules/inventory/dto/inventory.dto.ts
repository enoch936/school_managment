import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const MOVEMENT_TYPES = ['IN', 'OUT', 'ADJUSTMENT'] as const;
export const ASSET_STATUSES = ['IN_USE', 'IN_STORAGE', 'MAINTENANCE', 'DISPOSED'] as const;
export const PURCHASE_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;

export class CreateInventoryItemDto {
  @IsUUID()
  schoolId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  sku?: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  category?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  unit?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  quantity?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  reorderLevel?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  unitCostMinor?: number;
}

export class UpdateInventoryItemDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  category?: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  unit?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  reorderLevel?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  unitCostMinor?: number;
}

export class InventoryQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsBoolean()
  @IsOptional()
  lowStockOnly?: boolean;
}

export class CreateStockMovementDto {
  @IsIn(MOVEMENT_TYPES)
  type!: string;

  @IsInt()
  @Type(() => Number)
  quantity!: number;

  @IsString()
  @IsOptional()
  @MaxLength(300)
  reason?: string;
}

export class CreateSchoolAssetDto {
  @IsUUID()
  schoolId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  assetCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(80)
  category?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  location?: string;

  @IsString()
  @IsOptional()
  purchaseDate?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  purchaseCostMinor?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  currentValueMinor?: number;

  @IsUUID()
  @IsOptional()
  assignedToStaffId?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateSchoolAssetDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  name?: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  location?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  currentValueMinor?: number;

  @IsUUID()
  @IsOptional()
  assignedToStaffId?: string;

  @IsIn(ASSET_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AssetQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsIn(ASSET_STATUSES)
  @IsOptional()
  status?: string;
}

export class CreatePurchaseRequestDto {
  @IsUUID()
  schoolId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  estimatedCostMinor!: number;
}

export class PurchaseRequestQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsIn(PURCHASE_STATUSES)
  @IsOptional()
  status?: string;
}
