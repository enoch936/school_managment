'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileCheck2,
  GraduationCap,
  MessageSquare,
  School,
  Send,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { KpiCard } from '@/components/dashboards/kpi-card';
import { EnrollmentTrendChart } from '@/components/charts/enrollment-trend-chart';
import { dashboardApi } from '@/features/dashboard/api';
import { useAuth } from '@/components/providers/auth-provider';
import { useAuthStore } from '@/lib/auth/store';
import type { StudentDashboardItem } from '@/lib/api/domain';
import { formatCurrency } from '@/lib/utils';

function formatDateTime(value?: string | null) {
  return value ? new Date(value).toLocaleString() : 'Not scheduled';
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString() : 'Not scheduled';
}

function ItemList({
  items,
  emptyLabel,
  describe,
}: {
  items: StudentDashboardItem[];
  emptyLabel: string;
  describe: (item: StudentDashboardItem) => string;
}) {
  if (!items.length) return <p className="text-sm text-muted-foreground">{emptyLabel}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {items.map((item) => (
        <li key={item.id} className="flex items-start justify-between gap-3">
          <span className="font-medium">{item.title}</span>
          <span className="text-right text-muted-foreground">{describe(item)}</span>
        </li>
      ))}
    </ul>
  );
}

function DetailRow({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value || '-'}</span>
    </div>
  );
}

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const principal = useAuthStore((state) => state.principal);
  const ready = Boolean(principal);
  const isStudentPortal =
    Boolean(principal?.memberships.some((membership) => membership.roleKey === 'student')) &&
    !hasPermission('report:read');

  const overview = useQuery({
    queryKey: ['dashboard', 'overview'],
    queryFn: dashboardApi.overview,
    enabled: ready && !isStudentPortal,
  });
  const trend = useQuery({
    queryKey: ['dashboard', 'enrollment-trend'],
    queryFn: () => dashboardApi.enrollmentTrend(6),
    enabled: ready && !isStudentPortal,
  });
  const student = useQuery({
    queryKey: ['dashboard', 'student'],
    queryFn: dashboardApi.student,
    enabled: ready && isStudentPortal,
  });

  if (isStudentPortal) {
    const data = student.data;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome back{user?.firstName ? `, ${user.firstName}` : ''}
          </h1>
          <p className="text-sm text-muted-foreground">
            Your personal academic overview built from published school records.
          </p>
        </div>

        {student.isError && (
          <Card className="border-destructive/50">
            <CardContent className="flex items-center gap-3 pt-6 text-sm text-destructive">
              <AlertCircle className="h-4 w-4" />
              <span>Unable to load your student dashboard.</span>
              <Button variant="outline" size="sm" onClick={() => student.refetch()}>
                Retry
              </Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Quick actions</CardTitle>
            <CardDescription>
              Every action opens your own records and is authorized server-side.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/timetable">
                <CalendarDays className="h-4 w-4" /> View timetable
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/results">
                <FileCheck2 className="h-4 w-4" /> View results
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/assignments">
                <ClipboardList className="h-4 w-4" /> Submit assignment
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/messages">
                <Send className="h-4 w-4" /> Contact teacher
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/attendance">
                <CalendarDays className="h-4 w-4" /> View attendance
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/requests?category=ACADEMIC">
                <AlertTriangle className="h-4 w-4" /> Report a problem
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/student-portal/appeals">
                <FileCheck2 className="h-4 w-4" /> Appeal a result
              </Link>
            </Button>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="Attendance"
            value={data ? `${data.attendance.rate}%` : '-'}
            hint={
              data ? `${data.attendance.present} present, ${data.attendance.absent} absent` : ''
            }
            icon={CalendarDays}
            loading={student.isLoading}
          />
          <KpiCard
            title="GPA / average"
            value={data ? `${data.performance.gpa.toFixed(2)} / ${data.performance.gpaScale}` : '-'}
            hint={
              data
                ? `${data.performance.averagePercentage}% across ${data.performance.gradedCount} published marks`
                : ''
            }
            icon={GraduationCap}
            loading={student.isLoading}
          />
          <KpiCard
            title="Upcoming assignments"
            value={data?.assignments.upcoming.length ?? '-'}
            hint={data ? `${data.assignments.outstanding.length} outstanding` : ''}
            icon={ClipboardList}
            loading={student.isLoading}
          />
          <KpiCard
            title="Outstanding fees"
            value={
              data ? formatCurrency(data.finance.outstandingMinor, data.finance.currency) : '-'
            }
            icon={Wallet}
            tone="warning"
            loading={student.isLoading}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Enrollment & term</CardTitle>
              <CardDescription>Current authoritative placement.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <DetailRow label="Student" value={data?.profile.name} />
              <DetailRow label="Number" value={data?.profile.studentNumber} />
              <DetailRow label="School" value={data?.profile.school} />
              <DetailRow label="Academic year" value={data?.profile.academicYear} />
              <DetailRow label="Semester" value={data?.profile.semester} />
              <DetailRow label="Grade level" value={data?.profile.gradeLevel} />
              <DetailRow
                label="Class"
                value={[data?.profile.className, data?.profile.section].filter(Boolean).join(' - ')}
              />
              <DetailRow label="Status" value={data?.profile.status} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Performance & progress</CardTitle>
              <CardDescription>Published marks only, grouped by subject and term.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-md bg-muted p-3">
                <div>
                  <p className="text-xs text-muted-foreground">Current term</p>
                  <p className="font-medium">{data?.progress.currentTerm ?? '-'}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold">{data?.progress.currentAverage ?? '-'}%</p>
                  <p className="text-xs text-muted-foreground">
                    vs {data?.progress.previousTerm ?? 'no prior term'}:{' '}
                    {data?.progress.delta === null || data?.progress.delta === undefined
                      ? '-'
                      : `${data.progress.delta > 0 ? '+' : ''}${data.progress.delta}%`}
                  </p>
                </div>
              </div>
              {data?.performance.subjects.length ? (
                <ul className="space-y-2">
                  {data.performance.subjects.map((subject) => (
                    <li key={subject.subjectId} className="flex justify-between gap-3">
                      <span>{subject.subject}</span>
                      <span className="font-medium">
                        {subject.averagePercentage}% ({subject.gradedCount})
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No published marks yet.</p>
              )}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <TrendingUp className="h-4 w-4" />
                {data?.progress.direction ?? 'insufficient-data'} compared with previous term
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Attendance record</CardTitle>
              <CardDescription>Absences and late arrivals from official records.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="grid grid-cols-4 gap-2 text-center">
                <div>
                  <p className="text-lg font-semibold">{data?.attendance.total ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Total</p>
                </div>
                <div>
                  <p className="text-lg font-semibold">{data?.attendance.present ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Present</p>
                </div>
                <div>
                  <p className="text-lg font-semibold">{data?.attendance.absent ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Absent</p>
                </div>
                <div>
                  <p className="text-lg font-semibold">{data?.attendance.late ?? 0}</p>
                  <p className="text-xs text-muted-foreground">Late</p>
                </div>
              </div>
              {data?.attendance.absences.length ? (
                <ul className="space-y-1">
                  {data.attendance.absences.slice(0, 5).map((record) => (
                    <li key={record.id} className="flex justify-between gap-2">
                      <span>{formatDate(record.date)}</span>
                      <Badge variant="outline">{record.status}</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No absence records.</p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Today&apos;s schedule</CardTitle>
              <CardDescription>Classes assigned to your class and section.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {data?.schedule.length ? (
                data.schedule.map((entry) => (
                  <div key={entry.id} className="flex justify-between gap-3">
                    <span className="font-medium">{entry.subject}</span>
                    <span className="text-right text-muted-foreground">
                      {entry.startTime}-{entry.endTime}
                      {entry.teacher ? ` · ${entry.teacher}` : ''}
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">No classes scheduled today.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming assignments</CardTitle>
              <CardDescription>Published work you can still submit.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.assignments.upcoming ?? []}
                emptyLabel="No upcoming assignments."
                describe={(item) => `${item.subject ?? ''} ${formatDateTime(item.dueAt)}`.trim()}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming examinations</CardTitle>
              <CardDescription>Scheduled assessments for your class.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.exams.upcoming ?? []}
                emptyLabel="No upcoming examinations."
                describe={(item) => `${item.subject ?? ''} ${formatDateTime(item.startsAt)}`.trim()}
              />
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Outstanding tasks</CardTitle>
              <CardDescription>Published assignments without your submission.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.assignments.outstanding ?? []}
                emptyLabel="No outstanding assignments."
                describe={(item) => formatDateTime(item.dueAt)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent published results</CardTitle>
              <CardDescription>Marks released by teachers or exam officers.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {data?.results.length ? (
                data.results.map((result) => (
                  <div key={result.id} className="flex justify-between gap-3">
                    <span className="font-medium">{result.title}</span>
                    <span className="text-muted-foreground">
                      {result.subject} · {result.percentage}%
                    </span>
                  </div>
                ))
              ) : (
                <p className="text-muted-foreground">No published results yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Teacher messages</CardTitle>
              <CardDescription>Unread messages from your assigned teachers.</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-4 text-sm">
              <div className="flex items-center gap-3">
                <MessageSquare className="h-5 w-5 text-muted-foreground" />
                <div>
                  <p className="text-2xl font-semibold">{data?.inbox.unreadTeacherMessages ?? 0}</p>
                  <p className="text-muted-foreground">Unread from teachers</p>
                </div>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href="/student-portal/messages">Open inbox</Link>
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Requests & appeals</CardTitle>
              <CardDescription>Your submitted workflows and pending items.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pending requests</span>
                <span className="font-medium">{data?.requests.pending ?? 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pending appeals</span>
                <span className="font-medium">{data?.appeals.pending ?? 0}</span>
              </div>
              <Button asChild variant="outline" size="sm" className="mt-2 w-full">
                <Link href="/student-portal/requests">Manage requests</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/student-portal/appeals">Manage appeals</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Announcements</CardTitle>
              <CardDescription>Published school updates for your class.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.announcements ?? []}
                emptyLabel="No announcements published."
                describe={(item) => formatDate(item.publishedAt)}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>School calendar</CardTitle>
              <CardDescription>Upcoming academic events.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.events ?? []}
                emptyLabel="No upcoming events."
                describe={(item) => formatDate(item.startDate)}
              />
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Academic warnings</CardTitle>
            <CardDescription>Derived from attendance, marks, and outstanding work.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {data?.warnings.length ? (
              data.warnings.map((warning) => (
                <div key={warning} className="flex items-center gap-2 text-amber-700">
                  <AlertTriangle className="h-4 w-4" />
                  {warning}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No academic warnings from current records.</p>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <BookOpen className="h-4 w-4" />
          Unpublished marks, health records, and other students&apos; private records are not shown.
        </div>
      </div>
    );
  }

  const data = overview.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Welcome back{user?.firstName ? `, ${user.firstName}` : ''}
        </h1>
        <p className="text-sm text-muted-foreground">
          Here is an overview of your institution across current academic records.
        </p>
      </div>

      {overview.isError && (
        <Card className="border-destructive/50">
          <CardContent className="flex items-center gap-3 pt-6 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            <span>Unable to load dashboard data. Check that the API and database are running.</span>
            <Button variant="outline" size="sm" onClick={() => overview.refetch()}>
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Total students"
          value={data?.students.total ?? '-'}
          hint={`${data?.students.active ?? 0} active`}
          icon={Users}
          loading={overview.isLoading}
        />
        <KpiCard
          title="Teachers"
          value={data?.teachers ?? '-'}
          icon={GraduationCap}
          loading={overview.isLoading}
        />
        <KpiCard
          title="Classes"
          value={data?.classes ?? '-'}
          hint={`${data?.schools ?? 0} schools`}
          icon={School}
          loading={overview.isLoading}
        />
        <KpiCard
          title="Outstanding fees"
          value={data ? formatCurrency(data.finance.outstandingMinor, data.finance.currency) : '-'}
          hint={
            data
              ? `${formatCurrency(data.finance.collectedMinor, data.finance.currency)} collected`
              : undefined
          }
          icon={Wallet}
          tone="warning"
          loading={overview.isLoading}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <EnrollmentTrendChart data={trend.data} loading={trend.isLoading} />

        <Card>
          <CardHeader>
            <CardTitle>Attendance today</CardTitle>
            <CardDescription>Present and late vs. recorded records.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-4xl font-semibold">
              {overview.isLoading ? '-' : `${data?.attendanceToday.rate ?? 0}%`}
            </div>
            <div className="space-y-2 text-sm">
              {Object.entries(data?.attendanceToday.byStatus ?? {}).length === 0 &&
                !overview.isLoading && (
                  <p className="text-muted-foreground">No attendance recorded today.</p>
                )}
              {Object.entries(data?.attendanceToday.byStatus ?? {}).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between">
                  <span className="text-muted-foreground">{status.toLowerCase()}</span>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
