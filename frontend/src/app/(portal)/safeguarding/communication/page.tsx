'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { safeguardingCommunicationApi } from '@/features/communication/api';
import { AttachmentLinks, formatDateTime } from '@/features/communication/components';
import { PortalError } from '@/features/student-portal/components';
import type { CommunicationReportStatus } from '@/lib/api/domain';

const STATUS_FILTERS: Array<{ value: '' | CommunicationReportStatus; label: string }> = [
  { value: '', label: 'All reports' },
  { value: 'OPEN', label: 'Open' },
  { value: 'UNDER_REVIEW', label: 'Under review' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'DISMISSED', label: 'Dismissed' },
];

function statusClass(status: string): string {
  if (status === 'RESOLVED') return 'bg-emerald-100 text-emerald-800';
  if (status === 'DISMISSED') return 'bg-slate-100 text-slate-700';
  if (status === 'UNDER_REVIEW') return 'bg-sky-100 text-sky-800';
  return 'bg-amber-100 text-amber-900';
}

export default function SafeguardingCommunicationPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'' | CommunicationReportStatus>('OPEN');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED'>(
    'UNDER_REVIEW',
  );
  const [resolutionNote, setResolutionNote] = useState('');
  const [lockConversation, setLockConversation] = useState(false);

  const reports = useQuery({
    queryKey: ['communication', 'safeguarding', 'reports', status, search],
    queryFn: () =>
      safeguardingCommunicationApi.reports({
        status: status || undefined,
        search: search || undefined,
        page: 1,
      }),
  });

  const detail = useQuery({
    queryKey: ['communication', 'safeguarding', 'report', selectedId],
    queryFn: () => safeguardingCommunicationApi.report(selectedId as string),
    enabled: Boolean(selectedId),
  });

  useEffect(() => {
    const report = detail.data;
    if (!report) return;
    setReviewStatus(report.status === 'OPEN' ? 'UNDER_REVIEW' : report.status);
    setResolutionNote(report.resolutionNote ?? '');
    setLockConversation(false);
  }, [detail.data]);

  const review = useMutation({
    mutationFn: () => {
      if (!selectedId) throw new Error('Select a report');
      if (reviewStatus === 'DISMISSED' && resolutionNote.trim().length < 3) {
        throw new Error('Add a note explaining why this report is dismissed');
      }
      return safeguardingCommunicationApi.review(selectedId, {
        status: reviewStatus,
        resolutionNote: resolutionNote.trim() || undefined,
        lockConversation:
          reviewStatus === 'RESOLVED' || reviewStatus === 'DISMISSED'
            ? lockConversation
            : undefined,
      });
    },
    onSuccess: () => {
      toast.success('Safeguarding report updated');
      void queryClient.invalidateQueries({ queryKey: ['communication', 'safeguarding'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to review report'),
  });

  const report = detail.data;
  const list = reports.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <ShieldAlert className="h-6 w-6" />
            Safeguarding reports
          </h1>
          <p className="text-sm text-muted-foreground">
            Review reported conversations, record outcomes, and lock conversations when needed.
            Full conversations are not exposed here by default.
          </p>
        </div>
        <Badge variant="outline" className="gap-1">
          <ShieldAlert className="h-3.5 w-3.5" />
          Restricted access
        </Badge>
      </div>
      {reports.isError && <PortalError onRetry={() => reports.refetch()} />}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Report queue</CardTitle>
            <CardDescription>Filter by status or search report details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search reports"
                className="pl-8"
              />
            </div>
            <select
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as '' | CommunicationReportStatus)
              }
              className="w-full rounded-md border border-input bg-background p-2 text-sm"
            >
              {STATUS_FILTERS.map((filter) => (
                <option key={filter.value} value={filter.value}>
                  {filter.label}
                </option>
              ))}
            </select>
            <div className="max-h-[560px] space-y-2 overflow-y-auto">
              {reports.isLoading && (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}
              {!reports.isLoading && !list.length && (
                <p className="text-sm text-muted-foreground">No reports match this filter.</p>
              )}
              {list.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-md border p-3 text-left text-sm transition-colors ${
                    selectedId === item.id ? 'border-primary bg-primary/5' : 'hover:bg-accent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{item.reason.replaceAll('_', ' ')}</p>
                    <span className={`rounded px-2 py-0.5 text-[11px] ${statusClass(item.status)}`}>
                      {item.statusLabel}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                    {item.details || item.reportedMessage?.body || 'No details provided'}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Reported by {item.reporter.name} · {formatDateTime(item.createdAt)}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="min-h-[520px]">
          <CardHeader>
            <CardTitle>{report ? report.reason.replaceAll('_', ' ') : 'Select a report'}</CardTitle>
            <CardDescription>
              {report
                ? `Reported ${formatDateTime(report.createdAt)} · ${report.statusLabel}`
                : 'Choose a report from the queue to review evidence and record an outcome.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {!selectedId && (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <ShieldAlert className="h-8 w-8" />
                No report selected
              </div>
            )}
            {selectedId && detail.isError && <PortalError onRetry={() => detail.refetch()} />}
            {selectedId && detail.isLoading && (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            {report && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Reporter
                    </p>
                    <p className="mt-1 font-medium">{report.reporter.name}</p>
                  </div>
                  <div className="rounded-md border p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Reported user
                    </p>
                    <p className="mt-1 font-medium">{report.reportedUser?.name ?? 'Not specified'}</p>
                  </div>
                  <div className="rounded-md border p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Conversation
                    </p>
                    <p className="mt-1">
                      {report.conversation
                        ? `${report.conversation.type.replaceAll('_', ' ').toLowerCase()}${
                            report.conversation.subject
                              ? ` · ${report.conversation.subject}`
                              : ''
                          }`
                        : 'Unavailable'}
                    </p>
                    {report.conversation?.teacherName && (
                      <p className="text-xs text-muted-foreground">
                        Teacher: {report.conversation.teacherName}
                      </p>
                    )}
                  </div>
                  <div className="rounded-md border p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      School
                    </p>
                    <p className="mt-1">{report.schoolName ?? 'Current school'}</p>
                  </div>
                </div>

                {report.details && (
                  <div className="rounded-md border bg-muted/30 p-3 text-sm">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Reporter notes
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{report.details}</p>
                  </div>
                )}

                <div className="rounded-md border p-3">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Reported message
                  </p>
                  {report.reportedMessage ? (
                    <div className="mt-2 space-y-2 text-sm">
                      <p className="text-xs text-muted-foreground">
                        {report.reportedMessage.categoryLabel} ·{' '}
                        {formatDateTime(report.reportedMessage.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap">{report.reportedMessage.body}</p>
                      <AttachmentLinks attachments={report.reportedMessage.attachments} />
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">
                      No specific message was attached to this report.
                    </p>
                  )}
                </div>

                <div className="space-y-3 rounded-md border p-3">
                  <p className="text-sm font-medium">Record review outcome</p>
                  <div>
                    <Label htmlFor="review-status">Status</Label>
                    <select
                      id="review-status"
                      value={reviewStatus}
                      onChange={(event) =>
                        setReviewStatus(
                          event.target.value as 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
                        )
                      }
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                    >
                      <option value="UNDER_REVIEW">Under review</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="DISMISSED">Dismissed</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="resolution-note">Resolution note</Label>
                    <textarea
                      id="resolution-note"
                      rows={4}
                      value={resolutionNote}
                      onChange={(event) => setResolutionNote(event.target.value)}
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                      placeholder="Document actions taken and the outcome"
                      maxLength={2000}
                    />
                  </div>
                  {(reviewStatus === 'RESOLVED' || reviewStatus === 'DISMISSED') && (
                    <label className="flex items-start gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={lockConversation}
                        onChange={(event) => setLockConversation(event.target.checked)}
                        className="mt-0.5"
                      />
                      <span>
                        Lock the conversation so no further messages can be sent
                        <span className="block text-xs text-muted-foreground">
                          Use when a safeguarding risk requires the conversation to stop.
                        </span>
                      </span>
                    </label>
                  )}
                  <Button disabled={review.isPending} onClick={() => review.mutate()}>
                    {review.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save review
                  </Button>
                  {report.resolvedAt && (
                    <p className="text-xs text-muted-foreground">
                      Last resolved {formatDateTime(report.resolvedAt)}
                    </p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
