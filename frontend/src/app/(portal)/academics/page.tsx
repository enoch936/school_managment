'use client';

import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Pencil, Plus } from 'lucide-react';
import { academicsApi } from '@/features/academics/api';
import { schoolsApi } from '@/features/schools/api';
import type { AcademicYear, ClassEntity, Subject } from '@/lib/api/domain';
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

type EntityKind = 'year' | 'class' | 'subject';
type academicEntity = AcademicYear | ClassEntity | Subject;

function entitySchema(kind: EntityKind) {
  return z
    .object({
      name: z.string().min(1, 'Name is required'),
      startDate: z.string(),
      endDate: z.string(),
      academicYearId: z.string(),
      code: z.string(),
      capacity: z.string(),
      isCore: z.boolean(),
      isCurrent: z.boolean(),
    })
    .superRefine((values, ctx) => {
      if (kind === 'year' && (!values.startDate || !values.endDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startDate'],
          message: 'Start and end dates are required',
        });
      }
      if (kind === 'class' && !values.academicYearId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['academicYearId'],
          message: 'Select an academic year',
        });
      }
      if (kind === 'subject' && !values.code) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['code'],
          message: 'Subject code is required',
        });
      }
    });
}

type EntityFormValues = {
  name: string;
  startDate: string;
  endDate: string;
  academicYearId: string;
  code: string;
  capacity: string;
  isCore: boolean;
  isCurrent: boolean;
};

function defaultValues(kind: EntityKind, item: academicEntity | null): EntityFormValues {
  if (!item) {
    return {
      name: '',
      startDate: '',
      endDate: '',
      academicYearId: '',
      code: '',
      capacity: '',
      isCore: false,
      isCurrent: false,
    };
  }
  return {
    name: item.name,
    startDate: 'startDate' in item ? String(item.startDate).slice(0, 10) : '',
    endDate: 'endDate' in item ? String(item.endDate).slice(0, 10) : '',
    academicYearId: 'academicYearId' in item ? item.academicYearId : '',
    code: 'code' in item ? item.code : '',
    capacity: 'capacity' in item ? String(item.capacity) : '',
    isCore: 'isCore' in item ? item.isCore : false,
    isCurrent: 'isCurrent' in item ? item.isCurrent : false,
  };
}

function AcademicEntityModal({
  kind,
  item,
  schoolId,
  years,
  onClose,
}: {
  kind: EntityKind;
  item: academicEntity | null;
  schoolId: string;
  years: AcademicYear[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const form = useForm<EntityFormValues>({
    resolver: zodResolver(entitySchema(kind)),
    defaultValues: defaultValues(kind, item),
  });

  const queryKey =
    kind === 'year' ? ['academic-years'] : kind === 'class' ? ['classes'] : ['subjects'];

  const mutation = useMutation<academicEntity, Error, EntityFormValues>({
    mutationFn: (values: EntityFormValues) => {
      if (kind === 'year') {
        const payload = {
          schoolId,
          name: values.name,
          startDate: values.startDate,
          endDate: values.endDate,
          isCurrent: values.isCurrent,
        };
        return item && 'isCurrent' in item
          ? academicsApi.updateYear(item.id, payload)
          : academicsApi.createYear(payload);
      }
      if (kind === 'class') {
        const payload = {
          schoolId,
          academicYearId: values.academicYearId,
          name: values.name,
          capacity: values.capacity ? Number(values.capacity) : undefined,
        };
        return item && 'capacity' in item
          ? academicsApi.updateClass(item.id, payload)
          : academicsApi.createClass(payload);
      }
      const payload = {
        schoolId,
        code: values.code,
        name: values.name,
        isCore: values.isCore,
      };
      return item && 'code' in item
        ? academicsApi.updateSubject(item.id, payload)
        : academicsApi.createSubject(payload);
    },
    onSuccess: () => {
      toast.success(item ? 'Record updated' : 'Record created');
      void queryClient.invalidateQueries({ queryKey });
      onClose();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to save record'),
  });

  const titles: Record<EntityKind, string> = {
    year: 'Academic year',
    class: 'Class',
    subject: 'Subject',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4">
      <Card className="w-full max-w-lg shadow-xl">
        <CardHeader>
          <CardTitle>
            {item ? 'Edit' : 'Add'} {titles[kind]}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
            noValidate
          >
            <div className="space-y-1">
              <Label htmlFor="academic-name">Name</Label>
              <Input id="academic-name" {...form.register('name')} />
              {form.formState.errors.name && (
                <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>
            {kind === 'year' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="academic-start">Start date</Label>
                  <Input id="academic-start" type="date" {...form.register('startDate')} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="academic-end">End date</Label>
                  <Input id="academic-end" type="date" {...form.register('endDate')} />
                </div>
              </div>
            )}
            {form.formState.errors.startDate && (
              <p className="text-sm text-destructive">{form.formState.errors.startDate.message}</p>
            )}
            {kind === 'class' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="academic-year">Academic year</Label>
                  <select
                    id="academic-year"
                    className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    {...form.register('academicYearId')}
                  >
                    <option value="">Select year</option>
                    {years.map((year) => (
                      <option key={year.id} value={year.id}>
                        {year.name}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.academicYearId && (
                    <p className="text-sm text-destructive">
                      {form.formState.errors.academicYearId.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="academic-capacity">Capacity</Label>
                  <Input
                    id="academic-capacity"
                    type="number"
                    min={1}
                    {...form.register('capacity')}
                  />
                </div>
              </div>
            )}
            {kind === 'subject' && (
              <div className="space-y-1">
                <Label htmlFor="academic-code">Subject code</Label>
                <Input id="academic-code" {...form.register('code')} />
                {form.formState.errors.code && (
                  <p className="text-sm text-destructive">{form.formState.errors.code.message}</p>
                )}
              </div>
            )}
            {(kind === 'year' || kind === 'subject') && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  {...form.register(kind === 'year' ? 'isCurrent' : 'isCore')}
                />
                {kind === 'year' ? 'Current academic year' : 'Core subject'}
              </label>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending || !schoolId}>
                {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AcademicsPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeSchoolId = useAuthStore((s) => s.activeSchoolId);
  const canManageYears = hasPermission('academic-year:manage');
  const canManageClasses = hasPermission('class:manage');
  const canManageSubjects = hasPermission('subject:manage');

  const [editing, setEditing] = useState<{ kind: EntityKind; item: academicEntity | null } | null>(
    null,
  );

  const schoolsQuery = useQuery({
    queryKey: ['schools'],
    queryFn: schoolsApi.list,
  });
  const schoolId = activeSchoolId ?? schoolsQuery.data?.[0]?.id ?? '';

  const years = useQuery({
    queryKey: ['academic-years'],
    queryFn: () => academicsApi.listYears(schoolId || undefined),
    enabled: Boolean(schoolId),
  });
  const classes = useQuery({
    queryKey: ['classes'],
    queryFn: () => academicsApi.listClasses(schoolId || undefined),
    enabled: Boolean(schoolId),
  });
  const subjects = useQuery({
    queryKey: ['subjects'],
    queryFn: () => academicsApi.listSubjects(schoolId || undefined),
    enabled: Boolean(schoolId),
  });

  const yearList = useMemo(() => years.data ?? [], [years.data]);
  const classList = useMemo(() => classes.data ?? [], [classes.data]);
  const subjectList = useMemo(() => subjects.data ?? [], [subjects.data]);

  const editButton = (kind: EntityKind, item: academicEntity) => (
    <Button
      variant="ghost"
      size="icon"
      className="h-7 w-7"
      title="Edit"
      onClick={() => setEditing({ kind, item })}
    >
      <Pencil className="h-3.5 w-3.5" />
    </Button>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Academics</h1>
        <p className="text-sm text-muted-foreground">
          Academic years, classes, and subjects for your school.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Academic years</CardTitle>
          {canManageYears && (
            <Button
              size="sm"
              onClick={() => setEditing({ kind: 'year', item: null })}
              disabled={!schoolId}
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add year
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Start</TableHead>
                <TableHead>End</TableHead>
                <TableHead>Current</TableHead>
                {canManageYears && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {years.isLoading && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              )}
              {!years.isLoading && yearList.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No academic years yet.
                  </TableCell>
                </TableRow>
              )}
              {yearList.map((year) => (
                <TableRow key={year.id}>
                  <TableCell className="font-medium">{year.name}</TableCell>
                  <TableCell>{new Date(year.startDate).toLocaleDateString()}</TableCell>
                  <TableCell>{new Date(year.endDate).toLocaleDateString()}</TableCell>
                  <TableCell>
                    {year.isCurrent && <Badge variant="success">current</Badge>}
                  </TableCell>
                  {canManageYears && (
                    <TableCell className="text-right">{editButton('year', year)}</TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Classes</CardTitle>
            {canManageClasses && (
              <Button
                size="sm"
                onClick={() => setEditing({ kind: 'class', item: null })}
                disabled={!schoolId}
              >
                <Plus className="mr-1.5 h-4 w-4" /> Add class
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Year</TableHead>
                  <TableHead>Enrolled</TableHead>
                  <TableHead>Capacity</TableHead>
                  {canManageClasses && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {classes.isLoading && (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                )}
                {!classes.isLoading && classList.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No classes yet.
                    </TableCell>
                  </TableRow>
                )}
                {classList.map((cls) => (
                  <TableRow key={cls.id}>
                    <TableCell className="font-medium">{cls.name}</TableCell>
                    <TableCell>{cls.academicYear?.name ?? '-'}</TableCell>
                    <TableCell>{cls._count?.enrollments ?? 0}</TableCell>
                    <TableCell>{cls.capacity}</TableCell>
                    {canManageClasses && (
                      <TableCell className="text-right">{editButton('class', cls)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Subjects</CardTitle>
            {canManageSubjects && (
              <Button
                size="sm"
                onClick={() => setEditing({ kind: 'subject', item: null })}
                disabled={!schoolId}
              >
                <Plus className="mr-1.5 h-4 w-4" /> Add subject
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Core</TableHead>
                  {canManageSubjects && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {subjects.isLoading && (
                  <TableRow>
                    <TableCell colSpan={4}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                )}
                {!subjects.isLoading && subjectList.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      No subjects yet.
                    </TableCell>
                  </TableRow>
                )}
                {subjectList.map((subject) => (
                  <TableRow key={subject.id}>
                    <TableCell className="font-mono text-xs">{subject.code}</TableCell>
                    <TableCell className="font-medium">{subject.name}</TableCell>
                    <TableCell>{subject.isCore ? 'Yes' : 'No'}</TableCell>
                    {canManageSubjects && (
                      <TableCell className="text-right">{editButton('subject', subject)}</TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {editing && schoolId && (
        <AcademicEntityModal
          kind={editing.kind}
          item={editing.item}
          schoolId={schoolId}
          years={yearList}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
