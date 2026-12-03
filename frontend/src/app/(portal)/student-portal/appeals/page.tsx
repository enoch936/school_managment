'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Paperclip, Send, X } from 'lucide-react';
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
  StudentAppealResultType,
  StudentAppealTargetOffice,
} from '@/lib/api/domain';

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

const CATEGORY_RESULT_TYPES: Record<StudentAppealCategory, StudentAppealResultType[]> = {
  INCORRECT_EXAM_MARKING: ['EXAM'],
  INCORRECT_ATTENDANCE_RECORD: ['ATTENDANCE'],
  MISSING_EXAMINATION_MARK: ['EXAM'],
  INCORRECT_ASSIGNMENT_MARK: ['ASSIGNMENT'],
  UNFAIR_GRADING: ['EXAM', 'ASSIGNMENT'],
  EXAMINATION_IRREGULARITY: ['EXAM'],
  TIMETABLE_CONFLICT: ['OTHER'],
  ENROLLMENT_ERROR: ['OTHER'],
  DISCIPLINARY_DECISION: ['OTHER'],
  UNFAIR_TREATMENT: ['OTHER'],
  OTHER_ACADEMIC_COMPLAINT: ['EXAM', 'ASSIGNMENT', 'ATTENDANCE', 'OTHER'],
};

const TARGET_OFFICE_LABELS: Record<StudentAppealTargetOffice, string> = {
  TEACHER: 'Subject teacher',
  EXAMINATION_OFFICE: 'Examination office',
  ADMINISTRATION: 'School administration',
};

function categoryForResultType(resultType: StudentAppealResultType | ''): StudentAppealCategory | '' {
  if (resultType === 'EXAM') return 'INCORRECT_EXAM_MARKING';
  if (resultType === 'ASSIGNMENT') return 'INCORRECT_ASSIGNMENT_MARK';
  if (resultType === 'ATTENDANCE') return 'INCORRECT_ATTENDANCE_RECORD';
  if (resultType === 'OTHER') return 'OTHER_ACADEMIC_COMPLAINT';
  return '';
}

function defaultOffice(category: StudentAppealCategory | ''): StudentAppealTargetOffice {
  if (category === 'EXAMINATION_IRREGULARITY' || category === 'MISSING_EXAMINATION_MARK') {
    return 'EXAMINATION_OFFICE';
  }
  if (
    category === 'INCORRECT_EXAM_MARKING' ||
    category === 'INCORRECT_ASSIGNMENT_MARK' ||
    category === 'INCORRECT_ATTENDANCE_RECORD' ||
    category === 'UNFAIR_GRADING'
  ) {
    return 'TEACHER';
  }
  return 'ADMINISTRATION';
}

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

async function uploadFiles(files: FileList | null): Promise<StudentAppealAttachmentInput[]> {
  const selected = Array.from(files ?? []);
  const uploaded: StudentAppealAttachmentInput[] = [];
  for (const file of selected) {
    if (file.size > 4 * 1024 * 1024) {
      throw new Error(`${file.name} is larger than 4 MiB`);
    }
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
    const attachment = await studentPortalApi.uploadAppealAttachment({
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

function AppealDetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState<StudentAppealAttachmentInput[]>([]);
  const [uploading, setUploading] = useState(false);

  const detail = useQuery({
    queryKey: ['student-portal', 'appeals', id],
    queryFn: () => studentPortalApi.appeal(id),
  });

  const send = useMutation({
    mutationFn: () => studentPortalApi.sendAppealMessage(id, { body, attachments }),
    onSuccess: () => {
      setBody('');
      setAttachments([]);
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'appeals'] });
      toast.success('Message sent');
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to send message'),
  });

  const submitDraft = useMutation({
    mutationFn: () => studentPortalApi.submitAppeal(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'appeals'] });
      toast.success('Draft submitted for review');
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to submit draft'),
  });

  const addFiles = async (files: FileList | null) => {
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files);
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
  return (
    <Card data-appeal-id={appeal.id}>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {appeal.resultTitle}
              <Badge className={statusClass(appeal.status)}>{appeal.statusLabel}</Badge>
            </CardTitle>
            <CardDescription>
              {appeal.referenceNumber} · {appeal.categoryLabel} · {appeal.targetOfficeLabel}
            </CardDescription>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Result</p>
            <p>{appeal.resultTitle}</p>
            {appeal.originalResult && (
              <p className="text-xs text-muted-foreground">Original: {appeal.originalResult}</p>
            )}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Submitted</p>
            <p>{formatDate(appeal.submittedAt ?? appeal.createdAt)}</p>
            {appeal.assignedReviewerName && (
              <p className="text-xs text-muted-foreground">
                Reviewer: {appeal.assignedReviewerName}
              </p>
            )}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Requested outcome</p>
            <p className="whitespace-pre-wrap">{appeal.requestedOutcome}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Reason</p>
            <p className="whitespace-pre-wrap">{appeal.reason}</p>
          </div>
        </div>

        {appeal.decisionNote && (
          <div className="rounded-md border bg-muted/30 p-3 text-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Decision
            </p>
            <p className="mt-1 whitespace-pre-wrap">{appeal.decisionNote}</p>
            {appeal.revisedResult && (
              <p className="mt-2 text-xs font-medium">Revised result: {appeal.revisedResult}</p>
            )}
          </div>
        )}

        {appeal.attachments.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Your evidence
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
            <div key={message.id} className="rounded-md border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">{message.authorName}</p>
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

        <div className="space-y-3">
          <p className="text-sm font-medium">Status history</p>
          <div className="space-y-2">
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
        </div>

        {appeal.gradeRevisions.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium">Grade revisions</p>
            {appeal.gradeRevisions.map((revision) => (
              <div key={revision.id} className="rounded-md border p-3 text-sm">
                <p className="font-medium">
                  {revision.originalGrade ?? '-'} → {revision.revisedGrade ?? '-'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {revision.reviewerName ?? 'Reviewer'} · {formatDate(revision.approvedAt)}
                </p>
                <p className="mt-1 whitespace-pre-wrap">{revision.reason}</p>
              </div>
            ))}
          </div>
        )}

        {appeal.status === 'DRAFT' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
            <p className="text-sm text-muted-foreground">
              This appeal is still a draft. Submit it to send it for review.
            </p>
            <Button
              type="button"
              disabled={submitDraft.isPending}
              onClick={() => submitDraft.mutate()}
            >
              {submitDraft.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit draft
            </Button>
          </div>
        ) : appeal.canReply ? (
          <div className="space-y-2 rounded-md border p-3">
            <Label htmlFor="appeal-message">Reply to reviewer</Label>
            <textarea
              id="appeal-message"
              rows={4}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              className="w-full rounded-md border border-input bg-background p-2 text-sm"
              placeholder="Provide requested information or add context"
            />
            {attachments.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {attachments.length} attachment(s) ready to send
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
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
                Send message
              </Button>
            </div>
          </div>
        ) : (
          <p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
            This appeal is closed for student replies.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

interface AppealFormState {
  resultId: string;
  resultType: StudentAppealResultType | '';
  questionId: string;
  category: StudentAppealCategory | '';
  targetOffice: StudentAppealTargetOffice;
  resultTitle: string;
  originalResult: string;
  requestedOutcome: string;
  reason: string;
}

const EMPTY_FORM: AppealFormState = {
  resultId: '',
  resultType: '',
  questionId: '',
  category: '',
  targetOffice: 'ADMINISTRATION',
  resultTitle: '',
  originalResult: '',
  requestedOutcome: '',
  reason: '',
};

export default function StudentAppealsPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<AppealFormState>(EMPTY_FORM);
  const [attachments, setAttachments] = useState<StudentAppealAttachmentInput[]>([]);
  const [uploading, setUploading] = useState(false);

  const appeals = useQuery({
    queryKey: ['student-portal', 'appeals'],
    queryFn: studentPortalApi.appeals,
  });

  const create = useMutation({
    mutationFn: (saveAsDraft: boolean) =>
      studentPortalApi.createAppeal({
        category: form.category as StudentAppealCategory,
        targetOffice: form.targetOffice,
        resultType: form.resultType as StudentAppealResultType,
        resultId: form.resultId || undefined,
        questionId: form.questionId || undefined,
        resultTitle: form.resultTitle,
        originalResult: form.originalResult || undefined,
        requestedOutcome: form.requestedOutcome,
        reason: form.reason,
        attachments,
        saveAsDraft,
      }),
    onSuccess: (created, saveAsDraft) => {
      toast.success(saveAsDraft ? 'Draft saved' : 'Appeal submitted');
      setForm(EMPTY_FORM);
      setAttachments([]);
      setSelectedId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'appeals'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to save appeal'),
  });

  const data = appeals.data;
  const results = data?.appealableResults ?? [];
  const selectedResult = results.find((result) => result.resultId === form.resultId);
  const allowedCategories = form.resultType
    ? (Object.keys(CATEGORY_LABELS) as StudentAppealCategory[]).filter((category) =>
        CATEGORY_RESULT_TYPES[category].includes(form.resultType as StudentAppealResultType),
      )
    : [];
  const canSubmit =
    Boolean(form.resultType && form.category) &&
    Boolean(form.resultTitle.trim()) &&
    Boolean(form.requestedOutcome.trim().length >= 3) &&
    Boolean(form.reason.trim().length >= 10) &&
    (form.resultType === 'OTHER' || Boolean(form.resultId));

  const selectResult = (value: string) => {
    if (!value) {
      setForm(EMPTY_FORM);
      return;
    }
    if (value === 'OTHER') {
      const category = categoryForResultType('OTHER');
      setForm({
        ...EMPTY_FORM,
        resultType: 'OTHER',
        category,
        targetOffice: defaultOffice(category),
        resultTitle: 'Academic complaint',
      });
      return;
    }
    const result = results.find((item) => item.resultId === value);
    if (!result) return;
    const category = categoryForResultType(result.resultType);
    setForm({
      ...EMPTY_FORM,
      resultId: result.resultId,
      resultType: result.resultType,
      category,
      targetOffice: defaultOffice(category),
      resultTitle: result.title,
      originalResult: result.originalResult,
    });
  };

  const addFiles = async (files: FileList | null) => {
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files);
      setAttachments((current) => [...current, ...uploaded].slice(0, 10));
    } catch (error) {
      toast.error((error as Error).message || 'Unable to upload attachment');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My appeals"
        description="Appeal a published result or raise an academic complaint and track the review in one place."
      />
      {appeals.isError && <PortalError onRetry={() => appeals.refetch()} />}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Appeal history</CardTitle>
              <CardDescription>
                {data?.pending ?? 0} active appeal(s). Select an appeal to view messages and status.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data?.items.length ? (
                data.items.map((appeal) => (
                  <button
                    key={appeal.id}
                    type="button"
                    onClick={() => setSelectedId(appeal.id)}
                    className="w-full rounded-md border p-3 text-left text-sm transition hover:bg-muted/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{appeal.resultTitle}</p>
                        <p className="text-xs text-muted-foreground">
                          {appeal.referenceNumber} · {appeal.categoryLabel} ·{' '}
                          {formatDate(appeal.lastActivityAt)}
                        </p>
                      </div>
                      <Badge className={statusClass(appeal.status)}>{appeal.statusLabel}</Badge>
                    </div>
                    {appeal.originalResult && (
                      <p className="mt-2 text-xs">Original: {appeal.originalResult}</p>
                    )}
                    <p className="mt-2 line-clamp-2 text-muted-foreground">{appeal.reason}</p>
                  </button>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No appeals submitted yet.</p>
              )}
            </CardContent>
          </Card>

          {selectedId && (
            <AppealDetailPanel
              key={selectedId}
              id={selectedId}
              onClose={() => setSelectedId(null)}
            />
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>New appeal</CardTitle>
            <CardDescription>
              Choose a published result or file a general academic complaint.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="appeal-result">Published result or complaint</Label>
              <select
                id="appeal-result"
                value={form.resultType === 'OTHER' ? 'OTHER' : form.resultId}
                onChange={(event) => selectResult(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">Select a result</option>
                {results.map((result) => (
                  <option key={`${result.resultType}-${result.resultId}`} value={result.resultId}>
                    {result.title} - {result.originalResult}
                  </option>
                ))}
                <option value="OTHER">General academic complaint (no result)</option>
              </select>
            </div>

            {form.resultType && (
              <>
                <div>
                  <Label htmlFor="appeal-category">Category</Label>
                  <select
                    id="appeal-category"
                    value={form.category}
                    onChange={(event) => {
                      const category = event.target.value as StudentAppealCategory;
                      setForm((current) => ({
                        ...current,
                        category,
                        targetOffice: defaultOffice(category),
                      }));
                    }}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    {allowedCategories.map((category) => (
                      <option key={category} value={category}>
                        {CATEGORY_LABELS[category]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <Label htmlFor="appeal-office">Send to</Label>
                  <select
                    id="appeal-office"
                    value={form.targetOffice}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        targetOffice: event.target.value as StudentAppealTargetOffice,
                      }))
                    }
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    {(Object.keys(TARGET_OFFICE_LABELS) as StudentAppealTargetOffice[]).map(
                      (office) => (
                        <option key={office} value={office}>
                          {TARGET_OFFICE_LABELS[office]}
                        </option>
                      ),
                    )}
                  </select>
                </div>

                {selectedResult && selectedResult.questions.length > 0 && (
                  <div>
                    <Label htmlFor="appeal-question">Question (optional)</Label>
                    <select
                      id="appeal-question"
                      value={form.questionId}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, questionId: event.target.value }))
                      }
                      className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                    >
                      <option value="">Whole result</option>
                      {selectedResult.questions.map((question) => (
                        <option key={question.id} value={question.id}>
                          Question {question.sequence} ·{' '}
                          {question.awardedPoints ?? 0}/{question.points} marks
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <Label htmlFor="appeal-outcome">Requested outcome</Label>
                  <Input
                    id="appeal-outcome"
                    value={form.requestedOutcome}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, requestedOutcome: event.target.value }))
                    }
                    placeholder="Review and correct the recorded mark"
                  />
                </div>

                <div>
                  <Label htmlFor="appeal-reason">Reason</Label>
                  <textarea
                    id="appeal-reason"
                    rows={6}
                    value={form.reason}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, reason: event.target.value }))
                    }
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                    placeholder="Explain what is wrong and include any relevant details"
                  />
                </div>

                <div>
                  <Label htmlFor="appeal-files">Evidence (optional)</Label>
                  <Input
                    id="appeal-files"
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg,.webp"
                    className="mt-1 text-xs"
                    disabled={uploading}
                    onChange={(event) => {
                      void addFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  {attachments.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {attachments.map((attachment) => attachment.name).join(', ')}
                    </p>
                  )}
                  {uploading && <Loader2 className="mt-2 h-4 w-4 animate-spin" />}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    disabled={!canSubmit || create.isPending || uploading}
                    onClick={() => create.mutate(false)}
                  >
                    {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Submit appeal
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={!canSubmit || create.isPending || uploading}
                    onClick={() => create.mutate(true)}
                  >
                    Save draft
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
