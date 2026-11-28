'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardList,
  GraduationCap,
  MessageSquare,
  School,
  Users,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
            Your personal academic overview from current school records.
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
            title="Average score"
            value={data ? `${data.performance.averagePercentage}%` : '-'}
            hint={data ? `${data.performance.gradedCount} graded submissions` : ''}
            icon={GraduationCap}
            loading={student.isLoading}
          />
          <KpiCard
            title="Upcoming assignments"
            value={data?.assignments.upcoming.length ?? '-'}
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
              <CardTitle>My enrollment</CardTitle>
              <CardDescription>Current academic placement.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Student</span>
                <span className="text-right font-medium">{data?.profile.name ?? '-'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Number</span>
                <span className="font-medium">{data?.profile.studentNumber ?? '-'}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Class</span>
                <span className="text-right font-medium">
                  {[data?.profile.className, data?.profile.section].filter(Boolean).join(' - ') ||
                    '-'}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Year</span>
                <span className="font-medium">{data?.profile.academicYear ?? '-'}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Upcoming assignments</CardTitle>
              <CardDescription>Published work due soon.</CardDescription>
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
              <CardDescription>Scheduled assessments.</CardDescription>
            </CardHeader>
            <CardContent>
              <ItemList
                items={data?.exams.upcoming ?? []}
                emptyLabel="No upcoming examinations."
                describe={(item) => `${item.subject ?? ''} ${formatDateTime(item.startsAt)}`.trim()}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Announcements</CardTitle>
              <CardDescription>Published school updates.</CardDescription>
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

          <Card>
            <CardHeader>
              <CardTitle>Communication</CardTitle>
              <CardDescription>Unread items from your accounts.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
                <p className="text-2xl font-semibold">{data?.inbox.unreadMessages ?? 0}</p>
                <p className="text-muted-foreground">Messages</p>
              </div>
              <div className="space-y-1">
                <Bell className="h-4 w-4 text-muted-foreground" />
                <p className="text-2xl font-semibold">{data?.inbox.unreadNotifications ?? 0}</p>
                <p className="text-muted-foreground">Notifications</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <BookOpen className="h-4 w-4" />
          Detailed results, marked papers, and appeals appear when school records are published.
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
