import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsUUID, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const JOB_STATUSES = ['QUEUED', 'RUNNING', 'COMPLETED', 'FAILED'] as const;
const SAFE_FILE_KEY = /^[a-zA-Z0-9_-]{1,64}\/[a-zA-Z0-9._-]{1,255}$/;

export class CreateImportJobDto {
  @IsUUID()
  schoolId!: string;

  @IsIn(['STUDENT', 'STUDENTS'])
  entityType!: string;

  @Matches(SAFE_FILE_KEY)
  fileKey!: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  totalRows?: number;
}

export class CreateExportJobDto {
  @IsIn(['STUDENT_REPORT', 'REPORT'])
  entityType!: string;

  @IsIn(['csv', 'json'])
  format!: string;

  @IsObject()
  @IsOptional()
  filters?: Record<string, unknown>;
}

export class JobQueryDto extends PaginationQueryDto {
  @IsIn(JOB_STATUSES)
  @IsOptional()
  status?: string;
}
