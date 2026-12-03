export type StudentStatus =
  'APPLICANT' | 'ACTIVE' | 'TRANSFERRED' | 'WITHDRAWN' | 'GRADUATED' | 'SUSPENDED';

export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'UNDISCLOSED';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  avatarUrl?: string | null;
  isPlatformAdmin: boolean;
  emailVerifiedAt?: string | null;
  lastLoginAt?: string | null;
}

export interface Membership {
  membershipId: string;
  organizationId: string;
  schoolId: string | null;
  campusId: string | null;
  roleKey: string | null;
  status: string;
}

export interface Principal {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  permissions: string[];
  memberships: Membership[];
  activeOrganizationId: string | null;
  activeSchoolId: string | null;
  activeCampusId: string | null;
  activeAcademicYearId: string | null;
  activeAcademicYearStatus: 'ACTIVE' | 'UPCOMING' | 'CLOSED' | 'ARCHIVED' | null;
  activeRoleKey: string | null;
}

export interface MeResponse {
  principal: Principal;
  user: AuthUser;
}

export interface Student {
  id: string;
  schoolId: string;
  campusId: string | null;
  studentNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  gender: Gender;
  dateOfBirth: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: StudentStatus;
  enrollmentDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface School {
  id: string;
  name: string;
  code: string;
  type: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  isActive: boolean;
  _count?: { campuses: number; students: number };
}

export interface AcademicYear {
  id: string;
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

export interface ClassEntity {
  id: string;
  schoolId: string;
  campusId: string | null;
  academicYearId: string;
  name: string;
  capacity: number;
  academicYear?: { id: string; name: string };
  _count?: { enrollments: number; sections: number };
}

export interface Subject {
  id: string;
  schoolId: string;
  code: string;
  name: string;
  creditHours: number | null;
  isCore: boolean;
}

export interface DashboardOverview {
  students: { total: number; active: number };
  teachers: number;
  classes: number;
  schools: number;
  finance: { currency: string; outstandingMinor: number; collectedMinor: number };
  attendanceToday: {
    total: number;
    present: number;
    rate: number;
    byStatus: Record<string, number>;
  };
}

export interface TrendPoint {
  label: string;
  value: number;
}

export interface StudentDashboardItem {
  id: string;
  title: string;
  subject?: string;
  dueAt?: string | null;
  startsAt?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  publishedAt?: string | null;
}

export interface StudentProfileView {
  studentNumber: string;
  name: string;
  status: string;
  school: string;
  academicYear: string | null;
  semester: string | null;
  gradeLevel: string | null;
  className: string | null;
  section: string | null;
}

export interface StudentMarkView {
  id: string;
  resultType: 'EXAM' | 'ASSIGNMENT';
  title: string;
  subject: string;
  score: number;
  maxScore: number;
  percentage: number;
  gradedAt: string | null;
  termId: string | null;
  termName: string | null;
  termSequence: number | null;
}

export interface StudentSubjectPerformance {
  subjectId: string;
  subject: string;
  gradedCount: number;
  averagePercentage: number;
  latestPercentage: number;
}

export interface StudentTermProgress {
  currentTerm: string | null;
  previousTerm: string | null;
  currentAverage: number | null;
  previousAverage: number | null;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'insufficient-data';
}

export interface StudentAssignmentView {
  id: string;
  title: string;
  subject: string;
  dueAt: string;
  maxScore: number;
  allowLate: boolean;
  submissionStatus: string | null;
  submittedAt: string | null;
  score: number | null;
  feedback: string | null;
  canSubmit: boolean;
}

export interface StudentTimetableView {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  subject: string;
  teacher: string | null;
  room: string | null;
}

export interface StudentAbsenceView {
  id: string;
  date: string;
  status: string;
  period: number;
  note: string | null;
}

export interface StudentAttendanceView {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  rate: number;
  byStatus: Record<string, number>;
  absences: StudentAbsenceView[];
}

export interface StudentTeacherContact {
  id: string;
  userId: string;
  name: string;
  subjects: string[];
}

export interface StudentMessageView {
  id: string;
  subject: string | null;
  body: string;
  teacher: string;
  readAt: string | null;
  createdAt: string;
}

export interface StudentRequestView {
  id: string;
  referenceNumber: string;
  category: string;
  priority: string;
  subject: string;
  description: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface StudentAppealView {
  id: string;
  referenceNumber: string;
  resultType: string;
  resultId: string | null;
  resultTitle: string;
  originalResult: string | null;
  requestedOutcome: string;
  reason: string;
  status: string;
  reviewNote: string | null;
  decisionNote: string | null;
  revisedResult: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export type StudentAppealCategory =
  | 'INCORRECT_EXAM_MARKING'
  | 'INCORRECT_ATTENDANCE_RECORD'
  | 'MISSING_EXAMINATION_MARK'
  | 'INCORRECT_ASSIGNMENT_MARK'
  | 'UNFAIR_GRADING'
  | 'EXAMINATION_IRREGULARITY'
  | 'TIMETABLE_CONFLICT'
  | 'ENROLLMENT_ERROR'
  | 'DISCIPLINARY_DECISION'
  | 'UNFAIR_TREATMENT'
  | 'OTHER_ACADEMIC_COMPLAINT';

export type StudentAppealStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'UNDER_TEACHER_REVIEW'
  | 'FORWARDED_TO_EXAMINATION_OFFICER'
  | 'UNDER_ADMINISTRATION_REVIEW'
  | 'INFORMATION_REQUIRED'
  | 'APPROVED'
  | 'REJECTED'
  | 'CLOSED';

export type StudentAppealTargetOffice = 'TEACHER' | 'EXAMINATION_OFFICE' | 'ADMINISTRATION';

export type StudentAppealResultType = 'EXAM' | 'ASSIGNMENT' | 'ATTENDANCE' | 'OTHER';

export interface StudentAppealAttachment {
  key: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  url: string | null;
}

export interface StudentAppealMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  attachments: StudentAppealAttachment[];
}

export interface StudentAppealStatusEvent {
  id: string;
  fromStatus: StudentAppealStatus | null;
  fromStatusLabel: string | null;
  toStatus: StudentAppealStatus;
  toStatusLabel: string;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface StudentAppealGradeRevision {
  id: string;
  resultType: StudentAppealResultType;
  resultId: string | null;
  questionId: string | null;
  originalGrade: string | null;
  revisedGrade: string | null;
  originalValue: unknown;
  revisedValue: unknown;
  reason: string;
  reviewerId: string;
  reviewerName: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: string;
  appliedAt: string;
  createdAt: string;
}

export interface StudentAppealSummary {
  id: string;
  referenceNumber: string;
  category: StudentAppealCategory;
  categoryLabel: string;
  targetOffice: StudentAppealTargetOffice;
  targetOfficeLabel: string;
  resultType: StudentAppealResultType;
  resultId: string | null;
  questionId: string | null;
  resultTitle: string;
  originalResult: string | null;
  requestedOutcome: string;
  reason: string;
  status: StudentAppealStatus;
  statusLabel: string;
  reviewNote: string | null;
  decisionNote: string | null;
  revisedResult: string | null;
  assignedReviewerId: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  closedAt: string | null;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentAppealDetail extends StudentAppealSummary {
  reviewerId: string | null;
  reviewerName: string | null;
  assignedReviewerName: string | null;
  decidedById: string | null;
  decidedByName: string | null;
  student: {
    firstName: string;
    lastName: string;
    studentNumber: string;
    userId: string | null;
  };
  attachments: StudentAppealAttachment[];
  messages: StudentAppealMessage[];
  statusEvents: StudentAppealStatusEvent[];
  gradeRevisions: StudentAppealGradeRevision[];
  canReply: boolean;
  availableTransitions: StudentAppealStatus[];
}

export interface StudentAppealableQuestion {
  id: string;
  sequence: number;
  pageNumber: number;
  prompt: string;
  points: number;
  awardedPoints: number | null;
}

export interface StudentAppealableResult {
  resultId: string;
  resultType: StudentAppealResultType;
  title: string;
  originalResult: string;
  questions: StudentAppealableQuestion[];
}

export interface StudentDashboardOverview {
  profile: StudentProfileView;
  attendance: StudentAttendanceView;
  performance: {
    gradedCount: number;
    averagePercentage: number;
    gpa: number;
    gpaScale: number;
    subjects: StudentSubjectPerformance[];
  };
  assignments: { upcoming: StudentDashboardItem[]; outstanding: StudentDashboardItem[] };
  exams: { upcoming: StudentDashboardItem[] };
  schedule: StudentTimetableView[];
  results: StudentMarkView[];
  announcements: StudentDashboardItem[];
  events: StudentDashboardItem[];
  inbox: { unreadMessages: number; unreadTeacherMessages: number; unreadNotifications: number };
  requests: { pending: number; items: StudentRequestView[] };
  appeals: { pending: number; items: StudentAppealView[] };
  warnings: string[];
  progress: StudentTermProgress;
  finance: { currency: string; outstandingMinor: number };
}

export interface StudentGradeBand {
  grade: string;
  minPercentage: number;
  maxPercentage: number;
  gpaValue?: number;
  description?: string;
}

export interface StudentGradingScale {
  id: string | null;
  name: string;
  type: string;
  isDefault: boolean;
  bands: StudentGradeBand[];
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

export type AssessmentCategory = 'ASSIGNMENT' | 'QUIZ' | 'MIDTERM' | 'FINAL' | 'PRACTICAL';

export interface StudentAssessmentBreakdown {
  id: string;
  resultType: 'EXAM' | 'ASSIGNMENT';
  title: string;
  category: AssessmentCategory;
  score: number;
  maxScore: number;
  percentage: number;
  weight: number;
  weightedContribution: number;
  gradedAt: string | null;
  termId: string | null;
  termName: string | null;
  releaseStatus: 'RELEASED' | 'NOT_RELEASED' | 'NOT_APPLICABLE';
  downloadAvailable: boolean;
}

export interface StudentCategoryBreakdown {
  category: AssessmentCategory;
  weight: number;
  percentage: number;
  contribution: number;
  count: number;
}

export interface StudentSubjectResult {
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
  assessments: StudentAssessmentBreakdown[];
  categories: StudentCategoryBreakdown[];
}

export interface StudentTermResult {
  termId: string;
  termName: string;
  sequence: number;
  isCurrent: boolean;
  startDate: string;
  endDate: string;
  percentage: number;
  gpa: number;
  letterGrade: string;
  gradeDescription: string;
  credits: number;
  subjects: StudentSubjectResult[];
}

export interface StudentYearResult {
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
  subjects: StudentSubjectResult[];
  terms: StudentTermResult[];
  gradedCount: number;
}

export interface StudentResultsProgress {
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
  releasedAt: string;
  downloadAvailable: boolean;
  showCorrectAnswers: boolean;
  showExplanations: boolean;
}

export interface MarkedPaperQuestion {
  id: string;
  sequence: number;
  pageNumber: number;
  type: string;
  prompt: string;
  points: number;
  awardedPoints: number | null;
  response: unknown;
  isCorrect: boolean | null;
  feedback: string | null;
  teacherAnnotation: string | null;
  rubric: unknown;
  correctAnswer?: unknown;
  explanation?: string | null;
}

export interface MarkedPaper extends ReleasedPaperSummary {
  studentName: string;
  studentNumber: string;
  feedback: string | null;
  markingRubric: unknown;
  pages: Array<{ pageNumber: number; questions: MarkedPaperQuestion[] }>;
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
  gradingScale: StudentGradingScale;
  subjects: StudentSubjectResult[];
  terms: StudentTermResult[];
  years: StudentYearResult[];
  assessments: StudentAssessmentBreakdown[];
  progress: StudentResultsProgress;
  papers: ReleasedPaperSummary[];
  transcriptAuthorization: {
    authorized: boolean;
    referenceNumber: string | null;
    expiresAt: string | null;
  };
}

export interface StudentTimetableResponse {
  today: number;
  entries: StudentTimetableView[];
}

export type StudentScheduleView = 'day' | 'week' | 'month' | 'exam-week';
export type StudentCalendarSource = 'SCHOOL_EVENT' | 'TIMETABLE' | 'EXAM' | 'ASSIGNMENT';

export interface StudentScheduleEntryView {
  id: string;
  date: string;
  dayOfWeek: number;
  periodNumber: number | null;
  startTime: string;
  endTime: string;
  subject: string;
  subjectCode: string | null;
  teacher: string | null;
  originalTeacher: string | null;
  room: string | null;
  originalRoom: string | null;
  teacherId: string | null;
  roomId: string | null;
  scheduleKind: 'REGULAR' | 'EXAM_WEEK' | 'ROTATING' | 'ALTERNATIVE';
  rotationWeek: number | null;
  variant: string | null;
  isCancelled: boolean;
  cancellationReason: string | null;
  hasRoomChange: boolean;
  hasSubstituteTeacher: boolean;
  changes: Array<{
    id: string;
    type: string;
    reason: string | null;
    publishedAt: string;
  }>;
}

export interface StudentScheduleExamView {
  id: string;
  title: string;
  subject: string;
  date: string;
  startsAt: string;
  endsAt: string | null;
  status: string;
}

export interface StudentScheduleAssignmentView {
  id: string;
  title: string;
  subject: string;
  dueAt: string;
  submissionStatus: string | null;
  daysUntilDue: number;
}

export interface StudentScheduleActivityView {
  source: StudentCalendarSource;
  sourceId: string;
  title: string;
  subtitle: string | null;
  startsAt: string | null;
  endsAt: string | null;
  saved: boolean;
}

export interface StudentCalendarItemView {
  id: string;
  source: StudentCalendarSource;
  sourceId: string;
  title: string;
  startsAt: string | null;
  endsAt: string | null;
}

export interface StudentScheduleNotificationView {
  id: string;
  type: string;
  title: string;
  body: string | null;
  readAt: string | null;
  createdAt: string;
  data: Record<string, unknown>;
}

export interface StudentScheduleConflictView {
  type: 'CLASS_OVERLAP' | 'TEACHER_OVERLAP' | 'ROOM_OVERLAP' | 'EXAM_OVERLAP';
  date: string;
  message: string;
  entryIds: string[];
}

export interface StudentFreePeriodView {
  date: string;
  startTime: string;
  endTime: string;
  minutes: number;
}

export interface StudentScheduleAnalytics {
  conflicts: StudentScheduleConflictView[];
  freePeriods: StudentFreePeriodView[];
  today: {
    date: string;
    completed: StudentScheduleEntryView[];
    ongoing: StudentScheduleEntryView[];
    remaining: StudentScheduleEntryView[];
  };
  countdown: {
    now: string;
    nextClass: (StudentScheduleEntryView & { minutesUntil: number; isOngoing: boolean }) | null;
  };
}

export interface StudentScheduleResponse {
  context: {
    studentId: string;
    schoolId: string;
    schoolName: string;
    schoolTimezone: string;
    studentName: string;
    className: string | null;
    sectionName: string | null;
    academicYearId: string | null;
    academicYearName: string | null;
    termId: string | null;
    termName: string | null;
    today: string;
    classId: string | null;
    sectionId: string | null;
  };
  view: StudentScheduleView;
  range: { from: string; to: string };
  rotation: {
    week: number;
    cycleLength: number;
    variant: string;
    variants: string[];
  };
  schoolDay: { start: string; end: string };
  entries: StudentScheduleEntryView[];
  exams: StudentScheduleExamView[];
  assignments: StudentScheduleAssignmentView[];
  activities: StudentScheduleActivityView[];
  calendarItems: StudentCalendarItemView[];
  notifications: StudentScheduleNotificationView[];
  analytics: StudentScheduleAnalytics;
}

export interface StudentScheduleNotificationsResponse {
  unreadCount: number;
  items: StudentScheduleNotificationView[];
}

export interface StudentMessagesResponse {
  unreadCount: number;
  items: StudentMessageView[];
}

export interface StudentRequestsResponse {
  pending: number;
  items: StudentRequestView[];
}

export interface StudentAppealsResponse {
  pending: number;
  items: StudentAppealSummary[];
  appealableResults: StudentAppealableResult[];
  categories: StudentAppealCategory[];
  targetOffices: StudentAppealTargetOffice[];
  statuses: StudentAppealStatus[];
  resultTypes: StudentAppealResultType[];
}

export interface StudentAppealQueueResponse {
  items: Array<
    StudentAppealSummary & {
      student: { id: string; name: string; studentNumber: string };
    }
  >;
  total: number;
  page: number;
  pageSize: number;
  counts: Record<string, number>;
  kind: 'ADMIN' | 'TEACHER';
}

// --- New Domain Modules ---

export interface Guardian {
  id: string;
  schoolId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string;
  address: string | null;
  occupation: string | null;
  students?: {
    student: {
      id: string;
      studentNumber: string;
      firstName: string;
      lastName: string;
    };
  }[];
}

export interface Exam {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  academicYearId: string;
  title: string;
  type: string;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ONGOING' | 'CLOSED' | 'GRADED' | 'ARCHIVED';
  totalMarks: number;
  passMark: number;
  startsAt: string | null;
  endsAt: string | null;
  class?: { id: string; name: string };
  subject?: { id: string; code: string; name: string };
  _count?: { attempts: number };
}

export interface Invoice {
  id: string;
  schoolId: string;
  invoiceNumber: string;
  issuedAt: string | null;
  dueDate: string | null;
  subtotalMinor: number;
  discountMinor: number;
  totalMinor: number;
  paidMinor: number;
  balanceMinor: number;
  status: 'DRAFT' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID' | 'REFUNDED';
  currency: string;
  student?: {
    id: string;
    studentNumber: string;
    firstName: string;
    lastName: string;
  };
}

export interface FinanceSummary {
  currency: string;
  totalInvoicedMinor: number;
  totalCollectedMinor: number;
  totalOutstandingMinor: number;
  collectionRate: number;
  totalInvoicesCount: number;
  overdueCount: number;
}

export interface Book {
  id: string;
  schoolId: string;
  title: string;
  author: string | null;
  isbn: string | null;
  category: string | null;
  publisher: string | null;
  publishedYear: number | null;
  copies?: { id: string; barcode: string; status: string }[];
  _count?: { copies: number };
}

export interface Loan {
  id: string;
  status: 'ACTIVE' | 'RETURNED' | 'OVERDUE' | 'LOST';
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  fineMinor: number;
  bookCopy?: {
    barcode?: string;
    book?: { title: string; author: string | null };
  };
  student?: {
    studentNumber: string;
    firstName: string;
    lastName: string;
  };
}

export interface Vehicle {
  id: string;
  schoolId: string;
  plateNumber: string;
  model: string | null;
  capacity: number;
  driverName: string | null;
  driverPhone: string | null;
  isActive: boolean;
  _count?: { routes: number };
}

export interface Route {
  id: string;
  schoolId: string;
  name: string;
  feeMinor: number;
  vehicle?: Vehicle | null;
  stops?: { id: string; name: string; sequence: number; scheduledAt: string | null }[];
  _count?: { assignments: number };
}

export interface EnrollmentReport {
  totalStudents: number;
  byGender: Record<string, number>;
  byStatus: Record<string, number>;
  byClass: Record<string, number>;
}

export interface AttendanceReport {
  totalRecords: number;
  attendanceRate: number;
  breakdown: Record<string, number>;
}

export interface FinanceReport {
  currency: string;
  totalInvoicedMinor: number;
  totalCollectedMinor: number;
  totalOutstandingMinor: number;
  collectionEfficiency: number;
  statusCounts: Record<string, number>;
}

export interface StaffMember {
  id: string;
  schoolId: string;
  campusId?: string | null;
  employeeCode: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  jobTitle?: string | null;
  email?: string | null;
  phone?: string | null;
  status: 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED' | 'TERMINATED';
  hireDate?: string | null;
  school?: { id: string; name: string };
}

export interface Teacher {
  id: string;
  schoolId: string;
  employeeCode: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  email?: string | null;
  phone?: string | null;
  qualification?: string | null;
  status: 'ACTIVE' | 'ON_LEAVE' | 'SUSPENDED' | 'TERMINATED';
  school?: { id: string; name: string };
  department?: { id: string; name: string } | null;
  assignments?: {
    id: string;
    subject?: { id: string; name: string; code: string };
  }[];
}

export interface TeacherAssignment {
  id: string;
  teacherId: string;
  subjectId: string;
  classId: string;
  sectionId?: string | null;
  academicYearId: string;
  subject?: { id: string; name: string; code: string };
  teacher?: { id: string; firstName: string; lastName: string };
}

export interface TimetableEntry {
  id: string;
  schoolId: string;
  academicYearId: string;
  termId?: string | null;
  classId: string;
  sectionId?: string | null;
  subjectId: string;
  teacherId?: string | null;
  roomId?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  class?: { id: string; name: string };
  section?: { id: string; name: string } | null;
  subject?: { id: string; name: string; code: string };
  teacher?: { id: string; firstName: string; lastName: string } | null;
  room?: { id: string; name: string } | null;
}

export interface Assignment {
  id: string;
  schoolId: string;
  classId: string;
  subjectId: string;
  teacherId?: string | null;
  title: string;
  description?: string | null;
  maxScore: number;
  dueAt: string;
  publishedAt?: string | null;
  allowLate: boolean;
  class?: { id: string; name: string };
  subject?: { id: string; name: string; code: string };
  _count?: { submissions: number };
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  content?: string | null;
  status: 'DRAFT' | 'SUBMITTED' | 'LATE' | 'GRADED' | 'RETURNED';
  submittedAt?: string | null;
  score?: number | null;
  feedback?: string | null;
  student?: {
    id: string;
    firstName: string;
    lastName: string;
    studentNumber: string;
  };
}

export interface DisciplineCase {
  id: string;
  schoolId: string;
  studentId: string;
  incidentDate: string;
  category: string;
  description: string;
  actionTaken?: string | null;
  status: string;
  student?: {
    id: string;
    firstName: string;
    lastName: string;
    studentNumber: string;
  };
}

export interface HealthRecord {
  id: string;
  schoolId: string;
  studentId: string;
  bloodType?: string | null;
  allergies?: string | null;
  conditions?: string | null;
  medications?: string | null;
  notes?: string | null;
  student?: {
    id: string;
    firstName: string;
    lastName: string;
    studentNumber: string;
  };
}

export type CommunicationConversationType = 'DIRECT' | 'SUBJECT_GROUP' | 'DISCUSSION_SESSION';
export type CommunicationParticipantRole = 'STUDENT' | 'TEACHER';
export type CommunicationMessageCategory =
  | 'GENERAL'
  | 'LESSON'
  | 'ASSIGNMENT'
  | 'RESULT'
  | 'ASSISTANCE'
  | 'FEEDBACK'
  | 'ANNOUNCEMENT'
  | 'SYSTEM';
export type CommunicationDeliveryState = 'SENT' | 'DELIVERED' | 'READ' | 'RECEIVED';
export type CommunicationReportReason =
  | 'HARASSMENT'
  | 'ABUSE'
  | 'THREAT'
  | 'INAPPROPRIATE_CONTENT'
  | 'SPAM'
  | 'OTHER';
export type CommunicationReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
export type CommunicationConsultationStatus =
  | 'REQUESTED'
  | 'APPROVED'
  | 'DECLINED'
  | 'COMPLETED'
  | 'CANCELLED';
export type CommunicationDiscussionStatus = 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';

export interface CommunicationPolicy {
  voiceMessages: boolean;
  fileSharing: boolean;
  broaderContact: boolean;
  groupDiscussions: boolean;
}

export interface CommunicationSubject {
  id: string;
  name: string;
  code: string;
}

export interface CommunicationTeacherContact {
  id: string;
  userId: string;
  name: string;
  subjects: CommunicationSubject[];
}

export interface CommunicationParticipant {
  id: string;
  name: string;
  role: CommunicationParticipantRole;
}

export interface CommunicationAttachment {
  key: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  url: string | null;
  isVoice: boolean;
}

export interface CommunicationMessageView {
  id: string;
  body: string;
  category: CommunicationMessageCategory;
  categoryLabel: string;
  attachments: CommunicationAttachment[];
  isPinned: boolean;
  pinnedAt: string | null;
  createdAt: string;
  sender: { id: string; name: string; isMine: boolean };
  deliveryState: CommunicationDeliveryState;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface CommunicationSessionSummary {
  id: string;
  status: CommunicationDiscussionStatus;
  startsAt: string;
  endsAt: string;
}

export interface CommunicationConversationSummary {
  id: string;
  type: CommunicationConversationType;
  title: string | null;
  subject: CommunicationSubject | null;
  teacherName: string | null;
  participants: CommunicationParticipant[];
  lastMessage: {
    id: string;
    body: string;
    category: CommunicationMessageCategory;
    senderName: string;
    createdAt: string;
  } | null;
  unreadCount: number;
  pinnedCount: number;
  isLocked: boolean;
  session: CommunicationSessionSummary | null;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface CommunicationConversationDetail extends CommunicationConversationSummary {
  participation: {
    role: CommunicationParticipantRole | null;
    lastReadAt: string | null;
    isMuted: boolean;
  };
  messages: CommunicationMessageView[];
  pinnedMessages: CommunicationMessageView[];
  messagesMeta: { page: number; pageSize: number; total: number; totalPages: number };
}

export interface CommunicationOfficeHour {
  id: string;
  dayOfWeek: number;
  dayLabel: string;
  startTime: string;
  endTime: string;
  mode: string;
  location: string | null;
  notes: string | null;
  isActive: boolean;
  subject: CommunicationSubject | null;
  teacherName: string | null;
}

export interface CommunicationConsultation {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  location: string | null;
  topic: string;
  status: CommunicationConsultationStatus;
  statusLabel: string;
  responseNote: string | null;
  createdAt: string;
  subject: string | null;
  teacherName: string | null;
}

export interface CommunicationSession {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string;
  status: CommunicationDiscussionStatus;
  classId: string;
  sectionId: string | null;
  subject: CommunicationSubject | null;
  conversation: { id: string; title: string | null; isLocked: boolean } | null;
}

export interface StudentCommunicationOverview {
  student: {
    id: string;
    name: string;
    className: string | null;
    sectionName: string | null;
  };
  policy: CommunicationPolicy;
  unreadNotifications: number;
  teachers: CommunicationTeacherContact[];
  conversations: CommunicationConversationSummary[];
  officeHours: CommunicationOfficeHour[];
  consultations: CommunicationConsultation[];
}

export interface TeacherCommunicationOverview {
  teacher: { id: string; userId: string; name: string };
  policy: CommunicationPolicy;
  unreadNotifications: number;
  assignments: Array<{
    subject: CommunicationSubject;
    class: { id: string; name: string };
    section: { id: string; name: string } | null;
  }>;
  conversations: CommunicationConversationSummary[];
  officeHours: CommunicationOfficeHour[];
  sessions: CommunicationSession[];
  consultations: CommunicationConsultation[];
}

export interface CommunicationReportView {
  id: string;
  schoolId: string;
  schoolName: string | null;
  conversationId: string;
  messageId: string | null;
  reason: string;
  details: string | null;
  status: CommunicationReportStatus;
  statusLabel: string;
  assignedToId: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; name: string };
  reportedUser: { id: string; name: string } | null;
  conversation: {
    id: string;
    type: CommunicationConversationType;
    title: string | null;
    subject: string | null;
    teacherName: string | null;
  } | null;
  reportedMessage: {
    id: string;
    body: string;
    category: CommunicationMessageCategory;
    categoryLabel: string;
    createdAt: string;
    attachments: CommunicationAttachment[];
  } | null;
}

export interface CommunicationUploadResult {
  key: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  isVoice: boolean;
  url: string | null;
}

export interface CommunicationPaginated<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
}
