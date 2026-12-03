-- CreateEnum
CREATE TYPE "CommunicationConversationType" AS ENUM ('DIRECT', 'SUBJECT_GROUP', 'DISCUSSION_SESSION');

-- CreateEnum
CREATE TYPE "CommunicationParticipantRole" AS ENUM ('STUDENT', 'TEACHER', 'ADMIN');

-- CreateEnum
CREATE TYPE "CommunicationMessageCategory" AS ENUM ('GENERAL', 'LESSON', 'ASSIGNMENT', 'RESULT', 'ASSISTANCE', 'FEEDBACK', 'ANNOUNCEMENT', 'SYSTEM');

-- CreateEnum
CREATE TYPE "CommunicationReportReason" AS ENUM ('ABUSE', 'HARASSMENT', 'THREAT', 'SPAM', 'INAPPROPRIATE_CONTENT', 'CONFIDENTIALITY', 'SAFETY', 'OTHER');

-- CreateEnum
CREATE TYPE "CommunicationReportStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "CommunicationConsultationStatus" AS ENUM ('REQUESTED', 'APPROVED', 'DECLINED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommunicationDiscussionStatus" AS ENUM ('SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED');

-- AlterTable
ALTER TABLE "AssessmentWeight" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TranscriptAuthorization" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "CommunicationConversation" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "type" "CommunicationConversationType" NOT NULL DEFAULT 'DIRECT',
    "title" TEXT,
    "subjectId" TEXT,
    "teacherId" TEXT,
    "studentId" TEXT,
    "classId" TEXT,
    "sectionId" TEXT,
    "directKey" TEXT,
    "createdById" TEXT NOT NULL,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "lastMessageAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "CommunicationConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationParticipant" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "CommunicationParticipantRole" NOT NULL DEFAULT 'STUDENT',
    "joinedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMPTZ(6),
    "lastReadMessageId" TEXT,
    "isMuted" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CommunicationParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "category" "CommunicationMessageCategory" NOT NULL DEFAULT 'GENERAL',
    "attachments" JSONB NOT NULL DEFAULT '[]',
    "isPinned" BOOLEAN NOT NULL DEFAULT false,
    "pinnedAt" TIMESTAMPTZ(6),
    "pinnedById" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMPTZ(6),

    CONSTRAINT "CommunicationMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationMessageReceipt" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deliveredAt" TIMESTAMPTZ(6),
    "readAt" TIMESTAMPTZ(6),

    CONSTRAINT "CommunicationMessageReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationReport" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT,
    "reportedById" TEXT NOT NULL,
    "reportedUserId" TEXT,
    "reason" "CommunicationReportReason" NOT NULL,
    "details" TEXT,
    "status" "CommunicationReportStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToId" TEXT,
    "resolutionNote" TEXT,
    "resolvedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CommunicationReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationBlock" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "blockerId" TEXT NOT NULL,
    "blockedUserId" TEXT NOT NULL,
    "reason" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CommunicationBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationOfficeHour" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subjectId" TEXT,
    "dayOfWeek" INTEGER NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CommunicationOfficeHour_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationConsultation" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subjectId" TEXT,
    "requestedById" TEXT NOT NULL,
    "scheduledAt" TIMESTAMPTZ(6) NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "mode" TEXT NOT NULL DEFAULT 'IN_PERSON',
    "location" TEXT,
    "topic" TEXT NOT NULL,
    "status" "CommunicationConsultationStatus" NOT NULL DEFAULT 'REQUESTED',
    "responseNote" TEXT,
    "conversationId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CommunicationConsultation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommunicationDiscussionSession" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "sectionId" TEXT,
    "conversationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "startsAt" TIMESTAMPTZ(6) NOT NULL,
    "endsAt" TIMESTAMPTZ(6) NOT NULL,
    "status" "CommunicationDiscussionStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "CommunicationDiscussionSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationConversation_directKey_key" ON "CommunicationConversation"("directKey");

-- CreateIndex
CREATE INDEX "CommunicationConversation_schoolId_lastMessageAt_idx" ON "CommunicationConversation"("schoolId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "CommunicationConversation_schoolId_type_idx" ON "CommunicationConversation"("schoolId", "type");

-- CreateIndex
CREATE INDEX "CommunicationConversation_subjectId_idx" ON "CommunicationConversation"("subjectId");

-- CreateIndex
CREATE INDEX "CommunicationConversation_teacherId_idx" ON "CommunicationConversation"("teacherId");

-- CreateIndex
CREATE INDEX "CommunicationConversation_studentId_idx" ON "CommunicationConversation"("studentId");

-- CreateIndex
CREATE INDEX "CommunicationConversation_classId_idx" ON "CommunicationConversation"("classId");

-- CreateIndex
CREATE INDEX "CommunicationParticipant_userId_idx" ON "CommunicationParticipant"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationParticipant_conversationId_userId_key" ON "CommunicationParticipant"("conversationId", "userId");

-- CreateIndex
CREATE INDEX "CommunicationMessage_conversationId_createdAt_idx" ON "CommunicationMessage"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "CommunicationMessage_conversationId_isPinned_idx" ON "CommunicationMessage"("conversationId", "isPinned");

-- CreateIndex
CREATE INDEX "CommunicationMessage_senderId_idx" ON "CommunicationMessage"("senderId");

-- CreateIndex
CREATE INDEX "CommunicationMessageReceipt_userId_readAt_idx" ON "CommunicationMessageReceipt"("userId", "readAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationMessageReceipt_messageId_userId_key" ON "CommunicationMessageReceipt"("messageId", "userId");

-- CreateIndex
CREATE INDEX "CommunicationReport_schoolId_status_idx" ON "CommunicationReport"("schoolId", "status");

-- CreateIndex
CREATE INDEX "CommunicationReport_reportedById_idx" ON "CommunicationReport"("reportedById");

-- CreateIndex
CREATE INDEX "CommunicationReport_reportedUserId_idx" ON "CommunicationReport"("reportedUserId");

-- CreateIndex
CREATE INDEX "CommunicationBlock_schoolId_blockedUserId_idx" ON "CommunicationBlock"("schoolId", "blockedUserId");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationBlock_schoolId_blockerId_blockedUserId_key" ON "CommunicationBlock"("schoolId", "blockerId", "blockedUserId");

-- CreateIndex
CREATE INDEX "CommunicationOfficeHour_schoolId_teacherId_dayOfWeek_idx" ON "CommunicationOfficeHour"("schoolId", "teacherId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "CommunicationConsultation_schoolId_teacherId_status_idx" ON "CommunicationConsultation"("schoolId", "teacherId", "status");

-- CreateIndex
CREATE INDEX "CommunicationConsultation_studentId_status_idx" ON "CommunicationConsultation"("studentId", "status");

-- CreateIndex
CREATE INDEX "CommunicationConsultation_scheduledAt_idx" ON "CommunicationConsultation"("scheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommunicationDiscussionSession_conversationId_key" ON "CommunicationDiscussionSession"("conversationId");

-- CreateIndex
CREATE INDEX "CommunicationDiscussionSession_schoolId_startsAt_idx" ON "CommunicationDiscussionSession"("schoolId", "startsAt");

-- CreateIndex
CREATE INDEX "CommunicationDiscussionSession_classId_startsAt_idx" ON "CommunicationDiscussionSession"("classId", "startsAt");

-- CreateIndex
CREATE INDEX "CommunicationDiscussionSession_teacherId_status_idx" ON "CommunicationDiscussionSession"("teacherId", "status");

-- AddForeignKey
ALTER TABLE "CommunicationConversation" ADD CONSTRAINT "CommunicationConversation_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConversation" ADD CONSTRAINT "CommunicationConversation_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConversation" ADD CONSTRAINT "CommunicationConversation_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationParticipant" ADD CONSTRAINT "CommunicationParticipant_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "CommunicationConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationParticipant" ADD CONSTRAINT "CommunicationParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationMessage" ADD CONSTRAINT "CommunicationMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "CommunicationConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationMessage" ADD CONSTRAINT "CommunicationMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationMessageReceipt" ADD CONSTRAINT "CommunicationMessageReceipt_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CommunicationMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationMessageReceipt" ADD CONSTRAINT "CommunicationMessageReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationReport" ADD CONSTRAINT "CommunicationReport_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationReport" ADD CONSTRAINT "CommunicationReport_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "CommunicationConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationReport" ADD CONSTRAINT "CommunicationReport_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "CommunicationMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationBlock" ADD CONSTRAINT "CommunicationBlock_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationOfficeHour" ADD CONSTRAINT "CommunicationOfficeHour_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationOfficeHour" ADD CONSTRAINT "CommunicationOfficeHour_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationOfficeHour" ADD CONSTRAINT "CommunicationOfficeHour_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConsultation" ADD CONSTRAINT "CommunicationConsultation_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConsultation" ADD CONSTRAINT "CommunicationConsultation_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConsultation" ADD CONSTRAINT "CommunicationConsultation_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationConsultation" ADD CONSTRAINT "CommunicationConsultation_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "CommunicationConversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationDiscussionSession" ADD CONSTRAINT "CommunicationDiscussionSession_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationDiscussionSession" ADD CONSTRAINT "CommunicationDiscussionSession_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "Teacher"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationDiscussionSession" ADD CONSTRAINT "CommunicationDiscussionSession_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommunicationDiscussionSession" ADD CONSTRAINT "CommunicationDiscussionSession_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "CommunicationConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
