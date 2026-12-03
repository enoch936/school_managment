'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Paperclip, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { studentPortalApi, type StudentAppealAttachmentInput } from '@/features/student-portal/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';
import { downloadBlob } from '@/lib/api/download';
import type {
  StudentAppealAttachment,
  StudentAppealCategory,
  StudentAppealStatus,
} from '@/lib/api/domain';

const STATUS_LABELS: Record<StudentAppealStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted',
  UNDER_REVIEW: 'Under review',
  UNDER_TEACHER_REVIEW: 'Under teacher review',
  FORWARDED_TO_EXAMINATION_OFFICER: 'Forwarded to examination officer',
  UNDER_ADMINISTRATION_REVIEW: 'Under administration review',
  INFORMATION_REQUIRED: 'More information requested',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
};

const CATEGORY_LABELS: Record<StudentAppealCategory, string> = {
  INCORRECT_EXAM_MARKING: 'Incorrect examination marking',
  INCORRECT_ATTENDANCE_RECORD: 'Incorrect attendance record',
  MISSING_EXAMINATION_MARK: 'Missing examination mark',
  INCORRECT_ASSIGNMENT_MARK: 'Incorrect assignment mark',
  UNFAIR_GRADING: 'Unfair grading',
  EXAMINATION_IRREGULARITY: 'Examination irregularity',
  TIMETABLE_CONFLICT: 'Timetable conflict',
  ENROLLMENT_ERROR: 'Enrollment error',
  DISCIPLINARY_DECISION: 'Disciplinary decision',
  UNFAIR_TREATMENT: 'Unfair treatment',
  OTHER_ACADEMIC_COMPLAINT: 'Other academic complaint',
};

const PRIMARY_STATUSES: StudentAppealStatus[] = [
  'SUBMITTED',
  'UNDER_TEACHER_REVIEW',
  'FORWARDED_TO_EXAMINATION_OFFICER',
  'UNDER_ADMINISTRATION_REVIEW',
  'INFORMATION_REQUIRED',
];

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusClass(status: string): string {
  if (status === 'APPROVED') return 'bg-emerald-100 text-emerald-800';
  if (status === 'REJECTED') return 'bg-rose-100 text-rose-800';
  if (status === 'INFORMATION_REQUIRED') return 'bg-amber-100 text-amber-800';
  if (status === 'CLOSED') return 'bg-slate-100 text-slate-700';
  return 'bg-sky-100 text-sky-800';
}

async function uploadFiles(
  files: FileList | null,
  uploader: typeof studentPortalApi.uploadAppealReviewAttachment,
): Promise<StudentAppealAttachmentInput[]> {
  const selected = Array.from(files ?? []);
  const uploaded: StudentAppealAttachmentInput[] = [];
  for (const file of selected) {
    if (file.size > 4 * 1024 * 1024) throw new Error(`${file.name} is larger than 4 MiB`);
    if (!['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      throw new Error(`${file.name} must be a PDF, PNG, JPEG, or WebP file`);
    }
    const contentBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result ?? '');
        resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result);
      };
      reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
      reader.readAsDataURL(file);
    });
    const attachment = await uploader({
      filename: file.name,
      mimeType: file.type,
      contentBase64,
    });
    uploaded.push({
      key: attachment.key,
      name: attachment.name,
      mimeType: attachment.mimeType ?? file.type,
      sizeBytes: attachment.sizeBytes ?? file.size,
    });
  }
  return uploaded;
}

function AttachmentLinks({ attachments }: { attachments: StudentAppealAttachment[] }) {
  if (!attachments.length) return null;
  const download = (attachment: StudentAppealAttachment) => {
    if (!attachment.url) {
      toast.error('This attachment is not available for download');
      return;
    }
    void downloadBlob(attachment.url, { filename: attachment.name }).catch((error: Error) => {
      toast.error(error.message || 'Unable to download attachment');
    });
  };
  return (
    <div className="flex flex-wrap gap-2">
      {attachments.map((attachment) => (
        <Button
          key={attachment.key}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => download(attachment)}
        >
          <Paperclip className="mr-2 h-3.5 w-3.5" />
          {attachment.name}
        </Button>
      ))}
    </div>
  );
}

function AppealReviewDetail({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [internal, setInternal] = useState(false);
  const [attachments, setAttachments] = useState<StudentAppealAttachmentInput[]>([]);
  const [uploading, setUploading] = useState(false);
  const [transitionStatus, setTransitionStatus] = useState<StudentAppealStatus | ''>('');
  const [reviewNote, setReviewNote] = useState('');
  const [decisionNote, setDecisionNote] = useState('');
  const [revisedResult, setRevisedResult] = useState('');
  const [revisedScore, setRevisedScore] = useState('');
  const [revisionReason, setRevisionReason] = useState('');

  const detail = useQuery({
    queryKey: ['student-portal', 'appeal-reviews', id],
    queryFn: () => studentPortalApi.appealReview(id),
  });

  const send = useMutation({
    mutationFn: () =>
      studentPortalApi.sendAppealReviewMessage(id, { body, attachments, isInternal: internal }),
    onSuccess: () => {
      setBody('');
      setAttachments([]);
      setInternal(false);
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'appeal-reviews'] });
      toast.success('Message sent');
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to send message'),
  });

  const transition = useMutation({
    mutationFn: () =>
      studentPortalApi.transitionAppeal(id, {
        status: transitionStatus as StudentAppealStatus,
        reviewNote: reviewNote.trim() || undefined,
        decisionNote: decisionNote.trim() || undefined,
        revisedResult: revisedResult.trim() || undefined,
        revisedScore: revisedScore ? Number(revisedScore) : undefined,
        revisionReason: revisionReason.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Appeal status updated');
      setTransitionStatus('');
      setReviewNote('');
      setDecisionNote('');
      setRevisedResult('');
      setRevisedScore('');
      setRevisionReason('');
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'appeal-reviews'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to update appeal'),
  });

  const addFiles = async (files: FileList | null) => {
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files, studentPortalApi.uploadAppealReviewAttachment);
      setAttachments((current) => [...current, ...uploaded].slice(0, 10));
    } catch (error) {
      toast.error((error as Error).message || 'Unable to upload attachment');
    } finally {
      setUploading(false);
    }
  };

  if (detail.isError) return <PortalError onRetry={() => detail.refetch()} />;
  if (detail.isLoading || !detail.data) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading appeal...
        </CardContent>
      </Card>
    );
  }

  const appeal = detail.data;
  const transitions = appeal.availableTransitions;
  const effectiveStatus = transitionStatus || transitions[0] || '';
  const isDecision =
    effectiveStatus === 'APPROVED' || effectiveStatus === 'REJECTED';
  const needsScore =
    effectiveStatus === 'APPROVED' &&
    (appeal.resultType === 'EXAM' || appeal.resultType === 'ASSIGNMENT');
  const needsAttendanceStatus = effectiveStatus === 'APPROVED' && appeal.resultType === 'ATTENDANCE';

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {appeal.resultTitle}
              <Badge className={statusClass(appeal.status)}>{appeal.statusLabel}</Badge>
            </CardTitle>
            <CardDescription>
              {appeal.referenceNumber} · {appeal.student.firstName} {appeal.student.lastName} (
              {appeal.student.studentNumber})
            </CardDescription>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>
            Close panel
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Category</p>
            <p>{appeal.categoryLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Target office</p>
            <p>{appeal.targetOfficeLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Original result</p>
            <p>{appeal.originalResult ?? '-'}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Assigned reviewer</p>
            <p>{appeal.assignedReviewerName ?? 'Unassigned'}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Requested outcome</p>
            <p className="whitespace-pre-wrap">{appeal.requestedOutcome}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Reason</p>
            <p className="whitespace-pre-wrap">{appeal.reason}</p>
          </div>
        </div>

        {appeal.attachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Student evidence
            </p>
            <AttachmentLinks attachments={appeal.attachments} />
          </div>
        )}

        <div className="space-y-3">
          <p className="text-sm font-medium">Conversation</p>
          {appeal.messages.length === 0 && (
            <p className="text-sm text-muted-foreground">No messages yet.</p>
          )}
          {appeal.messages.map((message) => (
            <div
              key={message.id}
              className={
                message.isInternal
                  ? 'rounded-md border border-amber-300 bg-amber-50 p-3 text-sm'
                  : 'rounded-md border p-3 text-sm'
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {message.authorName}
                  {message.isInternal && (
                    <Badge variant="outline" className="ml-2">
                      Internal
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{formatDate(message.createdAt)}</p>
              </div>
              <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
              {message.attachments.length > 0 && (
                <div className="mt-2">
                  <AttachmentLinks attachments={message.attachments} />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-md border p-3">
          <p className="text-sm font-medium">Message student</p>
          <textarea
            rows={4}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className="w-full rounded-md border border-input bg-background p-2 text-sm"
            placeholder="Reply, request more information, or add an internal note"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="max-w-xs text-xs"
                disabled={uploading}
                onChange={(event) => {
                  void addFiles(event.target.files);
                  event.target.value = '';
                }}
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={internal}
                  onChange={(event) => setInternal(event.target.checked)}
                />
                Internal note
              </label>
              {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
            </div>
            <Button
              type="button"
              disabled={!body.trim() || send.isPending || uploading}
              onClick={() => send.mutate()}
            >
              {send.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              Send
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-md border p-3">
          <p className="text-sm font-medium">Update workflow</p>
          {transitions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No transitions are available for this appeal in its current state.
            </p>
          ) : (
            <>
              <div>
                <Label htmlFor="transition-status">Next status</Label>
                <select
                  id="transition-status"
                  value={effectiveStatus}
                  onChange={(event) =>
                    setTransitionStatus(event.target.value as StudentAppealStatus)
                  }
                  className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                >
                  {transitions.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="review-note">Review note</Label>
                <textarea
                  id="review-note"
                  rows={3}
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                />
              </div>
              {isDecision && (
                <div>
                  <Label htmlFor="decision-note">Decision explanation</Label>
                  <textarea
                    id="decision-note"
                    rows={4}
                    value={decisionNote}
                    onChange={(event) => setDecisionNote(event.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                    placeholder="Explain the outcome to the student (at least 10 characters)"
                  />
                </div>
              )}
              {needsScore && (
                <div>
                  <Label htmlFor="revised-score">Revised score</Label>
                  <Input
                    id="revised-score"
                    type="number"
                    min={0}
                    value={revisedScore}
                    onChange={(event) => setRevisedScore(event.target.value)}
                  />
                </div>
              )}
              {needsAttendanceStatus && (
                <div>
                  <Label htmlFor="revised-attendance">Revised attendance status</Label>
                  <select
                    id="revised-attendance"
                    value={revisedResult}
                    onChange={(event) => setRevisedResult(event.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    <option value="">Select status</option>
                    <option value="PRESENT">Present</option>
                    <option value="ABSENT">Absent</option>
                    <option value="LATE">Late</option>
                    <option value="EXCUSED">Excused</option>
                    <option value="HALF_DAY">Half day</option>
                  </select>
                </div>
              )}
              {effectiveStatus === 'APPROVED' && (
                <div>
                  <Label htmlFor="revision-reason">Grade revision reason</Label>
                  <textarea
                    id="revision-reason"
                    rows={3}
                    value={revisionReason}
                    onChange={(event) => setRevisionReason(event.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                    placeholder="Required when changing a score or attendance record"
                  />
                </div>
              )}
              <Button
                type="button"
                disabled={
                  !effectiveStatus ||
                  transition.isPending ||
                  (isDecision && decisionNote.trim().length < 10) ||
                  (needsScore && (!revisedScore || revisionReason.trim().length < 5)) ||
                  (needsAttendanceStatus && (!revisedResult || revisionReason.trim().length < 5))
                }
                onClick={() => transition.mutate()}
              >
                {transition.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Apply transition
              </Button>
            </>
          )}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Status history</p>
          {appeal.statusEvents.map((event) => (
            <div key={event.id} className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline">{event.toStatusLabel}</Badge>
              <span className="text-muted-foreground">
                {event.actorName ?? 'System'} · {formatDate(event.createdAt)}
              </span>
              {event.note && <span className="text-muted-foreground">· {event.note}</span>}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AppealReviewsPage() {
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const queue = useQuery({
    queryKey: ['student-portal', 'appeal-reviews', status, category, search, assignedToMe],
    queryFn: () =>
      studentPortalApi.appealReviewQueue({
        status: status || undefined,
        category: category || undefined,
        search: search || undefined,
        assignedToMe: assignedToMe ? 'true' : undefined,
        pageSize: 50,
      }),
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Appeal reviews"
        description="Review student grade appeals, communicate securely, and record auditable decisions."
      />
      {queue.isError && <PortalError onRetry={() => queue.refetch()} />}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PRIMARY_STATUSES.slice(0, 4).map((item) => (
          <Card key={item}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {STATUS_LABELS[item]}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{queue.data?.counts[item] ?? 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Appeal queue</CardTitle>
            <CardDescription>
              {queue.data?.total ?? 0} appeal(s) in your review scope.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <Input
                placeholder="Search reference, result, or reason"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value)}
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">All active statuses</option>
                {(Object.keys(STATUS_LABELS) as StudentAppealStatus[]).map((item) => (
                  <option key={item} value={item}>
                    {STATUS_LABELS[item]}
                  </option>
                ))}
              </select>
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">All categories</option>
                {(Object.keys(CATEGORY_LABELS) as StudentAppealCategory[]).map((item) => (
                  <option key={item} value={item}>
                    {CATEGORY_LABELS[item]}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={assignedToMe}
                  onChange={(event) => setAssignedToMe(event.target.checked)}
                />
                Assigned to me only
              </label>
            </div>

            {queue.isLoading && (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading queue...
              </div>
            )}

            {!queue.isLoading && !queue.data?.items.length && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No appeals match these filters.
              </p>
            )}

            {queue.data?.items.map((appeal) => (
              <button
                key={appeal.id}
                type="button"
                onClick={() => setSelectedId(appeal.id)}
                className={
                  selectedId === appeal.id
                    ? 'w-full rounded-md border border-primary bg-primary/5 p-3 text-left text-sm'
                    : 'w-full rounded-md border p-3 text-left text-sm transition hover:bg-muted/40'
                }
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{appeal.resultTitle}</p>
                    <p className="text-xs text-muted-foreground">
                      {appeal.student.name} · {appeal.student.studentNumber}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {appeal.referenceNumber} · {appeal.categoryLabel}
                    </p>
                  </div>
                  <Badge className={statusClass(appeal.status)}>{appeal.statusLabel}</Badge>
                </div>
                <p className="mt-2 line-clamp-2 text-muted-foreground">{appeal.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Last activity {formatDate(appeal.lastActivityAt)}
                </p>
              </button>
            ))}
          </CardContent>
        </Card>

        {selectedId ? (
          <AppealReviewDetail
            key={selectedId}
            id={selectedId}
            onClose={() => setSelectedId(null)}
          />
        ) : (
          <Card>
            <CardContent className="flex min-h-[280px] items-center justify-center text-center text-sm text-muted-foreground">
              Select an appeal to review its evidence, conversation, and workflow.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
