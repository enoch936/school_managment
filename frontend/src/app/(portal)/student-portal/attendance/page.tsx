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

export default function StudentAttendancePage() {
  const attendance = useQuery({
    queryKey: ['student-portal', 'attendance'],
    queryFn: studentPortalApi.attendance,
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My attendance"
        description="Official attendance summary, absences, and late arrivals."
      />
      {attendance.isError && <PortalError onRetry={() => attendance.refetch()} />}

      <div className="grid gap-4 sm:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Rate</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{attendance.data?.rate ?? '-'}%</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Total</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{attendance.data?.total ?? '-'}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Present</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {attendance.data?.present ?? '-'}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Absent</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{attendance.data?.absent ?? '-'}</CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Late</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">{attendance.data?.late ?? '-'}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Absence and late records</CardTitle>
          <CardDescription>Most recent official records affecting your attendance.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attendance.data?.absences.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    No absence or late records.
                  </TableCell>
                </TableRow>
              )}
              {attendance.data?.absences.map((record) => (
                <TableRow key={record.id}>
                  <TableCell>{new Date(record.date).toLocaleDateString()}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{record.status}</Badge>
                  </TableCell>
                  <TableCell>{record.period || 'Daily'}</TableCell>
                  <TableCell>{record.note ?? '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
