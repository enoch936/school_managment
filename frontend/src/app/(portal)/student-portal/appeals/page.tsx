'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { studentPortalApi } from '@/features/student-portal/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';

export default function StudentAppealsPage() {
  const queryClient = useQueryClient();
  const [resultId, setResultId] = useState('');
  const [resultType, setResultType] = useState('EXAM');
  const [resultTitle, setResultTitle] = useState('');
  const [requestedOutcome, setRequestedOutcome] = useState('');
  const [reason, setReason] = useState('');

  const appeals = useQuery({
    queryKey: ['student-portal', 'appeals'],
    queryFn: studentPortalApi.appeals,
  });

  const create = useMutation({
    mutationFn: () =>
      studentPortalApi.createAppeal({
        resultType,
        resultId: resultId || undefined,
        resultTitle: resultTitle || 'Custom result review',
        requestedOutcome,
        reason,
      }),
    onSuccess: () => {
      toast.success('Appeal submitted');
      setResultId('');
      setResultTitle('');
      setRequestedOutcome('');
      setReason('');
      void queryClient.invalidateQueries({ queryKey: ['student-portal'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to submit appeal'),
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My appeals"
        description="Request a review of a published result under school-controlled workflow."
      />
      {appeals.isError && <PortalError onRetry={() => appeals.refetch()} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Appeal history</CardTitle>
            <CardDescription>{appeals.data?.pending ?? 0} pending appeal(s).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {appeals.data?.items.length ? (
              appeals.data.items.map((appeal) => (
                <div key={appeal.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{appeal.resultTitle}</p>
                      <p className="text-xs text-muted-foreground">
                        {appeal.referenceNumber} · {appeal.resultType} ·{' '}
                        {new Date(appeal.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="outline">{appeal.status}</Badge>
                  </div>
                  {appeal.originalResult && (
                    <p className="mt-2 text-xs">Original: {appeal.originalResult}</p>
                  )}
                  <p className="mt-2 whitespace-pre-wrap">{appeal.reason}</p>
                  {appeal.decisionNote && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Decision: {appeal.decisionNote}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No appeals submitted yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>New appeal</CardTitle>
            <CardDescription>
              Select a published result and explain the basis for review.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="result">Published result</Label>
              <select
                id="result"
                value={resultId}
                onChange={(event) => {
                  const selected = appeals.data?.appealableResults.find(
                    (item) => item.resultId === event.target.value,
                  );
                  setResultId(event.target.value);
                  setResultType(selected?.resultType ?? 'EXAM');
                  setResultTitle(selected?.title ?? '');
                }}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">Select a result</option>
                {appeals.data?.appealableResults.map((result) => (
                  <option key={`${result.resultType}-${result.resultId}`} value={result.resultId}>
                    {result.title} - {result.originalResult}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="outcome">Requested outcome</Label>
              <Input
                id="outcome"
                value={requestedOutcome}
                onChange={(event) => setRequestedOutcome(event.target.value)}
                placeholder="Review and correct the recorded mark"
              />
            </div>
            <div>
              <Label htmlFor="reason">Reason</Label>
              <textarea
                id="reason"
                rows={6}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              />
            </div>
            <Button
              className="w-full"
              disabled={
                !resultId ||
                requestedOutcome.trim().length < 3 ||
                reason.trim().length < 10 ||
                create.isPending
              }
              onClick={() => create.mutate()}
            >
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit appeal
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
