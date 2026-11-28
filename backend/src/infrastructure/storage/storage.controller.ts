import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Body,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PERMISSIONS } from '../../common/constants/permissions';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { LocalStorageService } from './local-storage.service';
import { StorageDownloadDto, StorageUploadDto } from './dto/storage.dto';

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

@ApiTags('storage')
@ApiBearerAuth()
@Controller('storage')
export class StorageController {
  constructor(private readonly storage: LocalStorageService) {}

  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  async upload(@Body() dto: StorageUploadDto, @CurrentUser() principal: AuthPrincipal) {
    const isSensitive = dto.folder !== 'public';
    if (
      isSensitive &&
      !principal.isPlatformAdmin &&
      !principal.permissions.has(PERMISSIONS.DOCUMENT_MANAGE)
    ) {
      throw new ForbiddenException('You cannot upload a private document');
    }

    const buffer = Buffer.from(dto.contentBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new BadRequestException('File must be between 1 byte and 4 MiB');
    }

    const result = await this.storage.upload(buffer, dto.filename, dto.mimeType, {
      folder: dto.folder,
      allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'],
      maxSizeBytes: MAX_UPLOAD_BYTES,
      isSensitive,
      ownerId: isSensitive ? principal.userId : undefined,
    });

    return {
      ...result,
      url: await this.storage.getSignedDownloadUrl(
        result.key,
        300,
        dto.folder === 'public' ? null : principal.userId,
      ),
    };
  }

  @Get('download')
  async download(
    @Query() query: StorageDownloadDto,
    @CurrentUser() principal: AuthPrincipal,
    @Res() response: Response,
  ): Promise<void> {
    if (query.userId && query.userId !== principal.userId) {
      throw new ForbiddenException('This file is not available to your account');
    }
    if (
      !this.storage.verifySignedDownloadUrl(query.key, query.exp, query.sig, query.userId ?? null)
    ) {
      throw new ForbiddenException('Download link is invalid or expired');
    }

    const { buffer, mimeType } = await this.storage.read(query.key);
    response.setHeader('Content-Type', mimeType);
    response.setHeader('Content-Length', buffer.length);
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    response.setHeader('Content-Disposition', 'attachment');
    response.end(buffer);
  }
}
