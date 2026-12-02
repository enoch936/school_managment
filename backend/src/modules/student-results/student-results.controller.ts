import { Controller, Get, Param, ParseUUIDPipe, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PERMISSIONS } from '../../common/constants/permissions';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { StudentResultsPdfService } from './student-results-pdf.service';
import { StudentResultsService } from './student-results.service';
import { TranscriptPdfQueryDto } from './dto/student-results.dto';

@ApiTags('student-portal-results')
@ApiBearerAuth()
@Controller('student-portal/results')
export class StudentResultsController {
  constructor(
    private readonly service: StudentResultsService,
    private readonly pdf: StudentResultsPdfService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  overview(@CurrentUser() principal: AuthPrincipal) {
    return this.service.getOverview(principal);
  }

  @Get('papers')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  papers(@CurrentUser() principal: AuthPrincipal) {
    return this.service.listPapers(principal);
  }

  @Get('papers/:attemptId')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  paper(
    @CurrentUser() principal: AuthPrincipal,
    @Param('attemptId', new ParseUUIDPipe()) attemptId: string,
  ) {
    return this.service.getPaper(principal, attemptId);
  }

  @Get('papers/:attemptId/pdf')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  async paperPdf(
    @CurrentUser() principal: AuthPrincipal,
    @Param('attemptId', new ParseUUIDPipe()) attemptId: string,
    @Res() response: Response,
  ) {
    const paper = await this.service.getPaperForPdf(principal, attemptId);
    const content = await this.pdf.markedPaper(paper);
    this.sendPdf(response, content, `marked-paper-${paper.attemptId}.pdf`);
  }

  @Get('report-card')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  async reportCard(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: TranscriptPdfQueryDto,
    @Res() response: Response,
  ) {
    const data = await this.service.getReportCardData(principal, query.academicYearId);
    const content = await this.pdf.reportCard(data);
    this.sendPdf(
      response,
      content,
      `report-card-${data.context.studentNumber}-${data.year.academicYearName.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`,
    );
  }

  @Get('transcript')
  @RequirePermissions(PERMISSIONS.GRADE_READ)
  async transcript(
    @CurrentUser() principal: AuthPrincipal,
    @Query() query: TranscriptPdfQueryDto,
    @Res() response: Response,
  ) {
    const data = await this.service.getTranscriptData(principal, query.academicYearId);
    const content = await this.pdf.transcript(data);
    this.sendPdf(
      response,
      content,
      `transcript-${data.context.studentNumber}-${data.authorization.referenceNumber}.pdf`,
    );
  }

  private sendPdf(response: Response, content: Buffer, filename: string): void {
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('Content-Length', content.length);
    response.send(content);
  }
}
