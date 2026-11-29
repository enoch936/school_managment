'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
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
import type { StudentAssignmentView } from '@/lib/api/domain';

export default function StudentAssignmentsPage() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<StudentAssignmentView | null>(null);
  const [content, setContent] = useState('');

  const assignments = useQuery({
    queryKey: ['student-portal', 'assignments'],
    queryFn: studentPortalApi.assignments,
  });

  const submit = useMutation({
    mutationFn: () => studentPortalApi.submitAssignment(selected!.id, content),
    onSuccess: () => {
      toast.success('Assignment submitted');
      setSelected(null);
      setContent('');
      void queryClient.invalidateQueries({ queryKey: ['student-portal'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to submit assignment'),
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My assignments"
        description="Published assignments for your class with secure self-submission."
      />
      {assignments.isError && <PortalError onRetry={() => assignments.refetch()} />}

      <Card>
        <CardHeader>
          <CardTitle>Assignments</CardTitle>
          <CardDescription>You can only submit your own work.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Assignment</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>Due</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {assignments.data?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No published assignments for your class.
                  </TableCell>
                </TableRow>
              )}
              {assignments.data?.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="font-medium">{item.title}</TableCell>
                  <TableCell>{item.subject}</TableCell>
                  <TableCell>{new Date(item.dueAt).toLocaleString()}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant="outline">{item.submissionStatus ?? 'NOT SUBMITTED'}</Badge>
                      {item.score !== null && (
                        <Badge variant="secondary">
                          {item.score}/{item.maxScore}
                        </Badge>
                      )}
                    </div>
                    {item.feedback && (
                      <p className="mt-1 text-xs text-muted-foreground">{item.feedback}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!item.canSubmit}
                      onClick={() => {
                        setSelected(item);
                        setContent('');
                      }}
                    >
                      {item.submittedAt ? 'Resubmit' : 'Submit'}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {selected && (
        <Card>
          <CardHeader>
            <CardTitle>Submit {selected.title}</CardTitle>
            <CardDescription>
              {selected.subject} · due {new Date(selected.dueAt).toLocaleString()}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="submission-content">Your work</Label>
              <textarea
                id="submission-content"
                rows={6}
                value={content}
                onChange={(event) => setContent(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                placeholder="Paste your answer or include submission notes"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSelected(null)}>
                Cancel
              </Button>
              <Button
                disabled={!content.trim() || submit.isPending}
                onClick={() => submit.mutate()}
              >
                {submit.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit assignment
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
