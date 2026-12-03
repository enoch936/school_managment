'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ClipboardList,
  CreditCard,
  FileBarChart,
  FileCheck2,
  FileText,
  GraduationCap,
  HeartPulse,
  Inbox,
  LayoutDashboard,
  Library,
  MessageSquare,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Bus,
  Users,
  UserSquare2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/lib/auth/store';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: string;
  roleKeys?: string[];
  planned?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  {
    href: '/organization',
    label: 'Organization & Schools',
    icon: Building2,
    permission: 'school:read',
  },
  { href: '/students', label: 'Students', icon: Users, permission: 'student:read' },
  { href: '/guardians', label: 'Guardians', icon: UserSquare2, permission: 'guardian:read' },
  { href: '/staff', label: 'Staff & HR', icon: Briefcase, permission: 'staff:read' },
  { href: '/academics', label: 'Academics', icon: BookOpen, permission: 'class:read' },
  { href: '/timetables', label: 'Timetables', icon: CalendarRange, permission: 'timetable:read' },
  { href: '/attendance', label: 'Attendance', icon: CalendarCheck, permission: 'attendance:read' },
  { href: '/assignments', label: 'Assignments', icon: FileText, permission: 'assignment:read' },
  { href: '/examinations', label: 'Examinations', icon: GraduationCap, permission: 'exam:read' },
  { href: '/finance', label: 'Finance', icon: CreditCard, permission: 'invoice:read' },
  { href: '/library', label: 'Library', icon: Library, permission: 'library:read' },
  { href: '/transport', label: 'Transport', icon: Bus, permission: 'transport:read' },
  {
    href: '/discipline-health',
    label: 'Discipline & Health',
    icon: HeartPulse,
    permission: 'discipline:read',
  },
  { href: '/reports', label: 'Reports', icon: FileBarChart, permission: 'report:read' },
  { href: '/appeal-reviews', label: 'Appeal reviews', icon: Scale, permission: 'grade:manage' },
  {
    href: '/teacher-portal/messages',
    label: 'Teacher messages',
    icon: MessageSquare,
    permission: 'message:read',
    roleKeys: ['teacher', 'assistant_teacher'],
  },
  {
    href: '/safeguarding/communication',
    label: 'Safeguarding reports',
    icon: ShieldAlert,
    permission: 'safeguarding:review',
  },
  { href: '/audit', label: 'Audit log', icon: ShieldCheck, permission: 'audit:read' },
  { href: '/settings', label: 'Settings', icon: Settings },
];

const STUDENT_NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/student-portal/results', label: 'My results', icon: FileCheck2 },
  { href: '/student-portal/timetable', label: 'My timetable', icon: CalendarRange },
  { href: '/student-portal/schedule', label: 'My schedule', icon: CalendarDays },
  { href: '/student-portal/assignments', label: 'My assignments', icon: ClipboardList },
  { href: '/student-portal/attendance', label: 'My attendance', icon: CalendarCheck },
  { href: '/student-portal/messages', label: 'Teacher messages', icon: MessageSquare },
  { href: '/student-portal/requests', label: 'Requests', icon: Inbox },
  { href: '/student-portal/appeals', label: 'Appeals', icon: AlertTriangle },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const principal = useAuthStore((s) => s.principal);
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isStudentPortal =
    Boolean(principal?.memberships.some((membership) => membership.roleKey === 'student')) &&
    !hasPermission('report:read');

  const visible = (isStudentPortal ? STUDENT_NAV_ITEMS : NAV_ITEMS).filter(
    (item) =>
      (!item.permission || hasPermission(item.permission) || principal?.isPlatformAdmin) &&
      (!item.roleKeys ||
        principal?.isPlatformAdmin ||
        principal?.memberships.some(
          (membership) =>
            Boolean(membership.roleKey) && item.roleKeys?.includes(membership.roleKey as string),
        )),
  );

  return (
    <div className="flex h-full w-64 flex-col border-r bg-card">
      <div className="flex h-16 items-center gap-2 border-b px-4 font-semibold">
        <GraduationCap className="h-6 w-6 text-primary" aria-hidden />
        <span className="truncate">School MS</span>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Primary">
        {visible.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          if (item.planned) {
            return (
              <span
                key={item.href}
                aria-disabled="true"
                title="Planned module"
                className="flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground/60"
              >
                <item.icon className="h-4 w-4" aria-hidden />
                {item.label}
                <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
                  Soon
                </span>
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
              )}
            >
              <item.icon className="h-4 w-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-4 text-xs text-muted-foreground">
        {principal?.memberships.length
          ? `${principal.memberships.length} membership(s)`
          : 'No memberships'}
      </div>
    </div>
  );
}
