import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActiveTenant, TenantContext } from '../../common/decorators/active-tenant.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import { Audit } from '../audit/audit.decorator';
import { DocumentsService } from './documents.service';
import {
  CertificateQueryDto,
  CreateCertificateDto,
  CreateDocumentDto,
  DocumentQueryDto,
  UpdateDocumentDto,
} from './dto/document.dto';

@ApiTags('documents')
@ApiBearerAuth()
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post('certificates')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('certificate.create', 'Certificate')
  createCertificate(@ActiveTenant() tenant: TenantContext, @Body() dto: CreateCertificateDto) {
    return this.documentsService.createCertificate(tenant.organizationId, dto);
  }

  @Get('certificates')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  listCertificates(@ActiveTenant() tenant: TenantContext, @Query() query: CertificateQueryDto) {
    return this.documentsService.findAllCertificates(tenant.organizationId, query);
  }

  @Get('certificates/:id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  getCertificate(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.documentsService.findCertificateById(tenant.organizationId, id);
  }

  @Post('certificates/:id/issue')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('certificate.issue', 'Certificate')
  issueCertificate(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.documentsService.issue(tenant.organizationId, id, principal.userId);
  }

  @Post('certificates/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('certificate.revoke', 'Certificate')
  revokeCertificate(
    @ActiveTenant() tenant: TenantContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.documentsService.revoke(tenant.organizationId, id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('document.create', 'Document')
  create(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Body() dto: CreateDocumentDto,
  ) {
    return this.documentsService.create(tenant.organizationId, principal.userId, dto);
  }

  @Get()
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  findAll(@ActiveTenant() tenant: TenantContext, @Query() query: DocumentQueryDto) {
    return this.documentsService.findAll(tenant.organizationId, query);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  findOne(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.documentsService.findOne(tenant.organizationId, id);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('document.update', 'Document')
  update(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.documentsService.update(tenant.organizationId, principal.userId, id, dto);
  }

  @Post(':id/signed-url')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.DOCUMENT_READ)
  @Audit('document.signed-url', 'Document')
  signedUrl(
    @ActiveTenant() tenant: TenantContext,
    @CurrentUser() principal: AuthPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.documentsService.signedDownloadUrl(tenant.organizationId, id, principal.userId);
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.DOCUMENT_MANAGE)
  @Audit('document.delete', 'Document')
  softDelete(@ActiveTenant() tenant: TenantContext, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.documentsService.softDelete(tenant.organizationId, id);
  }
}
