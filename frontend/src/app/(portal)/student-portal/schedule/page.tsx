'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { studentPortalApi, type StudentScheduleParams } from '@/features/student-portal/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';
import type {
  StudentCalendarSource,
  StudentScheduleEntryView,
  StudentScheduleView,
} from '@/lib/api/domain';

const VIEWS: Array<{ value: StudentScheduleView; label: string }> = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'exam-week', label: 'Exam week' },
];
const SOURCE_LABELS: Record<StudentCalendarSource, string> = {
  SCHOOL_EVENT: 'School event',
  TIMETABLE: 'Class',
  EXAM: 'Exam',
  ASSIGNMENT: 'Assignment',
};

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function formatDate(dateKey: string): string {
  if (!dateKey) return '-';
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateTime(value: string | null): string {
  if (!value) return 'All day';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export default function StudentSchedulePage() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<StudentScheduleView>('week');
  const [date, setDate] = useState(todayKey);
  const [rotationOverride, setRotationOverride] = useState<string>('');
  const [variant, setVariant] = useState('A');

  const params = useMemo<StudentScheduleParams>(
    () => ({
      view,
      date,
      rotationWeek: rotationOverride ? Number(rotationOverride) : undefined,
      variant,
    }),
    [view, date, rotationOverride, variant],
  );

  const schedule = useQuery({
    queryKey: ['student-portal', 'schedule', params],
    queryFn: () => studentPortalApi.schedule(params),
  });
  const activities = useQuery({
    queryKey: ['student-portal', 'schedule', 'activities', params],
    queryFn: () => studentPortalApi.scheduleActivities(params),
  });
  const notifications = useQuery({
    queryKey: ['student-portal', 'schedule', 'notifications'],
    queryFn: studentPortalApi.scheduleNotifications,
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['student-portal', 'schedule'] }),
      queryClient.invalidateQueries({ queryKey: ['student-portal', 'overview'] }),
    ]);
  };

  const addToCalendar = useMutation({
    mutationFn: (payload: { source: StudentCalendarSource; sourceId: string }) =>
      studentPortalApi.addCalendarItem(payload),
    onSuccess: async () => {
      toast.success('Added to your calendar');
      await invalidate();
    },
    onError: () => toast.error('Unable to add this activity'),
  });

  const removeFromCalendar = useMutation({
    mutationFn: (id: string) => studentPortalApi.removeCalendarItem(id),
    onSuccess: async () => {
      toast.success('Removed from your calendar');
      await invalidate();
    },
    onError: () => toast.error('Unable to remove this activity'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => studentPortalApi.markScheduleNotificationRead(id),
    onSuccess: async () => {
      await invalidate();
    },
    onError: () => toast.error('Unable to update the notification'),
  });

  const download = async (format: 'csv' | 'ics') => {
    try {
      await studentPortalApi.exportSchedule(params, format);
      toast.success(`Timetable downloaded as ${format.toUpperCase()}`);
    } catch {
      toast.error('Unable to download the timetable');
    }
  };

  const data = schedule.data;
  const analytics = data?.analytics;
  const nextClass = analytics?.countdown.nextClass ?? null;
  const groupedEntries = useMemo(() => {
    const entries = data?.entries ?? [];
    const groups = new Map<string, StudentScheduleEntryView[]>();
    for (const entry of entries) {
      const list = groups.get(entry.date) ?? [];
      list.push(entry);
      groups.set(entry.date, list);
    }
    return Array.from(groups.entries());
  }, [data?.entries]);

  const savedId = (source: StudentCalendarSource, sourceId: string) =>
    data?.calendarItems.find((item) => item.source === source && item.sourceId === sourceId)?.id;

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My schedule"
        description="Your timetable, exams, deadlines, school events, and personal calendar in one place."
      />

      {schedule.isError && <PortalError onRetry={() => schedule.refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5" /> Schedule controls
          </CardTitle>
          <CardDescription>
            {data?.context.className ?? 'No class'}
            {data?.context.sectionName ? ` / ${data.context.sectionName}` : ''} ·{' '}
            {data?.context.schoolName ?? 'School'} ·{' '}
            {data?.range ? `${formatDate(data.range.from)} - ${formatDate(data.range.to)}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {VIEWS.map((item) => (
              <Button
                key={item.value}
                size="sm"
                variant={view === item.value ? 'default' : 'outline'}
                onClick={() => setView(item.value)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="schedule-date">
                Date
              </label>
              <Input
                id="schedule-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="rotation-week">
                Rotation week
              </label>
              <select
                id="rotation-week"
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={rotationOverride}
                onChange={(event) => setRotationOverride(event.target.value)}
              >
                <option value="">Auto (week {data?.rotation.week ?? 1})</option>
                {Array.from(
                  { length: data?.rotation.cycleLength ?? 2 },
                  (_, index) => index + 1,
                ).map((week) => (
                  <option key={week} value={week}>
                    Week {week}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium" htmlFor="schedule-variant">
                Alternative variant
              </label>
              <Input
                id="schedule-variant"
                value={variant}
                maxLength={10}
                onChange={(event) => setVariant(event.target.value.toUpperCase())}
                placeholder="A"
              />
            </div>
            <div className="flex items-end gap-2">
              <Button size="sm" variant="outline" onClick={() => download('csv')}>
                <Download className="mr-2 h-4 w-4" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={() => download('ics')}>
                <Download className="mr-2 h-4 w-4" /> ICS
              </Button>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" /> Print
              </Button>
            </div>
          </div>
          {data && data.rotation.variants.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Published variants: {data.rotation.variants.join(', ')}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Next class</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {nextClass ? (
              <>
                <p className="font-medium">{nextClass.subject}</p>
                <p className="text-muted-foreground">
                  {formatDate(nextClass.date)} · {nextClass.startTime}-{nextClass.endTime}
                </p>
                <p className="mt-1 font-medium text-primary">
                  {nextClass.isOngoing
                    ? 'Ongoing now'
                    : `Starts in ${duration(nextClass.minutesUntil)}`}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">No upcoming class in this range.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Today&apos;s classes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="flex items-center justify-between">
              <span>Completed</span>
              <Badge variant="secondary">{analytics?.today.completed.length ?? 0}</Badge>
            </p>
            <p className="flex items-center justify-between">
              <span>Ongoing</span>
              <Badge variant="secondary">{analytics?.today.ongoing.length ?? 0}</Badge>
            </p>
            <p className="flex items-center justify-between">
              <span>Remaining</span>
              <Badge variant="secondary">{analytics?.today.remaining.length ?? 0}</Badge>
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Conflicts</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {analytics?.conflicts.length ? (
              <p className="font-medium text-destructive">
                {analytics.conflicts.length} scheduling conflict(s)
              </p>
            ) : (
              <p className="flex items-center gap-2 text-muted-foreground">
                <CheckCircle2 className="h-4 w-4" /> No conflicts found
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Free periods</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p className="font-medium">{analytics?.freePeriods.length ?? 0} gap(s)</p>
            <p className="text-muted-foreground">
              School day {data?.schoolDay.start ?? '-'} - {data?.schoolDay.end ?? '-'}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Classes</CardTitle>
          <CardDescription>
            Classroom numbers, teachers, cancellations, room changes, and substitute teachers.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead>Classroom</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groupedEntries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                    No timetable entries for the selected schedule.
                  </TableCell>
                </TableRow>
              )}
              {groupedEntries.map(([dateKey, dayEntries]) =>
                dayEntries.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell>{formatDate(dateKey)}</TableCell>
                    <TableCell>{entry.periodNumber ?? '-'}</TableCell>
                    <TableCell>
                      {entry.startTime}-{entry.endTime}
                    </TableCell>
                    <TableCell className="font-medium">
                      {entry.subject}
                      {entry.subjectCode ? ` (${entry.subjectCode})` : ''}
                    </TableCell>
                    <TableCell>
                      {entry.teacher ?? '-'}
                      {entry.hasSubstituteTeacher && (
                        <Badge variant="outline" className="ml-2">
                          Substitute
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {entry.room ?? '-'}
                      {entry.hasRoomChange && (
                        <Badge variant="outline" className="ml-2">
                          Changed from {entry.originalRoom ?? '-'}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {entry.isCancelled && <Badge variant="destructive">Cancelled</Badge>}
                        {entry.scheduleKind === 'EXAM_WEEK' && (
                          <Badge variant="secondary">Exam week</Badge>
                        )}
                        {entry.scheduleKind === 'ROTATING' && (
                          <Badge variant="secondary">Week {entry.rotationWeek ?? '-'}</Badge>
                        )}
                        {entry.scheduleKind === 'ALTERNATIVE' && (
                          <Badge variant="secondary">Variant {entry.variant ?? '-'}</Badge>
                        )}
                        {!entry.isCancelled &&
                          !entry.hasRoomChange &&
                          !entry.hasSubstituteTeacher && <Badge>Scheduled</Badge>}
                      </div>
                    </TableCell>
                  </TableRow>
                )),
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Exams and deadlines</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(data?.exams.length ?? 0) === 0 && (data?.assignments.length ?? 0) === 0 && (
              <p className="text-sm text-muted-foreground">No exams or deadlines in this range.</p>
            )}
            {data?.exams.map((exam) => (
              <div
                key={`exam-${exam.id}`}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-medium">{exam.title}</p>
                  <p className="text-muted-foreground">
                    {exam.subject} · {formatDateTime(exam.startsAt)}
                  </p>
                </div>
                <Badge variant="secondary">{exam.status}</Badge>
              </div>
            ))}
            {data?.assignments.map((assignment) => (
              <div
                key={`assignment-${assignment.id}`}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-medium">{assignment.title}</p>
                  <p className="text-muted-foreground">
                    {assignment.subject} · Due {formatDateTime(assignment.dueAt)}
                  </p>
                </div>
                <Badge variant={assignment.daysUntilDue < 0 ? 'destructive' : 'outline'}>
                  {assignment.submissionStatus ??
                    (assignment.daysUntilDue === 0
                      ? 'Due today'
                      : `${assignment.daysUntilDue} day(s)`)}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5" /> Schedule changes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.data?.items.length === 0 && (
              <p className="text-sm text-muted-foreground">No schedule notifications yet.</p>
            )}
            {notifications.data?.items.map((item) => (
              <div key={item.id} className="rounded-md border p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.title}</p>
                    <p className="text-muted-foreground">{item.body ?? 'Schedule updated.'}</p>
                  </div>
                  {!item.readAt && <Badge variant="secondary">New</Badge>}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(item.createdAt)}
                  </span>
                  {!item.readAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => markRead.mutate(item.id)}
                      disabled={markRead.isPending}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" /> Conflicts and free periods
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {analytics?.conflicts.map((conflict) => (
              <div
                key={`${conflict.date}-${conflict.entryIds.join('-')}`}
                className="rounded-md border p-2"
              >
                <p className="font-medium">{conflict.type}</p>
                <p className="text-muted-foreground">
                  {formatDate(conflict.date)} · {conflict.message}
                </p>
              </div>
            ))}
            {analytics?.freePeriods.map((period) => (
              <div
                key={`free-${period.date}-${period.startTime}`}
                className="flex items-center gap-2 text-muted-foreground"
              >
                <Clock className="h-4 w-4" />
                {formatDate(period.date)} · {period.startTime}-{period.endTime} ·{' '}
                {duration(period.minutes)} free
              </div>
            ))}
            {!analytics?.conflicts.length && !analytics?.freePeriods.length && (
              <p className="text-muted-foreground">No conflicts or free periods in this range.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add activities to my calendar</CardTitle>
            <CardDescription>
              Save school events, exams, assignment deadlines, and classes to your own calendar.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {activities.isError && <PortalError onRetry={() => activities.refetch()} />}
            {activities.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">No activities in this range.</p>
            )}
            {activities.data?.map((activity) => {
              const saved = Boolean(savedId(activity.source, activity.sourceId));
              return (
                <div
                  key={`${activity.source}-${activity.sourceId}`}
                  className="rounded-md border p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{activity.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {SOURCE_LABELS[activity.source]} · {formatDateTime(activity.startsAt)}
                      </p>
                    </div>
                    <Badge variant="outline">{SOURCE_LABELS[activity.source]}</Badge>
                  </div>
                  <div className="mt-2 flex justify-end">
                    {saved ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={removeFromCalendar.isPending}
                        onClick={() => {
                          const id = savedId(activity.source, activity.sourceId);
                          if (id) removeFromCalendar.mutate(id);
                        }}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Remove
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={addToCalendar.isPending}
                        onClick={() =>
                          addToCalendar.mutate({
                            source: activity.source,
                            sourceId: activity.sourceId,
                          })
                        }
                      >
                        <Plus className="mr-2 h-4 w-4" /> Add
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
