'use client';

import { useEffect, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Plus } from 'lucide-react';
import { apiRequestWithMeta } from '@/lib/api/client';
import { attendanceApi, type AttendanceStatus } from '@/features/attendance/api';
import { academicsApi } from '@/features/academics/api';
import { studentsApi } from '@/features/students/api';
import { schoolsApi } from '@/features/schools/api';
import { useAuthStore } from '@/lib/auth/store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string;
  status: string;
  note: string | null;
}

const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'destructive' | 'secondary'> = {
  PRESENT: 'success',
  LATE: 'warning',
  ABSENT: 'destructive',
  EXCUSED: 'secondary',
  HALF_DAY: 'warning',
};

const bulkSchema = z.object({
  classId: z.string().min(1, 'Select a class'),
  date: z.string().min(1, 'Select a date'),
  mode: z.enum(['DAILY', 'PERIOD']),
  period: z.string(),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'HALF_DAY']),
        note: z.string(),
      }),
    )
    .min(1, 'No students found for this class'),
});

type BulkValues = z.infer<typeof bulkSchema>;

function BulkAttendanceModal({ schoolId, onClose }: { schoolId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const form = useForm<BulkValues>({
    resolver: zodResolver(bulkSchema),
    defaultValues: {
      classId: '',
      date: new Date().toISOString().slice(0, 10),
      mode: 'DAILY',
      period: '1',
      entries: [],
    },
  });
  const { replace } = useFieldArray({ control: form.control, name: 'entries' });
  const selectedClass = form.watch('classId');
  const selectedMode = form.watch('mode');

  const classesQuery = useQuery({
    queryKey: ['classes', schoolId],
    queryFn: () => academicsApi.listClasses(schoolId),
  });
  const studentsQuery = useQuery({
    queryKey: ['students', { classId: selectedClass, pageSize: 100 }],
    queryFn: () => studentsApi.list({ classId: selectedClass, pageSize: 100 }),
    enabled: Boolean(selectedClass),
  });

  useEffect(() => {
    if (!studentsQuery.data?.data) return;
    replace(
      studentsQuery.data.data.map((student) => ({
        studentId: student.id,
        status: 'PRESENT' as AttendanceStatus,
        note: '',
      })),
    );
  }, [studentsQuery.data, replace]);

  const mutation = useMutation({
    mutationFn: (values: BulkValues) =>
      attendanceApi.recordBulk({
        schoolId,
        classId: values.classId,
        date: values.date,
        mode: values.mode,
        period: values.mode === 'PERIOD' ? Number(values.period) : undefined,
        entries: values.entries.map((entry) => ({
          studentId: entry.studentId,
          status: entry.status,
          note: entry.note || undefined,
        })),
      }),
    onSuccess: () => {
      toast.success('Attendance recorded');
      void queryClient.invalidateQueries({ queryKey: ['attendance'] });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to record attendance'),
  });

  const students = studentsQuery.data?.data ?? [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <Card className="w-full max-w-3xl shadow-xl max-h-[90vh] flex flex-col">
        <CardHeader className="border-b">
          <CardTitle>Record bulk attendance</CardTitle>
        </CardHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
          noValidate
        >
          <CardContent className="flex-1 space-y-4 overflow-y-auto p-6">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="attendance-date">Date</Label>
                <Input id="attendance-date" type="date" {...form.register('date')} />
                {form.formState.errors.date && (
                  <p className="text-sm text-destructive">{form.formState.errors.date.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="attendance-class">Class</Label>
                <select
                  id="attendance-class"
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  {...form.register('classId')}
                >
                  <option value="">Select class</option>
                  {(classesQuery.data ?? []).map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.classId && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.classId.message}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="attendance-mode">Mode</Label>
                <select
                  id="attendance-mode"
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  {...form.register('mode')}
                >
                  <option value="DAILY">Daily</option>
                  <option value="PERIOD">Period</option>
                </select>
              </div>
              {selectedMode === 'PERIOD' && (
                <div className="space-y-1">
                  <Label htmlFor="attendance-period">Period</Label>
                  <Input
                    id="attendance-period"
                    type="number"
                    min={1}
                    {...form.register('period')}
                  />
                </div>
              )}
            </div>

            {form.formState.errors.entries?.message && (
              <p className="text-sm text-destructive">{form.formState.errors.entries.message}</p>
            )}
            {studentsQuery.isLoading && <Skeleton className="h-32 w-full" />}
            {selectedClass && !studentsQuery.isLoading && students.length === 0 && (
              <p className="text-sm text-muted-foreground">No students enrolled in this class.</p>
            )}
            {students.length > 0 && (
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {students.map((student, index) => (
                      <TableRow key={student.id}>
                        <input type="hidden" {...form.register(`entries.${index}.studentId`)} />
                        <TableCell className="text-sm">
                          {student.firstName} {student.lastName}
                          <span className="ml-2 font-mono text-xs text-muted-foreground">
                            {student.studentNumber}
                          </span>
                        </TableCell>
                        <TableCell>
                          <select
                            className="h-8 rounded-md border border-input bg-transparent px-2 text-sm"
                            {...form.register(`entries.${index}.status`)}
                          >
                            {(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'HALF_DAY'] as const).map(
                              (status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ),
                            )}
                          </select>
                        </TableCell>
                        <TableCell>
                          <Input
                            className="h-8"
                            placeholder="Optional note"
                            {...form.register(`entries.${index}.note`)}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
          <div className="flex justify-end gap-2 border-t p-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending || !schoolId}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save attendance
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

export default function AttendancePage() {
  const [page, setPage] = useState(1);
  const [dateFrom, setDateFrom] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);

  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeSchoolId = useAuthStore((s) => s.activeSchoolId);
  const canRecord = hasPermission('attendance:record');

  const schoolsQuery = useQuery({
    queryKey: ['schools'],
    queryFn: schoolsApi.list,
    enabled: canRecord && !activeSchoolId,
  });
  const schoolId = activeSchoolId ?? schoolsQuery.data?.[0]?.id ?? '';

  const query = useQuery({
    queryKey: ['attendance', { page, dateFrom }],
    queryFn: () =>
      apiRequestWithMeta<AttendanceRecord>('/attendance', {
        query: { page, pageSize: 20, dateFrom: dateFrom || undefined },
      }),
    placeholderData: (prev) => prev,
  });

  const rows = query.data?.data ?? [];
  const meta = query.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Attendance</h1>
          <p className="text-sm text-muted-foreground">Attendance records across your school.</p>
        </div>
        {canRecord && (
          <Button onClick={() => setShowBulkModal(true)} disabled={!schoolId}>
            <Plus className="mr-1.5 h-4 w-4" /> Record attendance
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base">{meta ? `${meta.total} records` : 'Records'}</CardTitle>
          <div className="flex items-center gap-2">
            <label htmlFor="dateFrom" className="text-sm text-muted-foreground">
              From
            </label>
            <Input
              id="dateFrom"
              type="date"
              className="w-40"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={4}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!query.isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-muted-foreground">
                    No attendance records found.
                  </TableCell>
                </TableRow>
              )}
              {rows.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>{new Date(record.date).toLocaleDateString()}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {record.studentId.slice(0, 8)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[record.status] ?? 'secondary'}>
                      {record.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{record.note ?? '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {meta && (
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!meta.hasPrevious}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">Page {meta.page}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={!meta.hasNext}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {showBulkModal && schoolId && (
        <BulkAttendanceModal schoolId={schoolId} onClose={() => setShowBulkModal(false)} />
      )}
    </div>
  );
}
