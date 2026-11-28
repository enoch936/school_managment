import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export class CreatePayslipDto {
  @IsUUID()
  staffId!: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  basicMinor!: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  allowancesMinor?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  deductionsMinor?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreatePayrollRunDto {
  @IsUUID()
  schoolId!: string;

  @IsDateString()
  periodStart!: string;

  @IsDateString()
  periodEnd!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePayslipDto)
  payslips!: CreatePayslipDto[];
}

export class UpdatePayslipDto {
  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  basicMinor?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  allowancesMinor?: number;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  @IsOptional()
  deductionsMinor?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class PayrollQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsIn(['DRAFT', 'APPROVED', 'PAID'])
  @IsOptional()
  status?: string;
}

export class PayslipQueryDto extends PaginationQueryDto {
  @IsString()
  @IsOptional()
  @MaxLength(40)
  status?: string;
}
