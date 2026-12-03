import { api } from '@/lib/api/client';
import type {
  CommunicationAttachment,
  CommunicationConsultation,
  CommunicationConversationDetail,
  CommunicationConversationSummary,
  CommunicationMessageCategory,
  CommunicationOfficeHour,
  CommunicationPaginated,
  CommunicationReportReason,
  CommunicationReportStatus,
  CommunicationReportView,
  CommunicationSession,
  CommunicationUploadResult,
  StudentCommunicationOverview,
  TeacherCommunicationOverview,
} from '@/lib/api/domain';

export interface MessagePayload {
  body?: string;
  category?: CommunicationMessageCategory;
  attachments?: Array<Pick<CommunicationAttachment, 'key' | 'name' | 'mimeType' | 'sizeBytes' | 'isVoice'>>;
}

export type ConversationQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
} & Record<string, unknown>;

export const studentCommunicationApi = {
  overview: () =>
    api.get<StudentCommunicationOverview>('/student-portal/communication/overview'),
  conversations: (params: ConversationQuery = {}) =>
    api.get<CommunicationPaginated<CommunicationConversationSummary>>(
      '/student-portal/communication/conversations',
      { query: params },
    ),
  conversation: (id: string, params: ConversationQuery = {}) =>
    api.get<CommunicationConversationDetail>(
      `/student-portal/communication/conversations/${id}`,
      { query: { pageSize: 100, ...params } },
    ),
  createConversation: (payload: {
    teacherId: string;
    subjectId?: string;
    initialMessage?: string;
    category?: CommunicationMessageCategory;
  }) =>
    api.post<CommunicationConversationSummary>(
      '/student-portal/communication/conversations',
      payload,
    ),
  sendMessage: (id: string, payload: MessagePayload) =>
    api.post(`/student-portal/communication/conversations/${id}/messages`, payload),
  markRead: (id: string) =>
    api.post(`/student-portal/communication/conversations/${id}/read`),
  officeHours: () =>
    api.get<CommunicationOfficeHour[]>('/student-portal/communication/office-hours'),
  consultations: () =>
    api.get<CommunicationConsultation[]>('/student-portal/communication/consultations'),
  requestConsultation: (payload: {
    teacherId: string;
    subjectId?: string;
    scheduledAt: string;
    durationMinutes?: number;
    mode?: string;
    location?: string;
    topic: string;
  }) =>
    api.post<CommunicationConsultation>('/student-portal/communication/consultations', payload),
  cancelConsultation: (id: string) =>
    api.post(`/student-portal/communication/consultations/${id}/cancel`),
  uploadAttachment: (payload: {
    filename: string;
    mimeType: string;
    contentBase64: string;
    isVoice?: boolean;
  }) => api.post<CommunicationUploadResult>('/student-portal/communication/attachments', payload),
  reportMessage: (
    id: string,
    payload: { reason: CommunicationReportReason; details?: string; blockUser?: boolean },
  ) => api.post(`/student-portal/communication/messages/${id}/report`, payload),
  blockUser: (userId: string) =>
    api.post(`/student-portal/communication/blocks/${userId}`),
  unblockUser: (userId: string) =>
    api.delete(`/student-portal/communication/blocks/${userId}`),
};

export const teacherCommunicationApi = {
  overview: () =>
    api.get<TeacherCommunicationOverview>('/teacher-communication/overview'),
  conversations: (params: ConversationQuery = {}) =>
    api.get<CommunicationPaginated<CommunicationConversationSummary>>(
      '/teacher-communication/conversations',
      { query: params },
    ),
  conversation: (id: string, params: ConversationQuery = {}) =>
    api.get<CommunicationConversationDetail>(`/teacher-communication/conversations/${id}`, {
      query: { pageSize: 100, ...params },
    }),
  sendMessage: (id: string, payload: MessagePayload) =>
    api.post(`/teacher-communication/conversations/${id}/messages`, payload),
  markRead: (id: string) =>
    api.post(`/teacher-communication/conversations/${id}/read`),
  pinMessage: (conversationId: string, messageId: string) =>
    api.post(
      `/teacher-communication/conversations/${conversationId}/messages/${messageId}/pin`,
    ),
  unpinMessage: (conversationId: string, messageId: string) =>
    api.delete(
      `/teacher-communication/conversations/${conversationId}/messages/${messageId}/pin`,
    ),
  createGroup: (payload: {
    subjectId: string;
    classId: string;
    sectionId?: string;
    title?: string;
  }) => api.post<CommunicationConversationSummary>('/teacher-communication/groups', payload),
  officeHours: () =>
    api.get<CommunicationOfficeHour[]>('/teacher-communication/office-hours'),
  createOfficeHour: (payload: {
    subjectId?: string;
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    mode?: string;
    location?: string;
    notes?: string;
    isActive?: boolean;
  }) => api.post('/teacher-communication/office-hours', payload),
  updateOfficeHour: (
    id: string,
    payload: {
      subjectId?: string;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      mode?: string;
      location?: string;
      notes?: string;
      isActive?: boolean;
    },
  ) => api.patch(`/teacher-communication/office-hours/${id}`, payload),
  deleteOfficeHour: (id: string) =>
    api.delete(`/teacher-communication/office-hours/${id}`),
  sessions: () => api.get<CommunicationSession[]>('/teacher-communication/sessions'),
  createSession: (payload: {
    subjectId: string;
    classId: string;
    sectionId?: string;
    title: string;
    description?: string;
    startsAt: string;
    endsAt: string;
  }) => api.post('/teacher-communication/sessions', payload),
  updateSessionStatus: (id: string, status: string) =>
    api.patch(`/teacher-communication/sessions/${id}/status`, { status }),
  consultations: () =>
    api.get<CommunicationConsultation[]>('/teacher-communication/consultations'),
  respondConsultation: (
    id: string,
    payload: { status: string; responseNote?: string; location?: string },
  ) => api.patch(`/teacher-communication/consultations/${id}`, payload),
  uploadAttachment: (payload: {
    filename: string;
    mimeType: string;
    contentBase64: string;
    isVoice?: boolean;
  }) => api.post<CommunicationUploadResult>('/teacher-communication/attachments', payload),
};

export const safeguardingCommunicationApi = {
  reports: (params: { status?: CommunicationReportStatus; search?: string; page?: number } = {}) =>
    api.get<CommunicationPaginated<CommunicationReportView>>('/safeguarding/communication/reports', {
      query: params,
    }),
  report: (id: string) =>
    api.get<CommunicationReportView>(`/safeguarding/communication/reports/${id}`),
  review: (
    id: string,
    payload: {
      status: CommunicationReportStatus;
      resolutionNote?: string;
      assignedToId?: string;
      lockConversation?: boolean;
    },
  ) => api.patch<CommunicationReportView>(`/safeguarding/communication/reports/${id}`, payload),
};
