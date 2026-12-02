CREATE TYPE "TimetableScheduleKind" AS ENUM ('REGULAR', 'EXAM_WEEK', 'ROTATING', 'ALTERNATIVE');

CREATE TYPE "TimetableChangeType" AS ENUM ('ROOM_CHANGE', 'CANCELLATION', 'SUBSTITUTE_TEACHER', 'TIME_CHANGE', 'SCHEDULE_PUBLISHED');

CREATE TYPE "StudentCalendarSource" AS ENUM ('SCHOOL_EVENT', 'TIMETABLE', 'EXAM', 'ASSIGNMENT');

ALTER TABLE "School" ADD COLUMN     "defaultDayStartTime" TEXT NOT NULL DEFAULT '08:00',
ADD COLUMN     "defaultDayEndTime" TEXT NOT NULL DEFAULT '17:00';

ALTER TABLE "TimetableEntry" ADD COLUMN     "periodNumber" INTEGER,
ADD COLUMN     "scheduleKind" "TimetableScheduleKind" NOT NULL DEFAULT 'REGULAR',
ADD COLUMN     "rotationWeek" INTEGER,
ADD COLUMN     "variant" TEXT,
ADD COLUMN     "effectiveFrom" DATE,
ADD COLUMN     "effectiveTo" DATE,
ADD COLUMN     "isCancelled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cancellationReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMPTZ(6),
ADD COLUMN     "roomChangeRoomId" TEXT,
ADD COLUMN     "roomChangeReason" TEXT,
ADD COLUMN     "roomChangeAt" TIMESTAMPTZ(6),
ADD COLUMN     "substituteTeacherId" TEXT,
ADD COLUMN     "substituteReason" TEXT,
ADD COLUMN     "substituteAt" TIMESTAMPTZ(6);

CREATE TABLE "TimetableChange" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "timetableEntryId" TEXT NOT NULL,
    "type" "TimetableChangeType" NOT NULL,
    "reason" TEXT,
    "effectiveDate" DATE,
    "previousData" JSONB NOT NULL DEFAULT '{}',
    "newData" JSONB NOT NULL DEFAULT '{}',
    "createdById" TEXT,
    "publishedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentCalendarItem" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "StudentCalendarSource" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(6),
    "endsAt" TIMESTAMPTZ(6),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentCalendarItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TimetableEntry_schoolId_effectiveFrom_effectiveTo_idx" ON "TimetableEntry"("schoolId", "effectiveFrom", "effectiveTo");

CREATE INDEX "TimetableEntry_scheduleKind_rotationWeek_variant_idx" ON "TimetableEntry"("scheduleKind", "rotationWeek", "variant");

CREATE INDEX "TimetableChange_schoolId_publishedAt_idx" ON "TimetableChange"("schoolId", "publishedAt");

CREATE INDEX "TimetableChange_timetableEntryId_idx" ON "TimetableChange"("timetableEntryId");

CREATE UNIQUE INDEX "StudentCalendarItem_studentId_source_sourceId_key" ON "StudentCalendarItem"("studentId", "source", "sourceId");

CREATE INDEX "StudentCalendarItem_userId_startsAt_idx" ON "StudentCalendarItem"("userId", "startsAt");

CREATE INDEX "StudentCalendarItem_schoolId_idx" ON "StudentCalendarItem"("schoolId");

ALTER TABLE "TimetableEntry" ADD CONSTRAINT "TimetableEntry_roomChangeRoomId_fkey" FOREIGN KEY ("roomChangeRoomId") REFERENCES "Room"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TimetableEntry" ADD CONSTRAINT "TimetableEntry_substituteTeacherId_fkey" FOREIGN KEY ("substituteTeacherId") REFERENCES "Teacher"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TimetableChange" ADD CONSTRAINT "TimetableChange_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TimetableChange" ADD CONSTRAINT "TimetableChange_timetableEntryId_fkey" FOREIGN KEY ("timetableEntryId") REFERENCES "TimetableEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentCalendarItem" ADD CONSTRAINT "StudentCalendarItem_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentCalendarItem" ADD CONSTRAINT "StudentCalendarItem_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudentCalendarItem" ADD CONSTRAINT "StudentCalendarItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Permission" ("id", "key", "description", "category", "createdAt")
SELECT gen_random_uuid()::text, 'personal-calendar:manage', 'Add and remove school activities from a personal calendar', 'personal-calendar', CURRENT_TIMESTAMP
WHERE NOT EXISTS (
  SELECT 1 FROM "Permission" WHERE "key" = 'personal-calendar:manage'
);

INSERT INTO "RolePermission" ("roleId", "permissionId", "createdAt")
SELECT r."id", p."id", CURRENT_TIMESTAMP
FROM "Role" r
JOIN "Permission" p ON p."key" = 'personal-calendar:manage'
WHERE r."isSystem" = true
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
