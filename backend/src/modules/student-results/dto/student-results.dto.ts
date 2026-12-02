import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const ASSESSMENT_CATEGORIES = [
  'ASSIGNMENT',
  'QUIZ',
  'MIDTERM',
  'FINAL',
  'PRACTICAL',
] as const;

export type AssessmentCategory = (typeof ASSESSMENT_CATEGORIES)[number];

export class StudentResultsQueryDto {
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  termId?: string;
}

export class TranscriptPdfQueryDto {
  @IsOptional()
  @IsUUID()
  academicYearId?: string;
}

export class UpsertAssessmentWeightDto {
  @IsUUID()
  schoolId!: string;

  @IsOptional()
  @IsUUID()
  classId?: string;

  @IsUUID()
  subjectId!: string;

  @IsUUID()
  academicYearId!: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsIn([...ASSESSMENT_CATEGORIES])
  assessmentType!: AssessmentCategory;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weight!: number;
}

export class AdminWeightsQueryDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsUUID()
  termId?: string;

  @IsOptional()
  @IsUUID()
  classId?: string;

  @IsOptional()
  @IsUUID()
  subjectId?: string;
}

export class AdminPaperQueryDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsUUID()
  examId?: string;

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsIn(['ALL', 'PENDING', 'RELEASED'])
  releaseStatus?: 'ALL' | 'PENDING' | 'RELEASED';
}

export class UpdateExamReleaseSettingsDto {
  @IsOptional()
  @IsBoolean()
  showCorrectAnswers?: boolean;

  @IsOptional()
  @IsBoolean()
  showExplanations?: boolean;

  @IsOptional()
  @IsBoolean()
  markedPaperDownloadEnabled?: boolean;

  @IsOptional()
  @IsObject()
  markingRubric?: Record<string, unknown>;
}

export class GradeAnswerDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  awardedPoints?: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  feedback?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  teacherAnnotation?: string;
}

export class UpdateAttemptFeedbackDto {
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  feedback?: string;
}

export class CreateTranscriptAuthorizationDto {
  @IsUUID()
  studentId!: string;

  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class TranscriptAuthorizationQueryDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsOptional()
  @IsUUID()
  studentId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'REVOKED', 'EXPIRED', 'ALL'])
  status?: 'ACTIVE' | 'REVOKED' | 'EXPIRED' | 'ALL';
}

export class UpdateGradingScaleDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsArray()
  bands?: Array<{
    grade: string;
    minPercentage: number;
    maxPercentage: number;
    gpaValue?: number;
    description?: string;
  }>;
}
