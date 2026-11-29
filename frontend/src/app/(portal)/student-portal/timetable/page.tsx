'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { studentPortalApi } from '@/features/student-portal/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function StudentTimetablePage() {
  const timetable = useQuery({
    queryKey: ['student-portal', 'timetable'],
    queryFn: studentPortalApi.timetable,
  });

  const entries = timetable.data?.entries ?? [];

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My timetable"
        description="Your class schedule from the current academic year and section."
      />
      {timetable.isError && <PortalError onRetry={() => timetable.refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle>Weekly schedule</CardTitle>
          <CardDescription>
            Today is {DAYS[timetable.data?.today ?? new Date().getDay()]}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead>Room</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No timetable entries published for your class.
                  </TableCell>
                </TableRow>
              )}
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      {DAYS[entry.dayOfWeek] ?? 'Unknown'}
                      {entry.dayOfWeek === timetable.data?.today && (
                        <Badge variant="secondary">Today</Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {entry.startTime}-{entry.endTime}
                  </TableCell>
                  <TableCell className="font-medium">{entry.subject}</TableCell>
                  <TableCell>{entry.teacher ?? '-'}</TableCell>
                  <TableCell>{entry.room ?? '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
