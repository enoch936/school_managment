import { api } from '@/lib/api/client';
import type {
  StudentAppealsResponse,
  StudentAssignmentView,
  StudentAttendanceView,
  StudentDashboardOverview,
  StudentMessagesResponse,
  StudentRequestsResponse,
  StudentResultsResponse,
  StudentTeacherContact,
  StudentTimetableResponse,
} from '@/lib/api/domain';

export const studentPortalApi = {
  overview: () => api.get<StudentDashboardOverview>('/student-portal/overview'),
  assignments: () => api.get<StudentAssignmentView[]>('/student-portal/assignments'),
  submitAssignment: (assignmentId: string, content: string) =>
    api.post(`/student-portal/assignments/${assignmentId}/submit`, { content }),
  timetable: () => api.get<StudentTimetableResponse>('/student-portal/timetable'),
  attendance: () => api.get<StudentAttendanceView>('/student-portal/attendance'),
  results: () => api.get<StudentResultsResponse>('/student-portal/results'),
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
