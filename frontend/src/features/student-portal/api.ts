import { api } from '@/lib/api/client';
import { downloadBlob } from '@/lib/api/download';
import type {
  StudentAppealsResponse,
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
  createAppeal: (payload: {
    resultType: string;
    resultId?: string;
    resultTitle: string;
    originalResult?: string;
    requestedOutcome: string;
    reason: string;
  }) => api.post('/student-portal/appeals', payload),
};
