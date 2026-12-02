import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { StudentCalendarSource } from '@prisma/client';

export const STUDENT_SCHEDULE_VIEWS = ['day', 'week', 'month', 'exam-week'] as const;
export type StudentScheduleView = (typeof STUDENT_SCHEDULE_VIEWS)[number];

export class StudentScheduleQueryDto {
  @IsOptional()
  @IsEnum(STUDENT_SCHEDULE_VIEWS)
  view?: StudentScheduleView = 'day';

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  rotationWeek?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9_-]+$/)
  variant?: string;
}

export class StudentScheduleExportDto extends StudentScheduleQueryDto {
  @IsOptional()
  @IsEnum(['csv', 'ics'])
  format?: 'csv' | 'ics' = 'csv';
}

export class AddStudentCalendarItemDto {
  @IsEnum(StudentCalendarSource)
  source!: StudentCalendarSource;

  @IsString()
  @MaxLength(64)
  sourceId!: string;

  @Transform(({ value }) => value === true || value === 'true')
  @IsOptional()
  overwrite?: boolean = false;
}
