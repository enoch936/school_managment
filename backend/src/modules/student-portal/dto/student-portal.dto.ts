import {
  AppealResultType,
  AppealStatus,
  ServiceRequestCategory,
  ServiceRequestStatus,
} from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SubmitOwnAssignmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10000)
  content!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  attachments?: string[];
}

export class CreateServiceRequestDto {
  @IsEnum(ServiceRequestCategory)
  category!: ServiceRequestCategory;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  subject!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @IsOptional()
  @IsIn(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
  priority?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  attachments?: string[];
}

export class CreateAppealDto {
  @IsEnum(AppealResultType)
  resultType!: AppealResultType;

  @IsOptional()
  @IsUUID()
  resultId?: string;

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
  @ArrayMaxSize(20)
  @IsString({ each: true })
  attachments?: string[];
}

export class ReviewServiceRequestDto {
  @IsEnum(ServiceRequestStatus)
  status!: ServiceRequestStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reviewNote?: string;
}

export class ReviewAppealDto {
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
}

export class SendTeacherMessageDto {
  @IsUUID()
  teacherId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  subject!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;
}
