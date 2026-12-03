/**
 * Central permission catalog. Permissions use the `resource:action` format and
 * are the single source of truth for authorization checks. Roles receive sets
 * of these keys (see prisma/seed.ts).
 */
export const PERMISSIONS = {
  // Platform / tenancy
  PLATFORM_MANAGE: 'platform:manage',
  ORGANIZATION_READ: 'organization:read',
  ORGANIZATION_MANAGE: 'organization:manage',
  SCHOOL_READ: 'school:read',
  SCHOOL_MANAGE: 'school:manage',
  CAMPUS_READ: 'campus:read',
  CAMPUS_MANAGE: 'campus:manage',

  // Users, roles, access
  USER_READ: 'user:read',
  USER_MANAGE: 'user:manage',
  ROLE_READ: 'role:read',
  ROLE_MANAGE: 'role:manage',

  // Academic structure
  ACADEMIC_YEAR_READ: 'academic-year:read',
  ACADEMIC_YEAR_MANAGE: 'academic-year:manage',
  ACADEMIC_YEAR_OVERRIDE: 'academics:override-closed-year',
  CLASS_READ: 'class:read',
  CLASS_MANAGE: 'class:manage',
  SUBJECT_READ: 'subject:read',
  SUBJECT_MANAGE: 'subject:manage',
  ADMISSION_READ: 'admission:read',
  ADMISSION_MANAGE: 'admission:manage',
  TIMETABLE_READ: 'timetable:read',
  TIMETABLE_MANAGE: 'timetable:manage',

  // People
  STUDENT_READ: 'student:read',
  STUDENT_MANAGE: 'student:manage',
  GUARDIAN_READ: 'guardian:read',
  GUARDIAN_MANAGE: 'guardian:manage',
  TEACHER_READ: 'teacher:read',
  TEACHER_MANAGE: 'teacher:manage',
  STAFF_READ: 'staff:read',
  STAFF_MANAGE: 'staff:manage',
  PROFILE_READ: 'profile:read',
  PROFILE_UPDATE_REQUEST: 'profile:update-request',
  DIGITAL_ID_READ: 'digital-id:read',
  PERSONAL_CALENDAR_READ: 'personal-calendar:read',
  PERSONAL_CALENDAR_MANAGE: 'personal-calendar:manage',

  // Operations
  ATTENDANCE_READ: 'attendance:read',
  ATTENDANCE_RECORD: 'attendance:record',
  ATTENDANCE_APPROVE: 'attendance:approve',
  ASSIGNMENT_READ: 'assignment:read',
  ASSIGNMENT_SUBMIT: 'assignment:submit',
  ASSIGNMENT_MANAGE: 'assignment:manage',
  EXAM_READ: 'exam:read',
  EXAM_MANAGE: 'exam:manage',
  EXAM_PAPER_READ: 'exam-paper:read',
  ANSWER_KEY_READ: 'answer-key:read',
  GRADE_READ: 'grade:read',
  GRADE_MANAGE: 'grade:manage',
  GRADE_PUBLISH: 'grade:publish',
  APPEAL_CREATE: 'appeal:create',
  APPEAL_READ: 'appeal:read',
  SERVICE_REQUEST_CREATE: 'service-request:create',
  SERVICE_REQUEST_READ: 'service-request:read',
  LEARNING_MATERIAL_READ: 'learning-material:read',

  // Finance
  FEE_READ: 'fee:read',
  FEE_MANAGE: 'fee:manage',
  FEE_WAIVER_REQUEST: 'fee-waiver:request',
  INVOICE_READ: 'invoice:read',
  INVOICE_MANAGE: 'invoice:manage',
  PAYMENT_READ: 'payment:read',
  PAYMENT_MANAGE: 'payment:manage',
  PAYROLL_READ: 'payroll:read',
  PAYROLL_MANAGE: 'payroll:manage',

  // Library / transport / inventory
  LIBRARY_READ: 'library:read',
  LIBRARY_RESERVE: 'library:reserve',
  LIBRARY_RENEW: 'library:renew',
  LIBRARY_REPORT: 'library:report',
  LIBRARY_MANAGE: 'library:manage',
  TRANSPORT_READ: 'transport:read',
  TRANSPORT_REQUEST: 'transport:request',
  TRANSPORT_MANAGE: 'transport:manage',
  INVENTORY_READ: 'inventory:read',
  INVENTORY_MANAGE: 'inventory:manage',

  // Communication
  ANNOUNCEMENT_READ: 'announcement:read',
  ANNOUNCEMENT_MANAGE: 'announcement:manage',
  MESSAGE_READ: 'message:read',
  MESSAGE_SEND: 'message:send',
  MESSAGE_REPORT: 'message:report',
  CLASS_REPRESENTATIVE_READ: 'class-representative:read',
  CLASS_DISCUSSION_READ: 'class-discussion:read',
  CLASS_DISCUSSION_WRITE: 'class-discussion:write',
  CLASS_DISCUSSION_MANAGE: 'class-discussion:manage',
  EVENT_READ: 'event:read',
  EVENT_REGISTER: 'event:register',
  CLUB_READ: 'club:read',
  CLUB_JOIN: 'club:join',
  STUDENT_COUNCIL_READ: 'student-council:read',
  ELECTION_VOTE: 'election:vote',
  POLL_VOTE: 'poll:vote',
  FEEDBACK_SUBMIT: 'feedback:submit',

  // Sensitive
  DISCIPLINE_READ: 'discipline:read',
  DISCIPLINE_MANAGE: 'discipline:manage',
  HEALTH_READ: 'health:read',
  HEALTH_MANAGE: 'health:manage',
  COUNSELING_REQUEST: 'counseling:request',
  SAFETY_REPORT: 'safety:report',
  SAFEGUARDING_REVIEW: 'safeguarding:review',

  // Reporting / audit / ops
  REPORT_READ: 'report:read',
  REPORT_EXPORT: 'report:export',
  AUDIT_READ: 'audit:read',
  DOCUMENT_READ: 'document:read',
  DOCUMENT_REQUEST: 'document:request',
  DOCUMENT_MANAGE: 'document:manage',
  NOTIFICATION_READ: 'notification:read',
  NOTIFICATION_MANAGE: 'notification:manage',
  GOAL_MANAGE: 'goal:manage',
  STUDY_PLAN_MANAGE: 'study-plan:manage',
  PORTFOLIO_MANAGE: 'portfolio:manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: string[] = Object.values(PERMISSIONS);
