import { AppealCategory, AppealResultType, AppealStatus, AppealTargetOffice } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBase64,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const APPEAL_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export class AppealAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsIn(APPEAL_ATTACHMENT_MIME_TYPES)
  mimeType!: (typeof APPEAL_ATTACHMENT_MIME_TYPES)[number];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4 * 1024 * 1024)
  sizeBytes!: number;
}

export class CreateAppealDto {
  @IsEnum(AppealCategory)
  category!: AppealCategory;

  @IsEnum(AppealTargetOffice)
  targetOffice!: AppealTargetOffice;

  @IsEnum(AppealResultType)
  resultType!: AppealResultType;

  @IsOptional()
  @IsUUID()
  resultId?: string;

  @IsOptional()
  @IsUUID()
  questionId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  resultTitle!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  originalResult?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  requestedOutcome!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  reason!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => AppealAttachmentDto)
  attachments?: AppealAttachmentDto[];

  @IsOptional()
  @IsBoolean()
  saveAsDraft?: boolean;
}

export class UpdateAppealDraftDto {
  @IsOptional()
  @IsEnum(AppealCategory)
  category?: AppealCategory;

  @IsOptional()
  @IsEnum(AppealTargetOffice)
  targetOffice?: AppealTargetOffice;

  @IsOptional()
  @IsEnum(AppealResultType)
  resultType?: AppealResultType;

  @IsOptional()
  @IsUUID()
  resultId?: string;

  @IsOptional()
  @IsUUID()
  questionId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  resultTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  originalResult?: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(180)
  requestedOutcome?: string;

  @IsOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  reason?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => AppealAttachmentDto)
  attachments?: AppealAttachmentDto[];
}

export class AppealMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => AppealAttachmentDto)
  attachments?: AppealAttachmentDto[];

  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}

export class AppealAttachmentUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;

  @IsIn(APPEAL_ATTACHMENT_MIME_TYPES)
  mimeType!: (typeof APPEAL_ATTACHMENT_MIME_TYPES)[number];

  @IsBase64()
  contentBase64!: string;
}

export class ReviewAppealTransitionDto {
  @IsEnum(AppealStatus)
  status!: AppealStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reviewNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  decisionNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  revisedResult?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  revisedScore?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  revisionReason?: string;

  @IsOptional()
  @IsUUID()
  assignedReviewerId?: string;
}

export class AppealReviewQueueQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AppealStatus)
  status?: AppealStatus;

  @IsOptional()
  @IsEnum(AppealCategory)
  category?: AppealCategory;

  @IsOptional()
  @IsIn(['true', 'false'])
  assignedToMe?: 'true' | 'false';
}
