import { ForbiddenException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { AttemptStatus, ExamStatus, ExamType, Prisma, SubmissionStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { DomainException } from '../../common/exceptions/domain.exception';
import { PrismaService } from '../../database/prisma.service';
import { ResourceAuthorizationService } from '../authorization/resource-authorization.service';
import { StudentContext, StudentContextService } from '../student-portal/student-context.service';
import {
  AdminPaperQueryDto,
  AdminWeightsQueryDto,
  AssessmentCategory,
  CreateTranscriptAuthorizationDto,
  GradeAnswerDto,
  TranscriptAuthorizationQueryDto,
  UpdateAttemptFeedbackDto,
  UpdateExamReleaseSettingsDto,
  UpsertAssessmentWeightDto,
} from './dto/student-results.dto';

const VISIBLE_EXAM_STATUSES: ExamStatus[] = [
  ExamStatus.PUBLISHED,
  ExamStatus.GRADED,
  ExamStatus.ARCHIVED,
];

const GRADED_SUBMISSION_STATUSES: SubmissionStatus[] = [
  SubmissionStatus.GRADED,
  SubmissionStatus.RETURNED,
];

const DEFAULT_WEIGHTS: Record<AssessmentCategory, number> = {
  ASSIGNMENT: 10,
  QUIZ: 20,
  MIDTERM: 30,
  FINAL: 40,
  PRACTICAL: 20,
};

const DEFAULT_GRADE_BANDS: GradeBand[] = [
  { grade: 'A', minPercentage: 90, maxPercentage: 100, gpaValue: 4, description: 'Excellent' },
  { grade: 'B', minPercentage: 80, maxPercentage: 89, gpaValue: 3, description: 'Good' },
  { grade: 'C', minPercentage: 70, maxPercentage: 79, gpaValue: 2, description: 'Satisfactory' },
  { grade: 'D', minPercentage: 60, maxPercentage: 69, gpaValue: 1, description: 'Pass' },
  { grade: 'F', minPercentage: 0, maxPercentage: 59, gpaValue: 0, description: 'Fail' },
];

export interface GradeBand {
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gpaValue?: number;
  description?: string;
}

export interface GradingScaleView {
  id: string | null;
  name: string;
  type: string;
  isDefault: boolean;
  bands: GradeBand[];
}

export interface StudentTermView {
  id: string;
  name: string;
  sequence: number;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
}

export interface StudentResultProfile {
  studentId: string;
  studentNumber: string;
  name: string;
  school: string;
  academicYear: string | null;
  term: string | null;
  gradeLevel: string | null;
  className: string | null;
  section: string | null;
  status: string;
}

export interface AssessmentBreakdownView {
  id: string;
  resultType: 'EXAM' | 'ASSIGNMENT';
  title: string;
  category: AssessmentCategory;
  score: number;
  maxScore: number;
  percentage: number;
  weight: number;
  weightedContribution: number;
  gradedAt: Date | null;
  termId: string | null;
  termName: string | null;
  releaseStatus: 'RELEASED' | 'NOT_RELEASED' | 'NOT_APPLICABLE';
  downloadAvailable: boolean;
}

export interface CategoryBreakdownView {
  category: AssessmentCategory;
  weight: number;
  percentage: number;
  contribution: number;
  count: number;
}

export interface SubjectResultView {
  subjectId: string;
  subject: string;
  subjectCode: string;
  creditHours: number;
  percentage: number;
  letterGrade: string;
  gradeDescription: string;
  gpa: number;
  totalWeight: number;
  gradedCount: number;
  assessments: AssessmentBreakdownView[];
  categories: CategoryBreakdownView[];
}

export interface TermResultView {
  termId: string;
  termName: string;
  sequence: number;
  isCurrent: boolean;
  startDate: Date;
  endDate: Date;
  percentage: number;
  gpa: number;
  letterGrade: string;
  gradeDescription: string;
  credits: number;
  subjects: SubjectResultView[];
}

export interface YearResultView {
  academicYearId: string;
  academicYearName: string;
  isCurrent: boolean;
  gradeLevel: string | null;
  className: string | null;
  section: string | null;
  percentage: number;
  gpa: number;
  letterGrade: string;
  gradeDescription: string;
  credits: number;
  subjects: SubjectResultView[];
  terms: TermResultView[];
  gradedCount: number;
}

export interface StudentProgressView {
  currentTerm: string | null;
  previousTerm: string | null;
  currentAverage: number | null;
  previousAverage: number | null;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'insufficient-data';
  points: Array<{ termId: string; term: string; sequence: number; average: number | null }>;
}

export interface ReleasedPaperSummary {
  attemptId: string;
  examId: string;
  title: string;
  subject: string;
  className: string;
  termName: string | null;
  score: number;
  totalMarks: number;
  percentage: number;
  releasedAt: Date;
  downloadAvailable: boolean;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
}

export interface MarkedPaperQuestionView {
  id: string;
  sequence: number;
  pageNumber: number;
  type: string;
  prompt: string;
  points: number;
  awardedPoints: number | null;
  response: Prisma.JsonValue;
  isCorrect: boolean | null;
  feedback: string | null;
  teacherAnnotation: string | null;
  rubric: Prisma.JsonValue;
  correctAnswer?: Prisma.JsonValue;
  explanation?: string | null;
}

export interface MarkedPaperView extends ReleasedPaperSummary {
  studentName: string;
  studentNumber: string;
  feedback: string | null;
  markingRubric: Prisma.JsonValue;
  pages: Array<{ pageNumber: number; questions: MarkedPaperQuestionView[] }>;
}

export interface StudentResultsOverview {
  profile: StudentResultProfile;
  academicYearId: string | null;
  academicYearName: string | null;
  termId: string | null;
  termName: string | null;
  percentage: number;
  yearPercentage: number;
  gpa: number;
  cgpa: number;
  gpaScale: number;
  credits: number;
  letterGrade: string;
  gradeDescription: string;
  gradingScale: GradingScaleView;
  subjects: SubjectResultView[];
  terms: TermResultView[];
  years: YearResultView[];
  assessments: AssessmentBreakdownView[];
  progress: StudentProgressView;
  papers: ReleasedPaperSummary[];
  transcriptAuthorization: {
    authorized: boolean;
    referenceNumber: string | null;
    expiresAt: Date | null;
  };
}

interface EnrollmentYear {
  id: string;
  name: string;
  isCurrent: boolean;
  startDate: Date;
  endDate: Date;
  terms: StudentTermView[];
  classId: string;
  className: string;
  gradeLevel: string | null;
  sectionId: string | null;
  sectionName: string | null;
}

interface AssessmentRecord {
  id: string;
  resultType: 'EXAM' | 'ASSIGNMENT';
  title: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  subjectCreditHours: number;
  academicYearId: string;
  classId: string;
  termId: string | null;
  termName: string | null;
  termSequence: number | null;
  category: AssessmentCategory;
  score: number;
  maxScore: number;
  percentage: number;
  gradedAt: Date | null;
  releaseStatus: 'RELEASED' | 'NOT_RELEASED' | 'NOT_APPLICABLE';
  downloadAvailable: boolean;
  attemptId?: string;
}

interface AcademicDataset {
  enrollments: EnrollmentYear[];
  assessments: AssessmentRecord[];
  scale: GradingScaleView;
  weights: Array<{
    classId: string | null;
    subjectId: string;
    academicYearId: string;
    termId: string | null;
    assessmentType: string;
    weight: number;
  }>;
}

@Injectable()
export class StudentResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resourceAuth: ResourceAuthorizationService,
    private readonly studentContext: StudentContextService,
  ) {}

  private round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  private reference(prefix: string): string {
    return `${prefix}-${new Date().getFullYear()}-${randomBytes(5).toString('hex').toUpperCase()}`;
  }

  private bandsFromJson(value: Prisma.JsonValue | null): GradeBand[] {
    if (!Array.isArray(value)) return DEFAULT_GRADE_BANDS;
    const bands = value
      .filter((item): item is Prisma.JsonObject => Boolean(item) && typeof item === 'object')
      .map((item) => ({
        grade: String(item.grade ?? ''),
        minPercentage: Number(item.minPercentage ?? 0),
        maxPercentage: Number(item.maxPercentage ?? 100),
        gpaValue: item.gpaValue === undefined ? undefined : Number(item.gpaValue),
        description: item.description === undefined ? undefined : String(item.description),
      }))
      .filter((item) => item.grade.length > 0);
    return bands.length
      ? bands.sort((a, b) => b.minPercentage - a.minPercentage)
      : DEFAULT_GRADE_BANDS;
  }

  private gradeFor(
    percentage: number,
    bands: GradeBand[],
  ): { grade: string; gpa: number; description: string } {
    const band =
      bands.find(
        (candidate) =>
          percentage >= candidate.minPercentage && percentage <= candidate.maxPercentage,
      ) ??
      bands.find((candidate) => percentage >= candidate.minPercentage) ??
      bands[bands.length - 1];
    return {
      grade: band?.grade ?? 'N/A',
      gpa: Number(band?.gpaValue ?? 0),
      description: band?.description ?? '',
    };
  }

  private scaleView(
    scale: {
      id: string;
      name: string;
      type: string;
      isDefault: boolean;
      bands: Prisma.JsonValue;
    } | null,
  ): GradingScaleView {
    return {
      id: scale?.id ?? null,
      name: scale?.name ?? 'Default Letter Grading Scale',
      type: scale?.type ?? 'LETTER_GRADE',
      isDefault: scale?.isDefault ?? true,
      bands: this.bandsFromJson(scale?.bands ?? null),
    };
  }

  private async loadDataset(context: StudentContext, yearIds?: string[]): Promise<AcademicDataset> {
    const enrollmentRows = await this.prisma.enrollment.findMany({
      where: {
        studentId: context.studentId,
        class: { schoolId: context.schoolId, deletedAt: null },
      },
      include: {
        academicYear: { include: { terms: { orderBy: { sequence: 'asc' } } } },
        class: { include: { gradeLevel: { select: { name: true } } } },
        section: { select: { name: true } },
      },
    });

    const enrollmentMap = new Map<string, EnrollmentYear>();
    enrollmentRows
      .sort((a, b) => a.academicYear.startDate.getTime() - b.academicYear.startDate.getTime())
      .forEach((row) => {
        if (yearIds && !yearIds.includes(row.academicYearId)) return;
        const existing = enrollmentMap.get(row.academicYearId);
        if (existing && existing.classId === row.classId) return;
        enrollmentMap.set(row.academicYearId, {
          id: row.academicYear.id,
          name: row.academicYear.name,
          isCurrent: row.academicYear.isCurrent,
          startDate: row.academicYear.startDate,
          endDate: row.academicYear.endDate,
          terms: row.academicYear.terms.map((term) => ({
            id: term.id,
            name: term.name,
            sequence: term.sequence,
            startDate: term.startDate,
            endDate: term.endDate,
            isCurrent: term.isCurrent,
          })),
          classId: row.classId,
          className: row.class.name,
          gradeLevel: row.class.gradeLevel?.name ?? null,
          sectionId: row.sectionId,
          sectionName: row.section?.name ?? null,
        });
      });

    const enrollments = [...enrollmentMap.values()].sort(
      (a, b) => a.startDate.getTime() - b.startDate.getTime(),
    );
    const classIds = [...new Set(enrollments.map((item) => item.classId))];
    const selectedYearIds = enrollments.map((item) => item.id);
    const classToEnrollment = new Map(enrollments.map((item) => [item.classId, item]));

    if (!classIds.length) {
      const scale = await this.prisma.gradingScale.findFirst({
        where: { schoolId: context.schoolId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      });
      return { enrollments, assessments: [], scale: this.scaleView(scale), weights: [] };
    }

    const now = new Date();
    const [submissions, attempts, weights, scale] = await Promise.all([
      this.prisma.submission.findMany({
        where: {
          studentId: context.studentId,
          status: { in: GRADED_SUBMISSION_STATUSES },
          score: { not: null },
          assignment: {
            deletedAt: null,
            schoolId: context.schoolId,
            classId: { in: classIds },
            publishedAt: { not: null, lte: now },
            maxScore: { gt: 0 },
          },
        },
        include: {
          assignment: {
            include: {
              subject: { select: { id: true, name: true, code: true, creditHours: true } },
            },
          },
        },
        orderBy: [{ gradedAt: 'desc' }, { submittedAt: 'desc' }],
      }),
      this.prisma.examAttempt.findMany({
        where: {
          studentId: context.studentId,
          status: AttemptStatus.GRADED,
          exam: {
            deletedAt: null,
            schoolId: context.schoolId,
            classId: { in: classIds },
            academicYearId: { in: selectedYearIds },
            status: { in: VISIBLE_EXAM_STATUSES },
          },
        },
        include: {
          exam: {
            include: {
              subject: { select: { id: true, name: true, code: true, creditHours: true } },
            },
          },
        },
        orderBy: { gradedAt: 'desc' },
      }),
      this.prisma.assessmentWeight.findMany({
        where: { schoolId: context.schoolId, academicYearId: { in: selectedYearIds } },
      }),
      this.prisma.gradingScale.findFirst({
        where: { schoolId: context.schoolId },
        orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      }),
    ]);

    const assessments: AssessmentRecord[] = [];

    submissions.forEach((submission) => {
      if (submission.score === null) return;
      const enrollment = classToEnrollment.get(submission.assignment.classId);
      if (!enrollment) return;
      const maxScore = submission.assignment.maxScore;
      if (maxScore <= 0) return;
      const term = this.termForDate(
        enrollment,
        submission.assignment.dueAt ?? submission.submittedAt,
      );
      assessments.push({
        id: submission.id,
        resultType: 'ASSIGNMENT',
        title: submission.assignment.title,
        subjectId: submission.assignment.subject.id,
        subjectName: submission.assignment.subject.name,
        subjectCode: submission.assignment.subject.code,
        subjectCreditHours: submission.assignment.subject.creditHours || 1,
        academicYearId: enrollment.id,
        classId: enrollment.classId,
        termId: term?.id ?? null,
        termName: term?.name ?? null,
        termSequence: term?.sequence ?? null,
        category: 'ASSIGNMENT',
        score: submission.score,
        maxScore,
        percentage: this.round((submission.score / maxScore) * 100),
        gradedAt: submission.gradedAt ?? submission.submittedAt,
        releaseStatus: 'NOT_APPLICABLE',
        downloadAvailable: false,
      });
    });

    attempts.forEach((attempt) => {
      if (attempt.score === null) return;
      const exam = attempt.exam;
      const enrollment = classToEnrollment.get(exam.classId);
      if (!enrollment) return;
      const maxScore = exam.totalMarks > 0 ? exam.totalMarks : 100;
      const term =
        enrollment.terms.find((candidate) => candidate.id === exam.termId) ??
        this.termForDate(enrollment, exam.startsAt);
      assessments.push({
        id: attempt.id,
        resultType: 'EXAM',
        title: exam.title,
        subjectId: exam.subject.id,
        subjectName: exam.subject.name,
        subjectCode: exam.subject.code,
        subjectCreditHours: exam.subject.creditHours || 1,
        academicYearId: enrollment.id,
        classId: enrollment.classId,
        termId: term?.id ?? null,
        termName: term?.name ?? null,
        termSequence: term?.sequence ?? null,
        category: this.examCategory(exam.type),
        score: attempt.score,
        maxScore,
        percentage: attempt.percentage ?? this.round((attempt.score / maxScore) * 100),
        gradedAt: attempt.gradedAt,
        releaseStatus: attempt.markedPaperReleasedAt ? 'RELEASED' : 'NOT_RELEASED',
        downloadAvailable: Boolean(
          attempt.markedPaperReleasedAt && exam.markedPaperDownloadEnabled,
        ),
        attemptId: attempt.id,
      });
    });

    return {
      enrollments,
      assessments: assessments.sort(
        (a, b) => (b.gradedAt?.getTime() ?? 0) - (a.gradedAt?.getTime() ?? 0),
      ),
      scale: this.scaleView(scale),
      weights: weights.map((weight) => ({
        classId: weight.classId,
        subjectId: weight.subjectId,
        academicYearId: weight.academicYearId,
        termId: weight.termId,
        assessmentType: weight.assessmentType,
        weight: weight.weight,
      })),
    };
  }

  private termForDate(
    enrollment: EnrollmentYear,
    date: Date | null | undefined,
  ): StudentTermView | null {
    if (!date) return null;
    return (
      enrollment.terms.find((term) => date >= term.startDate && date <= term.endDate) ??
      enrollment.terms.find((term) => date <= term.endDate) ??
      null
    );
  }

  private examCategory(type: ExamType): AssessmentCategory {
    switch (type) {
      case ExamType.QUIZ:
        return 'QUIZ';
      case ExamType.MIDTERM:
        return 'MIDTERM';
      case ExamType.PRACTICAL:
        return 'PRACTICAL';
      case ExamType.FINAL:
        return 'FINAL';
      default:
        return 'ASSIGNMENT';
    }
  }

  private weightFor(dataset: AcademicDataset, assessment: AssessmentRecord): number {
    const candidates = dataset.weights
      .filter(
        (weight) =>
          weight.subjectId === assessment.subjectId &&
          weight.academicYearId === assessment.academicYearId &&
          weight.assessmentType === assessment.category &&
          (!weight.termId || weight.termId === assessment.termId) &&
          (!weight.classId || weight.classId === assessment.classId),
      )
      .sort((a, b) => {
        const specificity = (item: typeof a) => (item.termId ? 2 : 0) + (item.classId ? 1 : 0);
        return specificity(b) - specificity(a);
      });
    return candidates[0]?.weight ?? DEFAULT_WEIGHTS[assessment.category];
  }

  private buildSubject(
    dataset: AcademicDataset,
    subjectId: string,
    assessments: AssessmentRecord[],
  ): SubjectResultView {
    const first = assessments[0];
    const categoryMap = new Map<
      AssessmentCategory,
      { weight: number; values: AssessmentRecord[]; maxScore: number; score: number }
    >();
    assessments.forEach((assessment) => {
      const weight = this.weightFor(dataset, assessment);
      if (weight <= 0) return;
      const current = categoryMap.get(assessment.category) ?? {
        weight,
        values: [],
        maxScore: 0,
        score: 0,
      };
      current.weight = weight;
      current.values.push(assessment);
      current.maxScore += assessment.maxScore;
      current.score += assessment.score;
      categoryMap.set(assessment.category, current);
    });
    const totalWeight = [...categoryMap.values()].reduce((sum, item) => sum + item.weight, 0);
    const categories: CategoryBreakdownView[] = [...categoryMap.entries()].map(
      ([category, item]) => {
        const percentage = item.maxScore > 0 ? (item.score / item.maxScore) * 100 : 0;
        return {
          category,
          weight: this.round(item.weight),
          percentage: this.round(percentage),
          contribution: totalWeight > 0 ? this.round((percentage * item.weight) / totalWeight) : 0,
          count: item.values.length,
        };
      },
    );
    const percentage = totalWeight
      ? categories.reduce((sum, category) => sum + category.contribution, 0)
      : 0;
    const grade = this.gradeFor(percentage, dataset.scale.bands);
    const breakdown = assessments.map<AssessmentBreakdownView>((assessment) => {
      const weight = this.weightFor(dataset, assessment);
      const category = categoryMap.get(assessment.category);
      return {
        id: assessment.id,
        resultType: assessment.resultType,
        title: assessment.title,
        category: assessment.category,
        score: assessment.score,
        maxScore: assessment.maxScore,
        percentage: assessment.percentage,
        weight: this.round(weight),
        weightedContribution:
          category && category.maxScore > 0 && totalWeight
            ? this.round(
                (assessment.score / category.maxScore) * (category.weight / totalWeight) * 100,
              )
            : 0,
        gradedAt: assessment.gradedAt,
        termId: assessment.termId,
        termName: assessment.termName,
        releaseStatus: assessment.releaseStatus,
        downloadAvailable: assessment.downloadAvailable,
      };
    });

    return {
      subjectId,
      subject: first?.subjectName ?? 'Unknown subject',
      subjectCode: first?.subjectCode ?? '',
      creditHours: first?.subjectCreditHours || 1,
      percentage: this.round(percentage),
      letterGrade: grade.grade,
      gradeDescription: grade.description,
      gpa: this.round(grade.gpa),
      totalWeight: this.round(totalWeight),
      gradedCount: assessments.length,
      assessments: breakdown,
      categories: categories.sort((a, b) => a.category.localeCompare(b.category)),
    };
  }

  private buildSubjects(
    dataset: AcademicDataset,
    assessments: AssessmentRecord[],
  ): SubjectResultView[] {
    const grouped = new Map<string, AssessmentRecord[]>();
    assessments.forEach((assessment) => {
      const current = grouped.get(assessment.subjectId) ?? [];
      current.push(assessment);
      grouped.set(assessment.subjectId, current);
    });
    return [...grouped.entries()]
      .map(([subjectId, values]) => this.buildSubject(dataset, subjectId, values))
      .sort((a, b) => a.subject.localeCompare(b.subject));
  }

  private buildYear(dataset: AcademicDataset, enrollment: EnrollmentYear): YearResultView {
    const yearAssessments = dataset.assessments.filter(
      (assessment) => assessment.academicYearId === enrollment.id,
    );
    const subjects = this.buildSubjects(dataset, yearAssessments);
    const terms = enrollment.terms.map<TermResultView>((term) => {
      const termSubjects = this.buildSubjects(
        dataset,
        yearAssessments.filter((assessment) => assessment.termId === term.id),
      );
      const credits = termSubjects.reduce((sum, subject) => sum + subject.creditHours, 0);
      const percentage = credits
        ? termSubjects.reduce((sum, subject) => sum + subject.percentage * subject.creditHours, 0) /
          credits
        : 0;
      const gpa = credits
        ? termSubjects.reduce((sum, subject) => sum + subject.gpa * subject.creditHours, 0) /
          credits
        : 0;
      const grade = this.gradeFor(percentage, dataset.scale.bands);
      return {
        termId: term.id,
        termName: term.name,
        sequence: term.sequence,
        isCurrent: term.isCurrent,
        startDate: term.startDate,
        endDate: term.endDate,
        percentage: this.round(percentage),
        gpa: this.round(gpa),
        letterGrade: grade.grade,
        gradeDescription: grade.description,
        credits: this.round(credits),
        subjects: termSubjects,
      };
    });
    const credits = subjects.reduce((sum, subject) => sum + subject.creditHours, 0);
    const percentage = credits
      ? subjects.reduce((sum, subject) => sum + subject.percentage * subject.creditHours, 0) /
        credits
      : 0;
    const gpa = credits
      ? subjects.reduce((sum, subject) => sum + subject.gpa * subject.creditHours, 0) / credits
      : 0;
    const grade = this.gradeFor(percentage, dataset.scale.bands);
    return {
      academicYearId: enrollment.id,
      academicYearName: enrollment.name,
      isCurrent: enrollment.isCurrent,
      gradeLevel: enrollment.gradeLevel,
      className: enrollment.className,
      section: enrollment.sectionName,
      percentage: this.round(percentage),
      gpa: this.round(gpa),
      letterGrade: grade.grade,
      gradeDescription: grade.description,
      credits: this.round(credits),
      subjects,
      terms,
      gradedCount: yearAssessments.length,
    };
  }

  private buildProgress(years: YearResultView[], context: StudentContext): StudentProgressView {
    const points = years
      .flatMap((year) => year.terms)
      .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
      .map((term) => ({
        termId: term.termId,
        term: term.termName,
        sequence: term.sequence,
        average: term.subjects.length ? term.percentage : null,
      }));
    const available = points.filter((item) => item.average !== null);
    if (!available.length) {
      return {
        currentTerm: context.termName,
        previousTerm: null,
        currentAverage: null,
        previousAverage: null,
        delta: null,
        direction: 'insufficient-data',
        points,
      };
    }
    const foundIndex = available.findIndex((item) => item.termId === context.termId);
    const currentIndex = foundIndex >= 0 ? foundIndex : available.length - 1;
    const current = available[currentIndex];
    const previous = available[currentIndex - 1] ?? null;
    const currentAverage = current.average as number;
    const previousAverage = previous?.average ?? null;
    const delta = previousAverage === null ? null : this.round(currentAverage - previousAverage);
    return {
      currentTerm: current.term,
      previousTerm: previous?.term ?? null,
      currentAverage,
      previousAverage,
      delta,
      direction:
        delta === null ? 'insufficient-data' : delta > 0.5 ? 'up' : delta < -0.5 ? 'down' : 'flat',
      points,
    };
  }

  private profileForYear(
    context: StudentContext,
    enrollment: EnrollmentYear | null,
  ): StudentResultProfile {
    return {
      studentId: context.studentId,
      studentNumber: context.studentNumber,
      name: context.studentName,
      school: context.schoolName,
      academicYear: enrollment?.name ?? context.academicYearName,
      term: enrollment?.terms.find((term) => term.isCurrent)?.name ?? context.termName,
      gradeLevel: enrollment?.gradeLevel ?? context.gradeLevel,
      className: enrollment?.className ?? context.className,
      section: enrollment?.sectionName ?? context.sectionName,
      status: context.studentStatus,
    };
  }

  private async activeTranscriptAuthorization(
    studentId: string,
    schoolId: string,
    academicYearId?: string,
  ) {
    const now = new Date();
    return this.prisma.transcriptAuthorization.findFirst({
      where: {
        studentId,
        schoolId,
        status: 'ACTIVE',
        AND: [
          ...(academicYearId ? [{ OR: [{ academicYearId }, { academicYearId: null }] }] : []),
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      orderBy: { authorizedAt: 'desc' },
    });
  }

  private async releasedPaperRows(context: StudentContext) {
    return this.prisma.examAttempt.findMany({
      where: {
        studentId: context.studentId,
        status: AttemptStatus.GRADED,
        markedPaperReleasedAt: { not: null },
        exam: {
          deletedAt: null,
          schoolId: context.schoolId,
          status: { in: VISIBLE_EXAM_STATUSES },
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { name: true } },
            class: { select: { name: true } },
          },
        },
        student: { select: { firstName: true, lastName: true, studentNumber: true } },
      },
      orderBy: { markedPaperReleasedAt: 'desc' },
    });
  }

  async getOverview(principal: AuthPrincipal): Promise<StudentResultsOverview> {
    const context = await this.studentContext.resolve(principal);
    const dataset = await this.loadDataset(context);
    const years = dataset.enrollments.map((enrollment) => this.buildYear(dataset, enrollment));
    const enrollment =
      dataset.enrollments.find((item) => item.id === context.academicYearId) ??
      dataset.enrollments[dataset.enrollments.length - 1] ??
      null;
    const year = enrollment
      ? (years.find((item) => item.academicYearId === enrollment.id) ?? null)
      : null;
    const currentTerm =
      year?.terms.find((term) => term.termId === context.termId) ??
      year?.terms.find((term) => term.isCurrent) ??
      year?.terms[year.terms.length - 1] ??
      null;
    const currentAssessments = year
      ? dataset.assessments.filter(
          (assessment) =>
            assessment.academicYearId === year.academicYearId &&
            (!currentTerm || assessment.termId === currentTerm.termId),
        )
      : [];
    const progress = this.buildProgress(years, context);
    const allYearCredits = years.reduce((sum, item) => sum + item.credits, 0);
    const cgpa = allYearCredits
      ? years.reduce((sum, item) => sum + item.gpa * item.credits, 0) / allYearCredits
      : 0;
    const authorization = await this.activeTranscriptAuthorization(
      context.studentId,
      context.schoolId,
    );
    const paperRows = await this.releasedPaperRows(context);
    const papers: ReleasedPaperSummary[] = paperRows.map((attempt) => ({
      attemptId: attempt.id,
      examId: attempt.examId,
      title: attempt.exam.title,
      subject: attempt.exam.subject.name,
      className: attempt.exam.class.name,
      termName: enrollment?.terms.find((term) => term.id === attempt.exam.termId)?.name ?? null,
      score: attempt.score ?? 0,
      totalMarks: attempt.exam.totalMarks,
      percentage: attempt.percentage ?? 0,
      releasedAt: attempt.markedPaperReleasedAt as Date,
      downloadAvailable: attempt.exam.markedPaperDownloadEnabled,
      showCorrectAnswers: attempt.exam.showCorrectAnswers,
      showExplanations: attempt.exam.showExplanations,
    }));
    const percentage = currentTerm?.percentage ?? year?.percentage ?? 0;
    const grade = this.gradeFor(percentage, dataset.scale.bands);
    const gpaScale = Math.max(...dataset.scale.bands.map((band) => Number(band.gpaValue ?? 0)), 4);

    return {
      profile: this.profileForYear(context, enrollment),
      academicYearId: year?.academicYearId ?? context.academicYearId,
      academicYearName: year?.academicYearName ?? context.academicYearName,
      termId: currentTerm?.termId ?? context.termId,
      termName: currentTerm?.termName ?? context.termName,
      percentage,
      yearPercentage: year?.percentage ?? 0,
      gpa: currentTerm?.gpa ?? year?.gpa ?? 0,
      cgpa: this.round(cgpa),
      gpaScale,
      credits: year?.credits ?? 0,
      letterGrade: grade.grade,
      gradeDescription: grade.description,
      gradingScale: dataset.scale,
      subjects: currentTerm?.subjects.length ? currentTerm.subjects : (year?.subjects ?? []),
      terms: year?.terms ?? [],
      years,
      assessments: currentAssessments
        .map((assessment) => ({
          id: assessment.id,
          resultType: assessment.resultType,
          title: assessment.title,
          category: assessment.category,
          score: assessment.score,
          maxScore: assessment.maxScore,
          percentage: assessment.percentage,
          weight: this.round(this.weightFor(dataset, assessment)),
          weightedContribution: 0,
          gradedAt: assessment.gradedAt,
          termId: assessment.termId,
          termName: assessment.termName,
          releaseStatus: assessment.releaseStatus,
          downloadAvailable: assessment.downloadAvailable,
        }))
        .sort((a, b) => (b.gradedAt?.getTime() ?? 0) - (a.gradedAt?.getTime() ?? 0)),
      progress,
      papers,
      transcriptAuthorization: {
        authorized: Boolean(authorization),
        referenceNumber: authorization?.referenceNumber ?? null,
        expiresAt: authorization?.expiresAt ?? null,
      },
    };
  }

  async listPapers(principal: AuthPrincipal) {
    const context = await this.studentContext.resolve(principal);
    const attempts = await this.releasedPaperRows(context);
    return {
      items: attempts.map((attempt) => ({
        attemptId: attempt.id,
        examId: attempt.examId,
        title: attempt.exam.title,
        subject: attempt.exam.subject.name,
        className: attempt.exam.class.name,
        termName: null,
        score: attempt.score ?? 0,
        totalMarks: attempt.exam.totalMarks,
        percentage: attempt.percentage ?? 0,
        releasedAt: attempt.markedPaperReleasedAt as Date,
        downloadAvailable: attempt.exam.markedPaperDownloadEnabled,
        showCorrectAnswers: attempt.exam.showCorrectAnswers,
        showExplanations: attempt.exam.showExplanations,
      })),
    };
  }

  async getPaper(principal: AuthPrincipal, attemptId: string): Promise<MarkedPaperView> {
    const context = await this.studentContext.resolve(principal);
    const attempt = await this.prisma.examAttempt.findFirst({
      where: {
        id: attemptId,
        studentId: context.studentId,
        status: AttemptStatus.GRADED,
        markedPaperReleasedAt: { not: null },
        exam: {
          deletedAt: null,
          schoolId: context.schoolId,
          status: { in: VISIBLE_EXAM_STATUSES },
        },
      },
      include: {
        exam: {
          include: {
            subject: { select: { name: true } },
            class: { select: { name: true } },
            questions: {
              orderBy: [{ pageNumber: 'asc' }, { sequence: 'asc' }],
              include: {
                answers: {
                  where: { attemptId },
                },
              },
            },
          },
        },
        student: { select: { firstName: true, lastName: true, studentNumber: true } },
      },
    });
    if (!attempt) {
      throw new NotFoundException('Released marked paper');
    }
    const answerByQuestion = new Map(
      attempt.exam.questions.flatMap((question) =>
        question.answers.map((answer) => [answer.questionId, answer] as const),
      ),
    );
    const pages = new Map<number, MarkedPaperQuestionView[]>();
    attempt.exam.questions.forEach((question) => {
      const answer = answerByQuestion.get(question.id);
      const view: MarkedPaperQuestionView = {
        id: question.id,
        sequence: question.sequence,
        pageNumber: question.pageNumber,
        type: question.type,
        prompt: question.prompt,
        points: question.points,
        awardedPoints: answer?.awardedPoints ?? null,
        response: answer?.response ?? null,
        isCorrect: answer?.isCorrect ?? null,
        feedback: answer?.feedback ?? null,
        teacherAnnotation: answer?.teacherAnnotation ?? null,
        rubric: question.rubric,
        ...(attempt.exam.showCorrectAnswers
          ? { correctAnswer: question.correctAnswer ?? null }
          : {}),
        ...(attempt.exam.showExplanations ? { explanation: question.explanation ?? null } : {}),
      };
      const current = pages.get(question.pageNumber) ?? [];
      current.push(view);
      pages.set(question.pageNumber, current);
    });
    return {
      attemptId: attempt.id,
      examId: attempt.examId,
      title: attempt.exam.title,
      subject: attempt.exam.subject.name,
      className: attempt.exam.class.name,
      studentName: `${attempt.student.firstName} ${attempt.student.lastName}`.trim(),
      studentNumber: attempt.student.studentNumber,
      termName: null,
      score: attempt.score ?? 0,
      totalMarks: attempt.exam.totalMarks,
      percentage: attempt.percentage ?? 0,
      releasedAt: attempt.markedPaperReleasedAt as Date,
      downloadAvailable: attempt.exam.markedPaperDownloadEnabled,
      showCorrectAnswers: attempt.exam.showCorrectAnswers,
      showExplanations: attempt.exam.showExplanations,
      feedback: attempt.feedback,
      markingRubric: attempt.exam.markingRubric,
      pages: [...pages.entries()]
        .sort(([a], [b]) => a - b)
        .map(([pageNumber, questions]) => ({ pageNumber, questions })),
    };
  }

  async getPaperForPdf(principal: AuthPrincipal, attemptId: string): Promise<MarkedPaperView> {
    const paper = await this.getPaper(principal, attemptId);
    if (!paper.downloadAvailable) {
      throw new ForbiddenException('PDF download has not been enabled for this marked paper');
    }
    return paper;
  }

  async getReportCardData(
    principal: AuthPrincipal,
    academicYearId?: string,
  ): Promise<{ context: StudentContext; year: YearResultView; scale: GradingScaleView }> {
    const context = await this.studentContext.resolve(principal);
    const dataset = await this.loadDataset(
      context,
      academicYearId
        ? [academicYearId]
        : context.academicYearId
          ? [context.academicYearId]
          : undefined,
    );
    const enrollment =
      dataset.enrollments.find((item) => item.id === academicYearId) ??
      dataset.enrollments.find((item) => item.id === context.academicYearId) ??
      dataset.enrollments[dataset.enrollments.length - 1] ??
      null;
    if (!enrollment) throw new NotFoundException('Academic result');
    return {
      context,
      year: this.buildYear(dataset, enrollment),
      scale: dataset.scale,
    };
  }

  async getTranscriptData(
    principal: AuthPrincipal,
    academicYearId?: string,
  ): Promise<{
    context: StudentContext;
    years: YearResultView[];
    scale: GradingScaleView;
    authorization: {
      referenceNumber: string;
      authorizedAt: Date;
      expiresAt: Date | null;
    };
  }> {
    const context = await this.studentContext.resolve(principal);
    const authorization = await this.activeTranscriptAuthorization(
      context.studentId,
      context.schoolId,
      academicYearId,
    );
    if (!authorization) {
      throw new ForbiddenException(
        'A valid transcript authorization is required before a transcript can be generated',
      );
    }
    const dataset = await this.loadDataset(context, academicYearId ? [academicYearId] : undefined);
    const years = dataset.enrollments
      .map((enrollment) => this.buildYear(dataset, enrollment))
      .filter((year) => year.gradedCount > 0);
    return {
      context,
      years,
      scale: dataset.scale,
      authorization: {
        referenceNumber: authorization.referenceNumber,
        authorizedAt: authorization.authorizedAt,
        expiresAt: authorization.expiresAt,
      },
    };
  }

  private async assertAdminSchool(
    principal: AuthPrincipal,
    schoolId: string | null | undefined,
  ): Promise<string> {
    const resolved = schoolId ?? principal.activeSchoolId;
    if (!resolved) {
      throw new DomainException(
        'SCHOOL_REQUIRED',
        'An active school is required for this operation',
        HttpStatus.BAD_REQUEST,
      );
    }
    await this.resourceAuth.assertSchoolScope(principal, resolved);
    return resolved;
  }

  async listWeights(principal: AuthPrincipal, query: AdminWeightsQueryDto) {
    const schoolId = await this.assertAdminSchool(principal, query.schoolId);
    return this.prisma.assessmentWeight.findMany({
      where: {
        schoolId,
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.termId ? { termId: query.termId } : {}),
        ...(query.classId ? { classId: query.classId } : {}),
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      },
      include: {
        subject: { select: { name: true, code: true } },
        class: { select: { name: true } },
        academicYear: { select: { name: true } },
        term: { select: { name: true } },
      },
      orderBy: [
        { academicYear: { startDate: 'desc' } },
        { subject: { name: 'asc' } },
        { assessmentType: 'asc' },
      ],
    });
  }

  async upsertWeight(principal: AuthPrincipal, dto: UpsertAssessmentWeightDto) {
    const schoolId = await this.assertAdminSchool(principal, dto.schoolId);
    const [year, subject, classRecord, term] = await Promise.all([
      this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId },
        select: { id: true },
      }),
      this.prisma.subject.findFirst({
        where: { id: dto.subjectId, schoolId, deletedAt: null },
        select: { id: true },
      }),
      dto.classId
        ? this.prisma.class.findFirst({
            where: { id: dto.classId, schoolId, deletedAt: null },
            select: { id: true, academicYearId: true },
          })
        : Promise.resolve(null),
      dto.termId
        ? this.prisma.term.findFirst({
            where: { id: dto.termId, academicYearId: dto.academicYearId },
            select: { id: true },
          })
        : Promise.resolve(null),
    ]);
    if (!year || !subject) {
      throw new DomainException(
        'INVALID_RESULT_SCOPE',
        'The selected academic year or subject does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.classId && (!classRecord || classRecord.academicYearId !== dto.academicYearId)) {
      throw new DomainException(
        'INVALID_CLASS_SCOPE',
        'The selected class does not belong to the selected academic year',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.termId && !term) {
      throw new DomainException(
        'INVALID_TERM_SCOPE',
        'The selected term does not belong to the selected academic year',
        HttpStatus.BAD_REQUEST,
      );
    }
    const scopeKey = [
      schoolId,
      dto.academicYearId,
      dto.termId ?? 'all',
      dto.classId ?? 'all',
      dto.subjectId,
      dto.assessmentType,
    ].join('|');
    const existing = await this.prisma.assessmentWeight.aggregate({
      where: {
        schoolId,
        academicYearId: dto.academicYearId,
        termId: dto.termId ?? null,
        classId: dto.classId ?? null,
        subjectId: dto.subjectId,
        NOT: { scopeKey },
      },
      _sum: { weight: true },
    });
    const totalWeight = (existing._sum.weight ?? 0) + dto.weight;
    if (totalWeight > 100.01) {
      throw new DomainException(
        'WEIGHT_TOTAL_EXCEEDED',
        `Assessment weights for this scope cannot exceed 100%; current total would be ${this.round(totalWeight)}%`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.prisma.assessmentWeight.upsert({
      where: { scopeKey },
      update: { weight: dto.weight, createdById: principal.userId },
      create: {
        schoolId,
        classId: dto.classId,
        subjectId: dto.subjectId,
        academicYearId: dto.academicYearId,
        termId: dto.termId,
        assessmentType: dto.assessmentType,
        weight: dto.weight,
        scopeKey,
        createdById: principal.userId,
      },
    });
  }

  async deleteWeight(principal: AuthPrincipal, id: string) {
    const weight = await this.prisma.assessmentWeight.findFirst({
      where: {
        id,
        school: { organizationId: principal.activeOrganizationId ?? '' },
      },
      select: { id: true, schoolId: true },
    });
    if (!weight) throw new NotFoundException('Assessment weight');
    await this.resourceAuth.assertSchoolScope(principal, weight.schoolId);
    await this.prisma.assessmentWeight.delete({ where: { id } });
    return { id, deleted: true };
  }

  private async paperAccessWhere(
    principal: AuthPrincipal,
    schoolId: string,
  ): Promise<Prisma.ExamAttemptWhereInput> {
    if (principal.isPlatformAdmin) return {};
    const roles = new Set(principal.memberships.map((membership) => membership.roleKey));
    const adminRoles = [
      'school_owner',
      'school_admin',
      'campus_admin',
      'principal',
      'vice_principal',
      'academic_coordinator',
      'department_head',
      'exam_officer',
      'registrar',
    ];
    if (adminRoles.some((role) => roles.has(role))) return {};

    const teacher = await this.prisma.teacher.findUnique({
      where: { userId: principal.userId },
      select: { id: true },
    });
    if (!teacher) return { id: '__no_marked_paper_access__' };
    const years = await this.prisma.academicYear.findMany({
      where: { schoolId },
      select: { id: true },
    });
    const assignments = await this.prisma.teacherAssignment.findMany({
      where: { teacherId: teacher.id, academicYearId: { in: years.map((year) => year.id) } },
      select: { classId: true, subjectId: true, academicYearId: true },
    });
    if (!assignments.length) return { id: '__no_marked_paper_access__' };
    return {
      OR: assignments.map((assignment) => ({
        exam: {
          classId: assignment.classId,
          subjectId: assignment.subjectId,
          academicYearId: assignment.academicYearId,
        },
      })),
    };
  }

  async listAdminPapers(principal: AuthPrincipal, query: AdminPaperQueryDto) {
    const schoolId = await this.assertAdminSchool(principal, query.schoolId);
    const access = await this.paperAccessWhere(principal, schoolId);
    return this.prisma.examAttempt.findMany({
      where: {
        status: AttemptStatus.GRADED,
        ...(query.studentId ? { studentId: query.studentId } : {}),
        ...(query.examId ? { examId: query.examId } : {}),
        ...(query.releaseStatus === 'RELEASED'
          ? { markedPaperReleasedAt: { not: null } }
          : query.releaseStatus === 'PENDING'
            ? { markedPaperReleasedAt: null }
            : {}),
        exam: { schoolId, deletedAt: null },
        ...access,
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true, studentNumber: true },
        },
        exam: {
          select: {
            id: true,
            title: true,
            status: true,
            markedPaperDownloadEnabled: true,
            showCorrectAnswers: true,
            showExplanations: true,
            subject: { select: { name: true } },
            class: { select: { name: true } },
          },
        },
      },
      orderBy: [{ markedPaperReleasedAt: 'desc' }, { gradedAt: 'desc' }],
      take: 200,
    });
  }

  private async loadAdminAttempt(principal: AuthPrincipal, attemptId: string) {
    const attempt = await this.prisma.examAttempt.findFirst({
      where: {
        id: attemptId,
        exam: {
          class: { school: { organizationId: principal.activeOrganizationId ?? '' } },
          deletedAt: null,
        },
      },
      include: { exam: true },
    });
    if (!attempt) throw new NotFoundException('Exam attempt');
    await this.resourceAuth.assertSchoolScope(principal, attempt.exam.schoolId);
    await this.resourceAuth.assertTeacherAssignment(
      principal,
      attempt.exam.classId,
      attempt.exam.subjectId,
      attempt.exam.academicYearId,
    );
    return attempt;
  }

  async releasePaper(principal: AuthPrincipal, attemptId: string) {
    const attempt = await this.loadAdminAttempt(principal, attemptId);
    if (attempt.status !== AttemptStatus.GRADED) {
      throw new DomainException(
        'PAPER_NOT_GRADED',
        'Only graded attempts can be released',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.examAttempt.update({
      where: { id: attempt.id },
      data: {
        markedPaperReleasedAt: new Date(),
        markedPaperReleasedById: principal.userId,
      },
    });
  }

  async revokePaper(principal: AuthPrincipal, attemptId: string) {
    const attempt = await this.loadAdminAttempt(principal, attemptId);
    return this.prisma.examAttempt.update({
      where: { id: attempt.id },
      data: { markedPaperReleasedAt: null, markedPaperReleasedById: null },
    });
  }

  async updateAttemptFeedback(
    principal: AuthPrincipal,
    attemptId: string,
    dto: UpdateAttemptFeedbackDto,
  ) {
    const attempt = await this.loadAdminAttempt(principal, attemptId);
    return this.prisma.examAttempt.update({
      where: { id: attempt.id },
      data: { feedback: dto.feedback ?? null },
    });
  }

  async updateAnswer(principal: AuthPrincipal, answerId: string, dto: GradeAnswerDto) {
    const answer = await this.prisma.answer.findFirst({
      where: {
        id: answerId,
        attempt: {
          exam: {
            class: { school: { organizationId: principal.activeOrganizationId ?? '' } },
            deletedAt: null,
          },
        },
      },
      include: {
        attempt: { include: { exam: true } },
        question: { select: { points: true, id: true } },
      },
    });
    if (!answer) throw new NotFoundException('Answer');
    await this.resourceAuth.assertSchoolScope(principal, answer.attempt.exam.schoolId);
    await this.resourceAuth.assertTeacherAssignment(
      principal,
      answer.attempt.exam.classId,
      answer.attempt.exam.subjectId,
      answer.attempt.exam.academicYearId,
    );
    if (dto.awardedPoints !== undefined && dto.awardedPoints > answer.question.points) {
      throw new DomainException(
        'INVALID_ANSWER_SCORE',
        `Awarded points cannot exceed the question maximum of ${answer.question.points}`,
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.answer.update({
        where: { id: answer.id },
        data: {
          awardedPoints: dto.awardedPoints,
          feedback: dto.feedback,
          teacherAnnotation: dto.teacherAnnotation,
          ...(dto.awardedPoints !== undefined
            ? { isCorrect: dto.awardedPoints >= answer.question.points }
            : {}),
        },
      });
      const aggregate = await tx.answer.aggregate({
        where: { attemptId: answer.attemptId, awardedPoints: { not: null } },
        _sum: { awardedPoints: true },
      });
      const score = aggregate._sum.awardedPoints ?? 0;
      const totalMarks = answer.attempt.exam.totalMarks || 1;
      await tx.examAttempt.update({
        where: { id: answer.attemptId },
        data: {
          score,
          percentage: Math.round((score / totalMarks) * 100),
          gradedAt: new Date(),
        },
      });
      return updated;
    });
  }

  async updateExamReleaseSettings(
    principal: AuthPrincipal,
    examId: string,
    dto: UpdateExamReleaseSettingsDto,
  ) {
    const exam = await this.prisma.exam.findFirst({
      where: {
        id: examId,
        deletedAt: null,
        class: { school: { organizationId: principal.activeOrganizationId ?? '' } },
      },
      select: {
        id: true,
        schoolId: true,
        classId: true,
        subjectId: true,
        academicYearId: true,
        status: true,
      },
    });
    if (!exam) throw new NotFoundException('Exam');
    await this.resourceAuth.assertSchoolScope(principal, exam.schoolId);
    await this.resourceAuth.assertTeacherAssignment(
      principal,
      exam.classId,
      exam.subjectId,
      exam.academicYearId,
    );
    if (!VISIBLE_EXAM_STATUSES.includes(exam.status as ExamStatus)) {
      throw new DomainException(
        'EXAM_NOT_PUBLISHED',
        'Release settings can only be changed after the examination is published',
        HttpStatus.CONFLICT,
      );
    }
    return this.prisma.exam.update({
      where: { id: exam.id },
      data: {
        showCorrectAnswers: dto.showCorrectAnswers,
        showExplanations: dto.showExplanations,
        markedPaperDownloadEnabled: dto.markedPaperDownloadEnabled,
        markingRubric:
          dto.markingRubric === undefined
            ? undefined
            : (dto.markingRubric as Prisma.InputJsonValue),
      },
    });
  }

  async listTranscriptAuthorizations(
    principal: AuthPrincipal,
    query: TranscriptAuthorizationQueryDto,
  ) {
    const schoolId = await this.assertAdminSchool(principal, query.schoolId);
    const now = new Date();
    const rows = await this.prisma.transcriptAuthorization.findMany({
      where: {
        schoolId,
        ...(query.studentId ? { studentId: query.studentId } : {}),
        ...(query.status && query.status !== 'ALL' && query.status !== 'EXPIRED'
          ? { status: query.status }
          : {}),
        ...(query.status === 'EXPIRED' ? { status: 'ACTIVE', expiresAt: { lte: now } } : {}),
      },
      include: {
        student: {
          select: { id: true, firstName: true, lastName: true, studentNumber: true },
        },
        academicYear: { select: { name: true } },
      },
      orderBy: { authorizedAt: 'desc' },
      take: 200,
    });
    return rows.map((row) => ({
      ...row,
      effectiveStatus:
        row.status === 'ACTIVE' && row.expiresAt && row.expiresAt <= now ? 'EXPIRED' : row.status,
    }));
  }

  async createTranscriptAuthorization(
    principal: AuthPrincipal,
    dto: CreateTranscriptAuthorizationDto,
  ) {
    const schoolId = await this.assertAdminSchool(principal, null);
    const student = await this.prisma.student.findFirst({
      where: { id: dto.studentId, schoolId, deletedAt: null },
      select: { id: true },
    });
    if (!student) {
      throw new DomainException(
        'INVALID_STUDENT',
        'The selected student does not belong to this school',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (dto.academicYearId) {
      const year = await this.prisma.academicYear.findFirst({
        where: { id: dto.academicYearId, schoolId },
        select: { id: true },
      });
      if (!year) {
        throw new DomainException(
          'INVALID_ACADEMIC_YEAR',
          'The selected academic year does not belong to this school',
          HttpStatus.BAD_REQUEST,
        );
      }
    }
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) {
      throw new DomainException(
        'INVALID_EXPIRY',
        'Transcript authorization expiry must be in the future',
        HttpStatus.BAD_REQUEST,
      );
    }
    return this.prisma.transcriptAuthorization.create({
      data: {
        schoolId,
        studentId: dto.studentId,
        academicYearId: dto.academicYearId,
        referenceNumber: this.reference('TA'),
        status: 'ACTIVE',
        authorizedById: principal.userId,
        expiresAt,
        note: dto.note,
      },
    });
  }

  async revokeTranscriptAuthorization(principal: AuthPrincipal, id: string) {
    const authorization = await this.prisma.transcriptAuthorization.findFirst({
      where: {
        id,
        school: { organizationId: principal.activeOrganizationId ?? '' },
      },
      select: { id: true, schoolId: true },
    });
    if (!authorization) throw new NotFoundException('Transcript authorization');
    await this.resourceAuth.assertSchoolScope(principal, authorization.schoolId);
    return this.prisma.transcriptAuthorization.update({
      where: { id: authorization.id },
      data: { status: 'REVOKED' },
    });
  }
}
