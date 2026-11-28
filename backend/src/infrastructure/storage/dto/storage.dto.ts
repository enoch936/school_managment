import { IsBase64, IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class StorageUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  filename!: string;

  @IsIn(['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
  mimeType!: string;

  @IsBase64()
  contentBase64!: string;

  @IsIn(['public', 'private', 'students', 'staff', 'documents'])
  folder!: string;
}

export class StorageDownloadDto {
  @IsString()
  @MaxLength(512)
  key!: string;

  @Type(() => Number)
  @IsInt()
  exp!: number;

  @IsString()
  @MaxLength(128)
  sig!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  userId?: string;
}
