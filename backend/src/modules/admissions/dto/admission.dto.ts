import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Gender } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const ADMISSION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'INTERVIEW',
  'OFFERED',
  'WAITLISTED',
  'ACCEPTED',
  'REJECTED',
] as const;

export const CHECKLIST_STATUSES = ['PENDING', 'IN_PROGRESS', 'VERIFIED', 'REJECTED'] as const;

export class CreateAdmissionApplicationDto {
  @IsUUID()
  schoolId!: string;

  @IsUUID()
  @IsOptional()
  academicYearId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  applicationNumber!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  firstName!: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  middleName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  lastName!: string;

  @IsEmail()
  email!: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  phone?: string;

  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @IsEnum(Gender)
  gender!: Gender;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  previousSchool?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  applyingGrade!: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  source?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateAdmissionApplicationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @IsOptional()
  firstName?: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  middleName?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @IsOptional()
  lastName?: string;

  @IsEmail()
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  phone?: string;

  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @IsEnum(Gender)
  @IsOptional()
  gender?: Gender;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  previousSchool?: string;

  @IsString()
  @IsOptional()
  @MaxLength(40)
  applyingGrade?: string;

  @IsUUID()
  @IsOptional()
  academicYearId?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class AdmissionQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsIn(ADMISSION_STATUSES)
  @IsOptional()
  status?: string;
}

export class ReviewAdmissionDto {
  @IsIn(['UNDER_REVIEW', 'INTERVIEW', 'OFFERED', 'WAITLISTED', 'ACCEPTED', 'REJECTED'])
  status!: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreateChecklistItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  required?: boolean;
}

export class UpdateChecklistItemDto {
  @IsString()
  @IsOptional()
  @MaxLength(200)
  title?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsBoolean()
  @IsOptional()
  required?: boolean;

  @IsIn(CHECKLIST_STATUSES)
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class VerifyChecklistItemDto {
  @IsString()
  @IsOptional()
  notes?: string;
}

export class ChecklistQueryDto extends PaginationQueryDto {
  @IsIn(CHECKLIST_STATUSES)
  @IsOptional()
  status?: string;
}
