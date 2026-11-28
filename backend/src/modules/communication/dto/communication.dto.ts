import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.dto';

export const ANNOUNCEMENT_AUDIENCES = ['ALL', 'CLASS', 'ROLE', 'STUDENT'] as const;

export class CreateAnnouncementDto {
  @IsUUID()
  schoolId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @IsString()
  @IsNotEmpty()
  body!: string;

  @IsIn(ANNOUNCEMENT_AUDIENCES)
  audience!: string;

  @IsUUID()
  @IsOptional()
  classId?: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  targetId?: string;
}

export class AnnouncementQueryDto extends PaginationQueryDto {
  @IsUUID()
  @IsOptional()
  schoolId?: string;

  @IsIn(ANNOUNCEMENT_AUDIENCES)
  @IsOptional()
  audience?: string;

  @IsBoolean()
  @IsOptional()
  publishedOnly?: boolean;
}

export class SendMessageDto {
  @IsUUID()
  recipientId!: string;

  @IsString()
  @IsOptional()
  @MaxLength(200)
  subject?: string;

  @IsString()
  @IsNotEmpty()
  body!: string;

  @IsObject()
  @IsOptional()
  attachments?: Record<string, unknown>;
}

export class MessageQueryDto extends PaginationQueryDto {
  @IsIn(['INBOX', 'SENT'])
  @IsOptional()
  box?: string;
}

export class NotificationQueryDto extends PaginationQueryDto {
  @IsBoolean()
  @IsOptional()
  unreadOnly?: boolean;
}
