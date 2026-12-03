import { api } from '@/lib/api/client';
import { downloadBlob } from '@/lib/api/download';
import type {
  StudentAppealAttachment,
  StudentAppealDetail,
  StudentAppealQueueResponse,
  StudentAppealsResponse,
  StudentAppealCategory,
  StudentAppealResultType,
  StudentAppealStatus,
  StudentAppealTargetOffice,
  StudentAssignmentView,
  StudentAttendanceView,
  StudentCalendarSource,
  StudentDashboardOverview,
  StudentMessagesResponse,
  StudentRequestsResponse,
  StudentResultsOverview,
  MarkedPaper,
  ReleasedPaperSummary,
  StudentScheduleActivityView,
  StudentScheduleNotificationsResponse,
  StudentScheduleResponse,
  StudentScheduleView,
  StudentTeacherContact,
  StudentTimetableResponse,
} from '@/lib/api/domain';

export interface StudentScheduleParams {
  [key: string]: unknown;
  view?: StudentScheduleView;
  date?: string;
  rotationWeek?: number;
  variant?: string;
}

export const studentPortalApi = {
  overview: () => api.get<StudentDashboardOverview>('/student-portal/overview'),
  assignments: () => api.get<StudentAssignmentView[]>('/student-portal/assignments'),
  submitAssignment: (assignmentId: string, content: string) =>
    api.post(`/student-portal/assignments/${assignmentId}/submit`, { content }),
  timetable: () => api.get<StudentTimetableResponse>('/student-portal/timetable'),
  schedule: (params: StudentScheduleParams = {}) =>
    api.get<StudentScheduleResponse>('/student-portal/schedule', { query: params }),
  scheduleActivities: (params: StudentScheduleParams = {}) =>
    api.get<StudentScheduleActivityView[]>('/student-portal/schedule/activities', {
      query: params,
    }),
  scheduleNotifications: () =>
    api.get<StudentScheduleNotificationsResponse>('/student-portal/schedule/notifications'),
  markScheduleNotificationRead: (id: string) =>
    api.post(`/student-portal/schedule/notifications/${id}/read`),
  addCalendarItem: (payload: { source: StudentCalendarSource; sourceId: string }) =>
    api.post('/student-portal/schedule/calendar', payload),
  removeCalendarItem: (id: string) => api.delete(`/student-portal/schedule/calendar/${id}`),
  exportSchedule: (params: StudentScheduleParams, format: 'csv' | 'ics') =>
    downloadBlob('/student-portal/schedule/export', { query: { ...params, format } }),
  attendance: () => api.get<StudentAttendanceView>('/student-portal/attendance'),
  results: () => api.get<StudentResultsOverview>('/student-portal/results'),
  resultPapers: () => api.get<{ items: ReleasedPaperSummary[] }>('/student-portal/results/papers'),
  resultPaper: (attemptId: string) =>
    api.get<MarkedPaper>(`/student-portal/results/papers/${attemptId}`),
  exportReportCard: (academicYearId?: string) =>
    downloadBlob('/student-portal/results/report-card', { query: { academicYearId } }),
  exportTranscript: (academicYearId?: string) =>
    downloadBlob('/student-portal/results/transcript', { query: { academicYearId } }),
  exportMarkedPaper: (attemptId: string) =>
    downloadBlob(`/student-portal/results/papers/${attemptId}/pdf`),
  teachers: () => api.get<StudentTeacherContact[]>('/student-portal/teachers'),
  messages: () => api.get<StudentMessagesResponse>('/student-portal/messages'),
  sendMessage: (teacherId: string, subject: string, body: string) =>
    api.post('/student-portal/messages', { teacherId, subject, body }),
  markMessageRead: (messageId: string) => api.post(`/student-portal/messages/${messageId}/read`),
  requests: () => api.get<StudentRequestsResponse>('/student-portal/requests'),
  createRequest: (payload: {
    category: string;
    subject: string;
    description: string;
    priority?: string;
  }) => api.post('/student-portal/requests', payload),
  appeals: () => api.get<StudentAppealsResponse>('/student-portal/appeals'),
  appeal: (id: string) => api.get<StudentAppealDetail>(`/student-portal/appeals/${id}`),
  createAppeal: (payload: {
    category: StudentAppealCategory;
    targetOffice: StudentAppealTargetOffice;
    resultType: StudentAppealResultType;
    resultId?: string;
    questionId?: string;
    resultTitle: string;
    originalResult?: string;
    requestedOutcome: string;
    reason: string;
    attachments?: StudentAppealAttachmentInput[];
    saveAsDraft?: boolean;
  }) => api.post<StudentAppealDetail>('/student-portal/appeals', payload),
  updateAppealDraft: (
    id: string,
    payload: {
      category?: StudentAppealCategory;
      targetOffice?: StudentAppealTargetOffice;
      resultType?: StudentAppealResultType;
      resultId?: string;
      questionId?: string;
      resultTitle?: string;
      originalResult?: string;
      requestedOutcome?: string;
      reason?: string;
      attachments?: StudentAppealAttachmentInput[];
    },
  ) => api.patch<StudentAppealDetail>(`/student-portal/appeals/${id}`, payload),
  submitAppeal: (id: string) =>
    api.post<StudentAppealDetail>(`/student-portal/appeals/${id}/submit`),
  sendAppealMessage: (
    id: string,
    payload: { body: string; attachments?: StudentAppealAttachmentInput[] },
  ) => api.post(`/student-portal/appeals/${id}/messages`, payload),
  uploadAppealAttachment: (payload: {
    filename: string;
    mimeType: string;
    contentBase64: string;
  }) => api.post<StudentAppealAttachment>('/student-portal/appeals/attachments', payload),
  appealReviewQueue: (params: {
    status?: string;
    category?: string;
    search?: string;
    page?: number;
    pageSize?: number;
    assignedToMe?: 'true' | 'false';
  }) =>
    api.get<StudentAppealQueueResponse>('/student-portal/appeal-reviews/queue', {
      query: params,
    }),
  appealReview: (id: string) =>
    api.get<StudentAppealDetail>(`/student-portal/appeal-reviews/${id}`),
  sendAppealReviewMessage: (
    id: string,
    payload: { body: string; attachments?: StudentAppealAttachmentInput[]; isInternal?: boolean },
  ) => api.post(`/student-portal/appeal-reviews/${id}/messages`, payload),
  uploadAppealReviewAttachment: (payload: {
    filename: string;
    mimeType: string;
    contentBase64: string;
  }) => api.post<StudentAppealAttachment>('/student-portal/appeal-reviews/attachments', payload),
  transitionAppeal: (
    id: string,
    payload: {
      status: StudentAppealStatus;
      reviewNote?: string;
      decisionNote?: string;
      revisedResult?: string;
      revisedScore?: number;
      revisionReason?: string;
      assignedReviewerId?: string;
    },
  ) => api.patch<StudentAppealDetail>(`/student-portal/appeal-reviews/${id}/transition`, payload),
};

export interface StudentAppealAttachmentInput {
  key: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}
