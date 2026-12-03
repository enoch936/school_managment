import { AppealResultType, AppealStatus, AppealTargetOffice } from '@prisma/client';
import type { AuthPrincipal } from '../../common/interfaces/auth-principal.interface';
import { StudentAppealsService } from './student-appeals.service';
import type { ReviewAppealTransitionDto } from './dto/student-appeals.dto';

type AvailableTransitions = (
  kind: 'ADMIN' | 'TEACHER',
  status: AppealStatus,
  targetOffice: AppealTargetOffice,
) => AppealStatus[];

type ApplyGradeRevision = (
  tx: unknown,
  appeal: unknown,
  principal: AuthPrincipal,
  dto: ReviewAppealTransitionDto,
  actor: { name: string; role: string },
) => Promise<{ id: string; originalGrade: string | null; revisedGrade: string | null }>;

function service(): StudentAppealsService {
  return new StudentAppealsService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
}

const principal = { userId: 'admin-user' } as AuthPrincipal;

describe('StudentAppealsService', () => {
  it('does not allow teachers to make final decisions', () => {
    const appeals = service();
    const transitions = (
      appeals as unknown as { availableTransitions: AvailableTransitions }
    ).availableTransitions.bind(appeals);

    expect(
      transitions('TEACHER', AppealStatus.UNDER_TEACHER_REVIEW, AppealTargetOffice.TEACHER),
    ).toEqual([
      AppealStatus.FORWARDED_TO_EXAMINATION_OFFICER,
      AppealStatus.INFORMATION_REQUIRED,
    ]);
    expect(
      transitions('ADMIN', AppealStatus.UNDER_ADMINISTRATION_REVIEW, AppealTargetOffice.ADMINISTRATION),
    ).toContain(AppealStatus.APPROVED);
  });

  it('updates the published exam result and records an immutable revision', async () => {
    const tx = {
      examAttempt: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'attempt-1',
          examId: 'exam-1',
          score: 60,
          percentage: 60,
          exam: { totalMarks: 100 },
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      question: { findFirst: jest.fn() },
      answer: { findFirst: jest.fn() },
      appealGradeRevision: {
        create: jest.fn().mockResolvedValue({
          id: 'revision-1',
          originalGrade: '60/100 (60%)',
          revisedGrade: '70/100 (70%)',
        }),
      },
    };
    const appeal = {
      id: 'appeal-1',
      schoolId: 'school-1',
      studentId: 'student-1',
      resultType: AppealResultType.EXAM,
      resultId: 'attempt-1',
      questionId: null,
      originalResult: '60/100 (60%)',
    };
    const dto = {
      status: AppealStatus.APPROVED,
      revisedScore: 70,
      revisionReason: 'Marking error corrected after review',
    } as ReviewAppealTransitionDto;

    const appeals = service();
    const apply = (appeals as unknown as { applyGradeRevision: ApplyGradeRevision })
      .applyGradeRevision.bind(appeals);
    const revision = await apply(tx, appeal, principal, dto, {
      name: 'Exam Officer',
      role: 'examination_officer',
    });

    expect(tx.examAttempt.update).toHaveBeenCalledWith({
      where: { id: 'attempt-1' },
      data: {
        score: 70,
        percentage: 70,
        gradedAt: expect.any(Date),
        gradedById: 'admin-user',
      },
    });
    expect(tx.appealGradeRevision.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        appealId: 'appeal-1',
        schoolId: 'school-1',
        studentId: 'student-1',
        resultType: AppealResultType.EXAM,
        resultId: 'attempt-1',
        originalGrade: '60/100 (60%)',
        revisedGrade: '70/100 (70%)',
        reason: 'Marking error corrected after review',
        reviewerId: 'admin-user',
        approvedById: 'admin-user',
      }),
    });
    expect(revision).toEqual({
      id: 'revision-1',
      originalGrade: '60/100 (60%)',
      revisedGrade: '70/100 (70%)',
    });
  });
});
