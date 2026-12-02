import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import PDFDocument from 'pdfkit';
import type { StudentContext } from '../student-portal/student-context.service';
import type {
  GradingScaleView,
  MarkedPaperView,
  SubjectResultView,
  YearResultView,
} from './student-results.service';

interface ReportCardInput {
  context: StudentContext;
  year: YearResultView;
  scale: GradingScaleView;
}

interface TranscriptInput {
  context: StudentContext;
  years: YearResultView[];
  scale: GradingScaleView;
  authorization: {
    referenceNumber: string;
    authorizedAt: Date;
    expiresAt: Date | null;
  };
}

@Injectable()
export class StudentResultsPdfService {
  private date(value: Date | null | undefined): string {
    return value ? value.toISOString().slice(0, 10) : '-';
  }

  private json(value: Prisma.JsonValue | undefined): string {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    try {
      return JSON.stringify(value);
    } catch {
      return '-';
    }
  }

  private title(doc: PDFKit.PDFDocument, title: string, subtitle: string): void {
    doc.font('Helvetica-Bold').fontSize(18).text(title, { align: 'center' });
    doc.font('Helvetica').fontSize(10).fillColor('#555555').text(subtitle, { align: 'center' });
    doc.moveDown(0.8);
    doc.fillColor('#000000');
  }

  private ensureSpace(doc: PDFKit.PDFDocument, needed: number): void {
    if (doc.y + needed > doc.page.height - 50) {
      doc.addPage();
    }
  }

  private section(doc: PDFKit.PDFDocument, label: string, value: string): void {
    this.ensureSpace(doc, 24);
    doc.font('Helvetica-Bold').fontSize(10).text(`${label}: `, { continued: true });
    doc.font('Helvetica').text(value);
  }

  private subjectTable(doc: PDFKit.PDFDocument, subjects: SubjectResultView[]): void {
    this.ensureSpace(doc, 40);
    doc.font('Helvetica-Bold').fontSize(10);
    const widths = [210, 55, 55, 55, 65];
    const headers = ['Subject', 'Credits', 'Percent', 'Grade', 'GPA'];
    const startX = doc.x;
    let x = startX;
    headers.forEach((header, index) => {
      doc.text(header, x, doc.y, { width: widths[index], continued: index < headers.length - 1 });
      x += widths[index];
    });
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(9);
    subjects.forEach((subject) => {
      this.ensureSpace(doc, 20);
      const rowY = doc.y;
      x = startX;
      const values = [
        `${subject.subject}${subject.subjectCode ? ` (${subject.subjectCode})` : ''}`,
        String(subject.creditHours),
        `${subject.percentage}%`,
        subject.letterGrade,
        subject.gpa.toFixed(2),
      ];
      values.forEach((value, index) => {
        doc.text(value, x, rowY, { width: widths[index] - 4, ellipsis: true });
        x += widths[index];
      });
      doc.y = rowY + 15;
    });
    doc.moveDown(0.5);
  }

  private categoryTable(doc: PDFKit.PDFDocument, subjects: SubjectResultView[]): void {
    subjects.forEach((subject) => {
      if (!subject.categories.length) return;
      this.ensureSpace(doc, 50);
      doc.font('Helvetica-Bold').fontSize(10).text(subject.subject);
      doc.font('Helvetica').fontSize(8).fillColor('#555555');
      subject.categories.forEach((category) => {
        doc.text(
          `${category.category}: ${category.percentage}% × ${category.weight} weight = ${category.contribution}% contribution (${category.count} assessment${category.count === 1 ? '' : 's'})`,
        );
      });
      doc.fillColor('#000000');
      doc.moveDown(0.3);
    });
  }

  private assessmentTable(doc: PDFKit.PDFDocument, subjects: SubjectResultView[]): void {
    const assessments = subjects.flatMap((subject) =>
      subject.assessments.map((assessment) => ({ subject: subject.subject, ...assessment })),
    );
    if (!assessments.length) return;
    this.ensureSpace(doc, 40);
    doc.font('Helvetica-Bold').fontSize(10).text('Transparent mark breakdown');
    doc.font('Helvetica').fontSize(8);
    assessments.forEach((assessment) => {
      this.ensureSpace(doc, 24);
      doc.text(
        `${assessment.subject} · ${assessment.title} · ${assessment.category} · ${assessment.score}/${assessment.maxScore} (${assessment.percentage}%) · weight ${assessment.weight} · contributes ${assessment.weightedContribution}%`,
      );
    });
    doc.moveDown(0.5);
  }

  private footer(doc: PDFKit.PDFDocument, note: string): void {
    const range = doc.bufferedPageRange();
    for (let index = range.start; index < range.start + range.count; index += 1) {
      doc.switchToPage(index);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#777777')
        .text(note, 50, doc.page.height - 35, {
          align: 'center',
          width: doc.page.width - 100,
        });
    }
  }

  private async toBuffer(build: (doc: PDFKit.PDFDocument) => void): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      build(doc);
      doc.end();
    });
  }

  async reportCard(input: ReportCardInput): Promise<Buffer> {
    const { context, year, scale } = input;
    return this.toBuffer((doc) => {
      this.title(
        doc,
        `${context.schoolName} - Report Card`,
        `${year.academicYearName} · ${year.className ?? 'Class'}${year.section ? ` ${year.section}` : ''}`,
      );
      this.section(doc, 'Student', context.studentName);
      this.section(doc, 'Student number', context.studentNumber);
      this.section(doc, 'Grade level', year.gradeLevel ?? '-');
      this.section(
        doc,
        'Overall',
        `${year.percentage}% · ${year.letterGrade} (${year.gradeDescription})`,
      );
      this.section(
        doc,
        'GPA',
        `${year.gpa.toFixed(2)} / ${Math.max(...scale.bands.map((band) => Number(band.gpaValue ?? 0)), 4).toFixed(1)}`,
      );
      this.section(doc, 'Credits', String(year.credits));
      doc.moveDown(0.6);
      doc.font('Helvetica-Bold').fontSize(12).text('Subject results');
      this.subjectTable(doc, year.subjects);
      doc.font('Helvetica-Bold').fontSize(12).text('Weighted category summary');
      doc.moveDown(0.3);
      this.categoryTable(doc, year.subjects);
      doc.moveDown(0.3);
      this.assessmentTable(doc, year.subjects);
      doc.font('Helvetica-Bold').fontSize(12).text('Term results');
      doc.moveDown(0.3);
      year.terms.forEach((term) => {
        this.ensureSpace(doc, 28);
        doc
          .font('Helvetica')
          .fontSize(9)
          .text(
            `${term.termName}: ${term.subjects.length ? `${term.percentage}% · ${term.letterGrade} · GPA ${term.gpa.toFixed(2)}` : 'No released results'}`,
          );
      });
      doc.moveDown(0.8);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#555555')
        .text(
          `Grading scale: ${scale.name}. Report generated ${this.date(new Date())}. Only published, authorized results are included.`,
        );
      this.footer(doc, 'Official student report card generated by the school management system.');
    });
  }

  async transcript(input: TranscriptInput): Promise<Buffer> {
    const { context, years, scale, authorization } = input;
    return this.toBuffer((doc) => {
      this.title(doc, `${context.schoolName} - Academic Transcript`, context.studentName);
      this.section(doc, 'Student number', context.studentNumber);
      this.section(doc, 'Authorization', authorization.referenceNumber);
      this.section(doc, 'Authorized at', this.date(authorization.authorizedAt));
      this.section(
        doc,
        'Expires',
        authorization.expiresAt ? this.date(authorization.expiresAt) : 'No expiry',
      );
      doc.moveDown(0.6);
      const totalCredits = years.reduce((sum, year) => sum + year.credits, 0);
      const cgpa = totalCredits
        ? years.reduce((sum, year) => sum + year.gpa * year.credits, 0) / totalCredits
        : 0;
      this.section(
        doc,
        'Cumulative GPA',
        `${cgpa.toFixed(2)} / ${Math.max(...scale.bands.map((band) => Number(band.gpaValue ?? 0)), 4).toFixed(1)}`,
      );
      this.section(doc, 'Total credits', String(totalCredits));
      doc.moveDown(0.8);
      years.forEach((year) => {
        this.ensureSpace(doc, 80);
        doc
          .font('Helvetica-Bold')
          .fontSize(13)
          .text(`${year.academicYearName} - ${year.className ?? 'Class'}`);
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#555555')
          .text(
            `${year.percentage}% · ${year.letterGrade} (${year.gradeDescription}) · GPA ${year.gpa.toFixed(2)} · ${year.credits} credits`,
          );
        doc.fillColor('#000000');
        this.subjectTable(doc, year.subjects);
        doc.moveDown(0.4);
      });
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#555555')
        .text(
          `Grading scale: ${scale.name}. This transcript contains authorized published academic records only. Generated ${this.date(new Date())}.`,
        );
      this.footer(
        doc,
        `Transcript authorization ${authorization.referenceNumber}. Verify with the school registry.`,
      );
    });
  }

  async markedPaper(paper: MarkedPaperView): Promise<Buffer> {
    return this.toBuffer((doc) => {
      this.title(
        doc,
        `${paper.title} - Marked Paper`,
        `${paper.subject} · ${paper.className} · ${paper.studentName} (${paper.studentNumber})`,
      );
      this.section(doc, 'Score', `${paper.score}/${paper.totalMarks} (${paper.percentage}%)`);
      this.section(doc, 'Released', this.date(paper.releasedAt));
      if (paper.feedback) this.section(doc, 'Teacher feedback', paper.feedback);
      if (paper.markingRubric) this.section(doc, 'Marking rubric', this.json(paper.markingRubric));
      doc.moveDown(0.7);
      paper.pages.forEach((page) => {
        this.ensureSpace(doc, 52);
        doc.font('Helvetica-Bold').fontSize(12).text(`Page ${page.pageNumber}`);
        doc.moveDown(0.3);
        page.questions.forEach((question) => {
          this.ensureSpace(doc, 90);
          doc
            .font('Helvetica-Bold')
            .fontSize(9)
            .text(
              `Question ${question.sequence} (${question.type}) · ${question.awardedPoints ?? 0}/${question.points} marks`,
            );
          doc.font('Helvetica').fontSize(9).text(question.prompt);
          doc
            .font('Helvetica')
            .fontSize(8)
            .fillColor('#444444')
            .text(`Student response: ${this.json(question.response)}`);
          if (question.feedback) doc.text(`Feedback: ${question.feedback}`);
          if (question.teacherAnnotation)
            doc.text(`Teacher annotation: ${question.teacherAnnotation}`);
          if (question.correctAnswer !== undefined) {
            doc.text(`Correct answer: ${this.json(question.correctAnswer)}`);
          }
          if (question.explanation) doc.text(`Explanation: ${question.explanation}`);
          if (question.rubric) doc.text(`Rubric: ${this.json(question.rubric)}`);
          doc.fillColor('#000000');
          doc.moveDown(0.5);
        });
      });
      this.footer(
        doc,
        'Released marked script. Unreleased examinations and answer keys are never included.',
      );
    });
  }
}
