import {
  CommunicationConsultationStatus,
  CommunicationMessageCategory,
  CommunicationReportReason,
  CommunicationReportStatus,
} from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBase64,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const AUDIO_MIME_TYPES = ['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4'] as const;
const DOCUMENT_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'] as const;

export const COMMUNICATION_MIME_TYPES = [...DOCUMENT_MIME_TYPES, ...AUDIO_MIME_TYPES];

export class CommunicationAttachmentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  key!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(4 * 1024 * 1024)
  sizeBytes!: number;

  @IsBoolean()
  @IsOptional()
  isVoice?: boolean;
}

export class CommunicationAttachmentUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;

  @IsIn(COMMUNICATION_MIME_TYPES)
  mimeType!: string;

  @IsBase64()
  contentBase64!: string;

  @IsBoolean()
  @IsOptional()
  isVoice?: boolean;
}

export class CommunicationQueryDto extends PaginationQueryDto {}

export class CreateDirectConversationDto {
  @IsUUID()
  teacherId!: string;

  @IsUUID()
  @IsOptional()
  subjectId?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  @IsOptional()
  initialMessage?: string;

  @IsEnum(CommunicationMessageCategory)
  @IsOptional()
  category?: CommunicationMessageCategory;
}

export class SendCommunicationMessageDto {
  @IsString()
  @MaxLength(5000)
  @IsOptional()
  body?: string;

  @IsEnum(CommunicationMessageCategory)
  @IsOptional()
  category?: CommunicationMessageCategory;

  @IsArray()
  @ArrayMaxSize(10)
  @IsOptional()
  attachments?: CommunicationAttachmentDto[];
}

export class CreateSubjectGroupDto {
  @IsUUID()
  subjectId!: string;

  @IsUUID()
  classId!: string;

  @IsUUID()
  @IsOptional()
  sectionId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  @IsOptional()
  title?: string;
}

export class CreateDiscussionSessionDto {
  @IsUUID()
  subjectId!: string;

  @IsUUID()
  classId!: string;

  @IsUUID()
  @IsOptional()
  sectionId?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(180)
  title!: string;

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  description?: string;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  endsAt!: string;
}

export class UpdateDiscussionSessionStatusDto {
  @IsIn(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED'])
  status!: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
}

export class CreateOfficeHourDto {
  @IsUUID()
  @IsOptional()
  subjectId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number;

  @IsString()
  @Matches(TIME_PATTERN, { message: 'startTime must use HH:mm' })
  startTime!: string;

  @IsString()
  @Matches(TIME_PATTERN, { message: 'endTime must use HH:mm' })
  endTime!: string;

  @IsIn(['IN_PERSON', 'ONLINE', 'HYBRID'])
  @IsOptional()
  mode?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  location?: string;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  notes?: string;

  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateOfficeHourDto extends CreateOfficeHourDto {}

export class CreateConsultationDto {
  @IsUUID()
  teacherId!: string;

  @IsUUID()
  @IsOptional()
  subjectId?: string;

  @IsDateString()
  scheduledAt!: string;

  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(120)
  @IsOptional()
  durationMinutes?: number;

  @IsIn(['IN_PERSON', 'ONLINE', 'HYBRID'])
  @IsOptional()
  mode?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  location?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  topic!: string;
}

export class RespondConsultationDto {
  @IsEnum(CommunicationConsultationStatus)
  status!: CommunicationConsultationStatus;

  @IsString()
  @MaxLength(1000)
  @IsOptional()
  responseNote?: string;

  @IsString()
  @MaxLength(200)
  @IsOptional()
  location?: string;
}

export class ReportCommunicationDto {
  @IsEnum(CommunicationReportReason)
  reason!: CommunicationReportReason;

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  details?: string;

  @IsBoolean()
  @IsOptional()
  blockUser?: boolean;
}

export class CommunicationReportQueryDto extends PaginationQueryDto {
  @IsEnum(CommunicationReportStatus)
  @IsOptional()
  status?: CommunicationReportStatus;
}

export class ReviewCommunicationReportDto {
  @IsEnum(CommunicationReportStatus)
  status!: CommunicationReportStatus;

  @IsString()
  @MaxLength(2000)
  @IsOptional()
  resolutionNote?: string;

  @IsUUID()
  @IsOptional()
  assignedToId?: string;

  @IsBoolean()
  @IsOptional()
  lockConversation?: boolean;
}
