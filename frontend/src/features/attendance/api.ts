import { api } from '@/lib/api/client';

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | 'HALF_DAY';
export type AttendanceMode = 'DAILY' | 'PERIOD';

export interface BulkAttendanceEntry {
  studentId: string;
  status: AttendanceStatus;
  minutesLate?: number;
  note?: string;
}

export interface BulkAttendancePayload {
  schoolId: string;
  classId?: string;
  date: string;
  period?: number;
  mode?: AttendanceMode;
  entries: BulkAttendanceEntry[];
}

export interface BulkAttendanceResult {
  recorded: number;
  updated?: number;
}

export const attendanceApi = {
  recordBulk: (payload: BulkAttendancePayload) =>
    api.post<BulkAttendanceResult>('/attendance/bulk', payload),
};
