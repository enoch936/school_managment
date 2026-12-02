import { StudentResultsService, SubjectResultView } from './student-results.service';

type BuildSubject = (
  dataset: unknown,
  subjectId: string,
  assessments: unknown[],
) => SubjectResultView;

function assessment(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 'assessment',
    resultType: 'ASSIGNMENT',
    title: 'Assessment',
    subjectId: 'subject-math',
    subjectName: 'Mathematics',
    subjectCode: 'MATH',
    subjectCreditHours: 0,
    academicYearId: 'year-1',
    classId: 'class-1',
    termId: 'term-1',
    termName: 'Term 1',
    termSequence: 1,
    category: 'ASSIGNMENT',
    score: 0,
    maxScore: 10,
    percentage: 0,
    gradedAt: new Date('2026-01-01'),
    releaseStatus: 'RELEASED',
    downloadAvailable: false,
    ...overrides,
  };
}

function dataset(): Record<string, unknown> {
  return {
    enrollments: [],
    assessments: [],
    scale: {
      id: null,
      name: 'Test Scale',
      type: 'LETTER_GRADE',
      isDefault: true,
      bands: [
        { grade: 'A', minPercentage: 90, maxPercentage: 100, gpaValue: 4, description: 'A' },
        { grade: 'B', minPercentage: 80, maxPercentage: 89, gpaValue: 3, description: 'B' },
        { grade: 'C', minPercentage: 70, maxPercentage: 79, gpaValue: 2, description: 'C' },
        { grade: 'D', minPercentage: 60, maxPercentage: 69, gpaValue: 1, description: 'D' },
        { grade: 'F', minPercentage: 0, maxPercentage: 59, gpaValue: 0, description: 'F' },
      ],
    },
    weights: [
      {
        classId: null,
        subjectId: 'subject-math',
        academicYearId: 'year-1',
        termId: null,
        assessmentType: 'ASSIGNMENT',
        weight: 40,
      },
      {
        classId: null,
        subjectId: 'subject-math',
        academicYearId: 'year-1',
        termId: null,
        assessmentType: 'FINAL',
        weight: 60,
      },
    ],
  };
}

describe('StudentResultsService weighted results', () => {
  const service = new StudentResultsService(
    undefined as never,
    undefined as never,
    undefined as never,
  );
  const buildSubject = (service as unknown as { buildSubject: BuildSubject }).buildSubject.bind(
    service,
  );

  it('weights categories by total score and max score', () => {
    const result = buildSubject(dataset(), 'subject-math', [
      assessment({ id: 'a-1', score: 3, maxScore: 10, percentage: 30 }),
      assessment({ id: 'a-2', score: 10, maxScore: 10, percentage: 100 }),
      assessment({
        id: 'a-3',
        resultType: 'EXAM',
        title: 'Final',
        category: 'FINAL',
        score: 40,
        maxScore: 50,
        percentage: 80,
      }),
    ]);

    expect(result.subject).toBe('Mathematics');
    expect(result.percentage).toBe(74);
    expect(result.letterGrade).toBe('C');
    expect(result.gpa).toBe(2);
    expect(result.totalWeight).toBe(100);
    expect(result.creditHours).toBe(1);

    const assignments = result.categories.find((item) => item.category === 'ASSIGNMENT');
    expect(assignments).toMatchObject({ weight: 40, percentage: 65, contribution: 26, count: 2 });

    const final = result.categories.find((item) => item.category === 'FINAL');
    expect(final).toMatchObject({ weight: 60, percentage: 80, contribution: 48, count: 1 });

    const contributions = result.assessments.map((item) => item.weightedContribution);
    expect(contributions).toEqual([6, 20, 48]);
    expect(contributions.reduce((sum, value) => sum + value, 0)).toBe(result.percentage);
  });

  it('returns zero percentage when every category weight is zero', () => {
    const data = dataset();
    data.weights = [
      {
        classId: null,
        subjectId: 'subject-math',
        academicYearId: 'year-1',
        termId: null,
        assessmentType: 'ASSIGNMENT',
        weight: 0,
      },
      {
        classId: null,
        subjectId: 'subject-math',
        academicYearId: 'year-1',
        termId: null,
        assessmentType: 'FINAL',
        weight: 0,
      },
    ];

    const result = buildSubject(data, 'subject-math', [
      assessment({ id: 'a-1', score: 10, maxScore: 10, percentage: 100 }),
      assessment({
        id: 'a-2',
        resultType: 'EXAM',
        title: 'Final',
        category: 'FINAL',
        score: 50,
        maxScore: 50,
        percentage: 100,
      }),
    ]);

    expect(result.percentage).toBe(0);
    expect(result.totalWeight).toBe(0);
    expect(result.letterGrade).toBe('F');
  });
});
