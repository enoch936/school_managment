ALTER TABLE "Exam" ADD COLUMN     "showCorrectAnswers" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "showExplanations" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "markedPaperDownloadEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "markingRubric" JSONB;

ALTER TABLE "Question" ADD COLUMN     "pageNumber" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "rubric" JSONB;

ALTER TABLE "ExamAttempt" ADD COLUMN     "feedback" TEXT,
ADD COLUMN     "markedPaperReleasedAt" TIMESTAMPTZ(6),
ADD COLUMN     "markedPaperReleasedById" TEXT;

ALTER TABLE "Answer" ADD COLUMN     "teacherAnnotation" TEXT;

CREATE TABLE "AssessmentWeight" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "classId" TEXT,
    "subjectId" TEXT NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "termId" TEXT,
    "assessmentType" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssessmentWeight_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TranscriptAuthorization" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "academicYearId" TEXT,
    "referenceNumber" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "authorizedById" TEXT,
    "authorizedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(6),
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TranscriptAuthorization_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssessmentWeight_scopeKey_key" ON "AssessmentWeight"("scopeKey");

CREATE INDEX "AssessmentWeight_schoolId_academicYearId_termId_idx" ON "AssessmentWeight"("schoolId", "academicYearId", "termId");

CREATE INDEX "AssessmentWeight_subjectId_idx" ON "AssessmentWeight"("subjectId");

CREATE INDEX "AssessmentWeight_classId_idx" ON "AssessmentWeight"("classId");

CREATE UNIQUE INDEX "TranscriptAuthorization_referenceNumber_key" ON "TranscriptAuthorization"("referenceNumber");

CREATE INDEX "TranscriptAuthorization_studentId_status_idx" ON "TranscriptAuthorization"("studentId", "status");

CREATE INDEX "TranscriptAuthorization_schoolId_status_idx" ON "TranscriptAuthorization"("schoolId", "status");

ALTER TABLE "AssessmentWeight" ADD CONSTRAINT "AssessmentWeight_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AssessmentWeight" ADD CONSTRAINT "AssessmentWeight_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AssessmentWeight" ADD CONSTRAINT "AssessmentWeight_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AssessmentWeight" ADD CONSTRAINT "AssessmentWeight_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AssessmentWeight" ADD CONSTRAINT "AssessmentWeight_termId_fkey" FOREIGN KEY ("termId") REFERENCES "Term"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TranscriptAuthorization" ADD CONSTRAINT "TranscriptAuthorization_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TranscriptAuthorization" ADD CONSTRAINT "TranscriptAuthorization_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TranscriptAuthorization" ADD CONSTRAINT "TranscriptAuthorization_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE SET NULL ON UPDATE CASCADE;
