-- Extend the appeal lifecycle while retaining legacy statuses for existing rows.
ALTER TYPE "AppealStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "AppealStatus" ADD VALUE IF NOT EXISTS 'UNDER_TEACHER_REVIEW';
ALTER TYPE "AppealStatus" ADD VALUE IF NOT EXISTS 'FORWARDED_TO_EXAMINATION_OFFICER';
ALTER TYPE "AppealStatus" ADD VALUE IF NOT EXISTS 'UNDER_ADMINISTRATION_REVIEW';

CREATE TYPE "AppealCategory" AS ENUM (
  'INCORRECT_EXAM_MARKING',
  'INCORRECT_ATTENDANCE_RECORD',
  'MISSING_EXAMINATION_MARK',
  'INCORRECT_ASSIGNMENT_MARK',
  'UNFAIR_GRADING',
  'EXAMINATION_IRREGULARITY',
  'TIMETABLE_CONFLICT',
  'ENROLLMENT_ERROR',
  'DISCIPLINARY_DECISION',
  'UNFAIR_TREATMENT',
  'OTHER_ACADEMIC_COMPLAINT'
);

CREATE TYPE "AppealTargetOffice" AS ENUM ('TEACHER', 'EXAMINATION_OFFICE', 'ADMINISTRATION');

ALTER TABLE "StudentAppeal"
ADD COLUMN "category" "AppealCategory" NOT NULL DEFAULT 'OTHER_ACADEMIC_COMPLAINT',
ADD COLUMN "targetOffice" "AppealTargetOffice" NOT NULL DEFAULT 'EXAMINATION_OFFICE',
ADD COLUMN "questionId" TEXT,
ADD COLUMN "assignedReviewerId" TEXT,
ADD COLUMN "submittedAt" TIMESTAMPTZ(6),
ADD COLUMN "decidedById" TEXT,
ADD COLUMN "closedAt" TIMESTAMPTZ(6),
ADD COLUMN "lastActivityAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "StudentAppeal_assignedReviewerId_status_idx" ON "StudentAppeal"("assignedReviewerId", "status");
CREATE INDEX "StudentAppeal_targetOffice_status_idx" ON "StudentAppeal"("targetOffice", "status");

CREATE TABLE "AppealMessage" (
  "id" TEXT NOT NULL,
  "appealId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "authorRole" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "attachments" JSONB NOT NULL DEFAULT '[]',
  "isInternal" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AppealMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AppealStatusEvent" (
  "id" TEXT NOT NULL,
  "appealId" TEXT NOT NULL,
  "fromStatus" "AppealStatus",
  "toStatus" "AppealStatus" NOT NULL,
  "actorId" TEXT,
  "actorName" TEXT,
  "actorRole" TEXT,
  "note" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AppealStatusEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AppealGradeRevision" (
  "id" TEXT NOT NULL,
  "appealId" TEXT NOT NULL,
  "schoolId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "resultType" "AppealResultType" NOT NULL,
  "resultId" TEXT,
  "questionId" TEXT,
  "originalGrade" TEXT,
  "revisedGrade" TEXT,
  "originalValue" JSONB,
  "revisedValue" JSONB,
  "reason" TEXT NOT NULL,
  "reviewerId" TEXT NOT NULL,
  "reviewerName" TEXT,
  "approvedById" TEXT,
  "approvedByName" TEXT,
  "approvedAt" TIMESTAMPTZ(6) NOT NULL,
  "appliedAt" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AppealGradeRevision_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AppealMessage_appealId_createdAt_idx" ON "AppealMessage"("appealId", "createdAt");
CREATE INDEX "AppealStatusEvent_appealId_createdAt_idx" ON "AppealStatusEvent"("appealId", "createdAt");
CREATE INDEX "AppealGradeRevision_appealId_idx" ON "AppealGradeRevision"("appealId");
CREATE INDEX "AppealGradeRevision_schoolId_resultType_resultId_idx" ON "AppealGradeRevision"("schoolId", "resultType", "resultId");

ALTER TABLE "AppealMessage" ADD CONSTRAINT "AppealMessage_appealId_fkey" FOREIGN KEY ("appealId") REFERENCES "StudentAppeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppealStatusEvent" ADD CONSTRAINT "AppealStatusEvent_appealId_fkey" FOREIGN KEY ("appealId") REFERENCES "StudentAppeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AppealGradeRevision" ADD CONSTRAINT "AppealGradeRevision_appealId_fkey" FOREIGN KEY ("appealId") REFERENCES "StudentAppeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
