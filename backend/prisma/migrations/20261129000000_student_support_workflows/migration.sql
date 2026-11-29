CREATE TYPE "ServiceRequestStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'WAITING_FOR_STUDENT', 'RESOLVED', 'REJECTED', 'CLOSED');
CREATE TYPE "ServiceRequestCategory" AS ENUM ('ACADEMIC', 'ATTENDANCE', 'DOCUMENT', 'TRANSPORT', 'LIBRARY', 'TECHNOLOGY', 'SAFETY', 'COUNSELING', 'FINANCIAL', 'OTHER');
CREATE TYPE "AppealStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUIRED', 'APPROVED', 'REJECTED', 'CLOSED');
CREATE TYPE "AppealResultType" AS ENUM ('EXAM', 'ASSIGNMENT', 'ATTENDANCE', 'OTHER');

CREATE TABLE "StudentServiceRequest" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "category" "ServiceRequestCategory" NOT NULL DEFAULT 'OTHER',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ServiceRequestStatus" NOT NULL DEFAULT 'OPEN',
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMPTZ(6),
    "resolvedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StudentServiceRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentAppeal" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "resultType" "AppealResultType" NOT NULL,
    "resultId" TEXT,
    "resultTitle" TEXT NOT NULL,
    "originalResult" TEXT,
    "requestedOutcome" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'SUBMITTED',
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "reviewNote" TEXT,
    "reviewerId" TEXT,
    "decisionNote" TEXT,
    "revisedResult" TEXT,
    "decidedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StudentAppeal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StudentServiceRequest_referenceNumber_key" ON "StudentServiceRequest"("referenceNumber");
CREATE INDEX "StudentServiceRequest_studentId_status_idx" ON "StudentServiceRequest"("studentId", "status");
CREATE INDEX "StudentServiceRequest_schoolId_status_idx" ON "StudentServiceRequest"("schoolId", "status");
CREATE UNIQUE INDEX "StudentAppeal_referenceNumber_key" ON "StudentAppeal"("referenceNumber");
CREATE INDEX "StudentAppeal_studentId_status_idx" ON "StudentAppeal"("studentId", "status");
CREATE INDEX "StudentAppeal_schoolId_status_idx" ON "StudentAppeal"("schoolId", "status");

ALTER TABLE "StudentServiceRequest" ADD CONSTRAINT "StudentServiceRequest_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentServiceRequest" ADD CONSTRAINT "StudentServiceRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentAppeal" ADD CONSTRAINT "StudentAppeal_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentAppeal" ADD CONSTRAINT "StudentAppeal_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
