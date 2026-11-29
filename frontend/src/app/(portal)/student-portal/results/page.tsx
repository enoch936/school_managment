'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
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

export default function StudentResultsPage() {
  const results = useQuery({
    queryKey: ['student-portal', 'results'],
    queryFn: studentPortalApi.results,
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My results"
        description="Published marks, subject performance, GPA, and term progress."
      />
      {results.isError && <PortalError onRetry={() => results.refetch()} />}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">GPA</CardTitle>
            <FileCheck2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{results.data?.gpa.toFixed(2) ?? '-'}</div>
            <p className="text-xs text-muted-foreground">
              on a {results.data?.gpaScale ?? 4}.0 scale
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Current term</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {results.data?.progress.currentAverage ?? '-'}%
            </div>
            <p className="text-xs text-muted-foreground">
              {results.data?.progress.currentTerm ?? 'No term data'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Change vs previous term</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {results.data?.progress.delta === null || results.data?.progress.delta === undefined
                ? '-'
                : `${results.data.progress.delta > 0 ? '+' : ''}${results.data.progress.delta}%`}
            </div>
            <p className="text-xs text-muted-foreground">
              {results.data?.progress.previousTerm ?? 'No previous term'}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Published results</CardTitle>
            <CardDescription>Only released marks appear here.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Assessment</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Percentage</TableHead>
                  <TableHead>Term</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.data?.items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No published results yet.
                    </TableCell>
                  </TableRow>
                )}
                {results.data?.items.map((item) => (
                  <TableRow key={`${item.resultType}-${item.id}`}>
                    <TableCell className="font-medium">
                      {item.title}
                      <Badge variant="outline" className="ml-2">
                        {item.resultType}
                      </Badge>
                    </TableCell>
                    <TableCell>{item.subject}</TableCell>
                    <TableCell>
                      {item.score}/{item.maxScore}
                    </TableCell>
                    <TableCell>{item.percentage}%</TableCell>
                    <TableCell>{item.termName ?? '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subject performance</CardTitle>
            <CardDescription>Averages from published marks.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {results.data?.subjects.length ? (
              results.data.subjects.map((subject) => (
                <div key={subject.subjectId} className="flex justify-between gap-3">
                  <span>{subject.subject}</span>
                  <span className="font-medium">{subject.averagePercentage}%</span>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No subject performance data yet.</p>
            )}
            <Button asChild variant="outline" size="sm" className="mt-4 w-full">
              <Link href="/student-portal/appeals">Appeal a result</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
