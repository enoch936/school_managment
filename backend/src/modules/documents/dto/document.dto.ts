import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { DocumentType, SensitivityLevel } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const SAFE_STORAGE_KEY = /^[a-zA-Z0-9_-]{1,64}\/[a-zA-Z0-9._-]{1,255}$/;

export class CreateDocumentDto {
  @IsUUID()
  schoolId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsEnum(DocumentType)
  type!: DocumentType;

  @Matches(SAFE_STORAGE_KEY)
  storageKey!: string;

  @IsUUID()
  @IsOptional()
  studentId?: string;

  @IsUUID()
  @IsOptional()
  staffId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  mimeType?: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  sizeBytes?: number;

  @IsEnum(SensitivityLevel)
  @IsOptional()
  sensitivity?: SensitivityLevel;

  @IsDateString()
  @IsOptional()
  expiresAt?: string;
}

export class UpdateDocumentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @IsOptional()
  title?: string;

  @IsEnum(DocumentType)
  @IsOptional()
  type?: DocumentType;

  @Matches(SAFE_STORAGE_KEY)
  @IsOptional()
  storageKey?: string;

  @IsEnum(SensitivityLevel)
  @IsOptional()
  sensitivity?: SensitivityLevel;

  @IsDateString()
  @IsOptional()
  expiresAt?: string;
}

export class DocumentQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsUUID()
  @IsOptional()
  studentId?: string;

  @IsEnum(DocumentType)
  @IsOptional()
  type?: DocumentType;
}

export class CreateCertificateDto {
  @IsUUID()
  schoolId!: string;

  @IsUUID()
  studentId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  type!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsObject()
  payload!: Record<string, unknown>;

  @IsUUID()
  @IsOptional()
  templateId?: string;
}

export class CertificateQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsUUID()
  @IsOptional()
  studentId?: string;

  @IsIn(['DRAFT', 'ISSUED', 'REVOKED'])
  @IsOptional()
  status?: string;
}
