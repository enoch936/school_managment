import { api } from '@/lib/api/client';
import type { AcademicYear, ClassEntity, Subject } from '@/lib/api/domain';

export type AcademicYearInput = {
  schoolId: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent?: boolean;
};

export type ClassInput = {
  schoolId: string;
  academicYearId: string;
  campusId?: string;
  name: string;
  capacity?: number;
};

export type SubjectInput = {
  schoolId: string;
  code: string;
  name: string;
  isCore?: boolean;
};

export const academicsApi = {
  listYears: (schoolId?: string) =>
    api.get<AcademicYear[]>('/academic-years', { query: { pageSize: 50, schoolId } }),
  createYear: (payload: AcademicYearInput) => api.post<AcademicYear>('/academic-years', payload),
  updateYear: (id: string, payload: Partial<AcademicYearInput>) =>
    api.patch<AcademicYear>(`/academic-years/${id}`, payload),

  listClasses: (schoolId?: string) =>
    api.get<ClassEntity[]>('/classes', { query: { pageSize: 50, schoolId } }),
  createClass: (payload: ClassInput) => api.post<ClassEntity>('/classes', payload),
  updateClass: (id: string, payload: Partial<ClassInput>) =>
    api.patch<ClassEntity>(`/classes/${id}`, payload),

  listSubjects: (schoolId?: string) =>
    api.get<Subject[]>('/subjects', { query: { pageSize: 50, schoolId } }),
  createSubject: (payload: SubjectInput) => api.post<Subject>('/subjects', payload),
  updateSubject: (id: string, payload: Partial<SubjectInput>) =>
    api.patch<Subject>(`/subjects/${id}`, payload),
};
