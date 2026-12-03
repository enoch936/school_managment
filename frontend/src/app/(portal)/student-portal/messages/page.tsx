'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  Clock,
  Loader2,
  MessageSquare,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  MessageComposer,
  MessageRow,
  STUDENT_CATEGORIES,
  formatDateTime,
} from '@/features/communication/components';
import { studentCommunicationApi } from '@/features/communication/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';
import type {
  CommunicationMessageCategory,
  CommunicationReportReason,
} from '@/lib/api/domain';

const REPORT_REASONS: Array<{ value: CommunicationReportReason; label: string }> = [
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'ABUSE', label: 'Abuse' },
  { value: 'THREAT', label: 'Threat' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate content' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'OTHER', label: 'Other concern' },
];

function statusClass(status: string): string {
  if (status === 'APPROVED') return 'bg-emerald-100 text-emerald-800';
  if (status === 'DECLINED' || status === 'CANCELLED') return 'bg-rose-100 text-rose-800';
  if (status === 'COMPLETED') return 'bg-slate-100 text-slate-700';
  return 'bg-sky-100 text-sky-800';
}

export default function StudentMessagesPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [teacherId, setTeacherId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [initialCategory, setInitialCategory] =
    useState<CommunicationMessageCategory>('GENERAL');
  const [initialMessage, setInitialMessage] = useState('');
  const [reportMessageId, setReportMessageId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState<CommunicationReportReason>('HARASSMENT');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBlock, setReportBlock] = useState(true);

  const [consultTeacherId, setConsultTeacherId] = useState('');
  const [consultSubjectId, setConsultSubjectId] = useState('');
  const [consultScheduledAt, setConsultScheduledAt] = useState('');
  const [consultTopic, setConsultTopic] = useState('');
  const [consultMode, setConsultMode] = useState('IN_PERSON');
  const [consultLocation, setConsultLocation] = useState('');

  const lastReadRef = useRef<string | null>(null);

  const overview = useQuery({
    queryKey: ['communication', 'student', 'overview'],
    queryFn: studentCommunicationApi.overview,
  });
  const conversations = useQuery({
    queryKey: ['communication', 'student', 'conversations', search],
    queryFn: () => studentCommunicationApi.conversations({ search, pageSize: 100 }),
  });
  const detail = useQuery({
    queryKey: ['communication', 'student', 'conversation', selectedId],
    queryFn: () => studentCommunicationApi.conversation(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['communication', 'student'] }),
      queryClient.invalidateQueries({ queryKey: ['student-portal', 'overview'] }),
      queryClient.invalidateQueries({ queryKey: ['student-portal', 'messages'] }),
    ]);
  };

  const markRead = useMutation({
    mutationFn: (id: string) => studentCommunicationApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['communication', 'student', 'conversations'],
      });
      void queryClient.invalidateQueries({ queryKey: ['communication', 'student', 'overview'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to update read state'),
  });

  useEffect(() => {
    if (!selectedId || !detail.data) return;
    if (lastReadRef.current === selectedId) return;
    lastReadRef.current = selectedId;
    if (detail.data.unreadCount > 0) markRead.mutate(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, detail.data?.unreadCount]);

  const createConversation = useMutation({
    mutationFn: () =>
      studentCommunicationApi.createConversation({
        teacherId,
        subjectId: subjectId || undefined,
        initialMessage: initialMessage.trim() || undefined,
        category: initialCategory,
      }),
    onSuccess: (conversation) => {
      toast.success('Conversation ready');
      setShowNew(false);
      setInitialMessage('');
      setInitialCategory('GENERAL');
      setSelectedId(conversation.id);
      lastReadRef.current = conversation.id;
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to start conversation'),
  });

  const sendMessage = useMutation({
    mutationFn: (payload: Parameters<typeof studentCommunicationApi.sendMessage>[1]) =>
      studentCommunicationApi.sendMessage(selectedId as string, payload),
    onSuccess: () => {
      void invalidateAll();
      void queryClient.invalidateQueries({
        queryKey: ['communication', 'student', 'conversation', selectedId],
      });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to send message'),
  });

  const requestConsultation = useMutation({
    mutationFn: () =>
      studentCommunicationApi.requestConsultation({
        teacherId: consultTeacherId,
        subjectId: consultSubjectId || undefined,
        scheduledAt: new Date(consultScheduledAt).toISOString(),
        topic: consultTopic,
        mode: consultMode,
        location: consultLocation || undefined,
      }),
    onSuccess: () => {
      toast.success('Consultation requested');
      setConsultTopic('');
      setConsultScheduledAt('');
      setConsultLocation('');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to request consultation'),
  });

  const cancelConsultation = useMutation({
    mutationFn: (id: string) => studentCommunicationApi.cancelConsultation(id),
    onSuccess: () => {
      toast.success('Consultation cancelled');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to cancel consultation'),
  });

  const reportMessage = useMutation({
    mutationFn: () =>
      studentCommunicationApi.reportMessage(reportMessageId as string, {
        reason: reportReason,
        details: reportDetails.trim() || undefined,
        blockUser: reportBlock,
      }),
    onSuccess: () => {
      toast.success('Report sent to the safeguarding team');
      setReportMessageId(null);
      setReportDetails('');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to report message'),
  });

  const teachers = useMemo(() => overview.data?.teachers ?? [], [overview.data?.teachers]);
  const selectedTeacher = useMemo(
    () => teachers.find((teacher) => teacher.id === teacherId),
    [teachers, teacherId],
  );
  const consultTeacher = useMemo(
    () => teachers.find((teacher) => teacher.id === consultTeacherId),
    [teachers, consultTeacherId],
  );
  const currentConversation = detail.data;
  const list = conversations.data?.data ?? overview.data?.conversations ?? [];

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Teacher communication"
        description="Private subject conversations, office hours, consultations, delivery state, and safeguarding reports."
      />
      {overview.isError && <PortalError onRetry={() => overview.refetch()} />}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Conversations</CardTitle>
                <CardDescription>
                  {overview.data?.unreadNotifications ?? 0} unread notifications
                </CardDescription>
              </div>
              <Button size="sm" onClick={() => setShowNew((value) => !value)}>
                <Plus className="mr-2 h-4 w-4" />
                New
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search conversations"
                  className="pl-8"
                />
              </div>
              <div className="max-h-[560px] space-y-2 overflow-y-auto">
                {list.length ? (
                  list.map((conversation) => (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => setSelectedId(conversation.id)}
                      className={`w-full rounded-md border p-3 text-left text-sm transition-colors ${
                        selectedId === conversation.id
                          ? 'border-primary bg-primary/5'
                          : 'hover:bg-accent'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-medium">
                          {conversation.title ??
                            conversation.subject?.name ??
                            conversation.teacherName ??
                            'Conversation'}
                        </p>
                        {conversation.unreadCount > 0 && (
                          <Badge>{conversation.unreadCount}</Badge>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {conversation.lastMessage?.body || 'No messages yet'}
                      </p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {conversation.teacherName ?? conversation.type}
                        {conversation.isLocked ? ' · Locked' : ''}
                      </p>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No conversations yet.</p>
                )}
              </div>
            </CardContent>
          </Card>

          {showNew && (
            <Card>
              <CardHeader>
                <CardTitle>Start a conversation</CardTitle>
                <CardDescription>Only assigned teachers are listed.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label htmlFor="teacher">Teacher</Label>
                  <select
                    id="teacher"
                    value={teacherId}
                    onChange={(event) => {
                      setTeacherId(event.target.value);
                      setSubjectId('');
                    }}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    <option value="">Select teacher</option>
                    {teachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="subject">Subject</Label>
                  <select
                    id="subject"
                    value={subjectId}
                    onChange={(event) => setSubjectId(event.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    <option value="">General conversation</option>
                    {(selectedTeacher?.subjects ?? []).map((subject) => (
                      <option key={subject.id} value={subject.id}>
                        {subject.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="category">First message category</Label>
                  <select
                    id="category"
                    value={initialCategory}
                    onChange={(event) =>
                      setInitialCategory(event.target.value as CommunicationMessageCategory)
                    }
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    {STUDENT_CATEGORIES.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={3}
                  value={initialMessage}
                  onChange={(event) => setInitialMessage(event.target.value)}
                  placeholder="Optional first message"
                  className="w-full rounded-md border border-input bg-background p-2 text-sm"
                />
                <Button
                  className="w-full"
                  disabled={!teacherId || createConversation.isPending}
                  onClick={() => createConversation.mutate()}
                >
                  {createConversation.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Open conversation
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card className="min-h-[480px]">
            <CardHeader>
              <CardTitle>
                {currentConversation?.title ??
                  currentConversation?.subject?.name ??
                  'Select a conversation'}
              </CardTitle>
              <CardDescription>
                {currentConversation
                  ? `${currentConversation.type.replaceAll('_', ' ').toLowerCase()}${
                      currentConversation.teacherName
                        ? ` · ${currentConversation.teacherName}`
                        : ''
                    }`
                  : 'Choose a conversation to view messages, receipts, and pinned items.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!selectedId && (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <MessageSquare className="h-8 w-8" />
                  No conversation selected
                </div>
              )}
              {selectedId && detail.isError && (
                <PortalError onRetry={() => detail.refetch()} />
              )}
              {selectedId && detail.isLoading && (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              )}
              {currentConversation && (
                <>
                  {currentConversation.isLocked && (
                    <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      This conversation is locked by school safeguarding. Messages can be read
                      but not sent.
                    </div>
                  )}
                  {currentConversation.pinnedMessages.length > 0 && (
                    <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Pinned messages
                      </p>
                      {currentConversation.pinnedMessages.map((message) => (
                        <p key={message.id} className="text-sm">
                          {message.body}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="space-y-3">
                    {currentConversation.messages.length ? (
                      currentConversation.messages.map((message) => (
                        <div key={message.id} className="space-y-2">
                          <MessageRow
                            message={message}
                            onReport={
                              message.sender.isMine
                                ? undefined
                                : () => {
                                    setReportMessageId(message.id);
                                    setReportDetails('');
                                  }
                            }
                          />
                          {reportMessageId === message.id && (
                            <div className="rounded-md border border-destructive/40 p-3">
                              <div className="flex items-center gap-2 text-sm font-medium text-destructive">
                                <ShieldAlert className="h-4 w-4" />
                                Report this message
                              </div>
                              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                <select
                                  value={reportReason}
                                  onChange={(event) =>
                                    setReportReason(
                                      event.target.value as CommunicationReportReason,
                                    )
                                  }
                                  className="rounded-md border border-input bg-background p-2 text-sm"
                                >
                                  {REPORT_REASONS.map((reason) => (
                                    <option key={reason.value} value={reason.value}>
                                      {reason.label}
                                    </option>
                                  ))}
                                </select>
                                <label className="flex items-center gap-2 text-sm">
                                  <input
                                    type="checkbox"
                                    checked={reportBlock}
                                    onChange={(event) => setReportBlock(event.target.checked)}
                                  />
                                  Block this user
                                </label>
                              </div>
                              <textarea
                                rows={2}
                                value={reportDetails}
                                onChange={(event) => setReportDetails(event.target.value)}
                                placeholder="What happened?"
                                className="mt-2 w-full rounded-md border border-input bg-background p-2 text-sm"
                              />
                              <div className="mt-2 flex gap-2">
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  disabled={reportMessage.isPending}
                                  onClick={() => reportMessage.mutate()}
                                >
                                  {reportMessage.isPending && (
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                  )}
                                  Submit report
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setReportMessageId(null)}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No messages yet.</p>
                    )}
                  </div>
                  {!currentConversation.isLocked && overview.data && (
                    <MessageComposer
                      policy={overview.data.policy}
                      uploader={studentCommunicationApi.uploadAttachment}
                      onSend={async (payload) => {
                        await sendMessage.mutateAsync(payload);
                      }}
                    />
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Office hours
            </CardTitle>
            <CardDescription>Times published by your assigned teachers.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.data?.officeHours.length ? (
              overview.data.officeHours.map((officeHour) => (
                <div key={officeHour.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">
                      {officeHour.teacherName ?? 'Teacher'}
                      {officeHour.subject ? ` · ${officeHour.subject.name}` : ''}
                    </p>
                    <Badge variant="outline">{officeHour.mode}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {officeHour.dayLabel} · {officeHour.startTime}-{officeHour.endTime}
                    {officeHour.location ? ` · ${officeHour.location}` : ''}
                  </p>
                  {officeHour.notes && <p className="mt-1 text-xs">{officeHour.notes}</p>}
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No office hours published.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" />
              Consultations
            </CardTitle>
            <CardDescription>Request a scheduled teacher consultation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={consultTeacherId}
                onChange={(event) => {
                  setConsultTeacherId(event.target.value);
                  setConsultSubjectId('');
                }}
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">Select teacher</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name}
                  </option>
                ))}
              </select>
              <select
                value={consultSubjectId}
                onChange={(event) => setConsultSubjectId(event.target.value)}
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">General</option>
                {(consultTeacher?.subjects ?? []).map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
              <Input
                type="datetime-local"
                value={consultScheduledAt}
                onChange={(event) => setConsultScheduledAt(event.target.value)}
              />
              <select
                value={consultMode}
                onChange={(event) => setConsultMode(event.target.value)}
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="IN_PERSON">In person</option>
                <option value="ONLINE">Online</option>
                <option value="HYBRID">Hybrid</option>
              </select>
              <Input
                value={consultLocation}
                onChange={(event) => setConsultLocation(event.target.value)}
                placeholder="Location or meeting link"
              />
              <Input
                value={consultTopic}
                onChange={(event) => setConsultTopic(event.target.value)}
                placeholder="Topic"
              />
            </div>
            <Button
              disabled={
                !consultTeacherId ||
                !consultScheduledAt ||
                consultTopic.trim().length < 3 ||
                requestConsultation.isPending
              }
              onClick={() => requestConsultation.mutate()}
            >
              {requestConsultation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Request consultation
            </Button>

            <div className="space-y-2">
              {overview.data?.consultations.length ? (
                overview.data.consultations.map((consultation) => (
                  <div key={consultation.id} className="rounded-md border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{consultation.topic}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(consultation.scheduledAt)} ·{' '}
                          {consultation.teacherName ?? 'Teacher'}
                          {consultation.subject ? ` · ${consultation.subject}` : ''}
                        </p>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] ${statusClass(
                          consultation.status,
                        )}`}
                      >
                        {consultation.statusLabel}
                      </span>
                    </div>
                    {consultation.responseNote && (
                      <p className="mt-1 text-xs">{consultation.responseNote}</p>
                    )}
                    {(consultation.status === 'REQUESTED' ||
                      consultation.status === 'APPROVED') && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="mt-2"
                        disabled={cancelConsultation.isPending}
                        onClick={() => cancelConsultation.mutate(consultation.id)}
                      >
                        Cancel request
                      </Button>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No consultations requested.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
