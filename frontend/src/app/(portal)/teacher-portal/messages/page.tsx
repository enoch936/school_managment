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
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import * as teacherApiModule from '@/features/communication/api';
import { MessageComposer, MessageRow, formatDateTime } from '@/features/communication/components';
import { PortalError } from '@/features/student-portal/components';
import type { CommunicationOfficeHour } from '@/lib/api/domain';

const teacherCommunicationApi = teacherApiModule.teacherCommunicationApi;

const DAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

function statusClass(status: string): string {
  if (status === 'APPROVED') return 'bg-emerald-100 text-emerald-800';
  if (status === 'DECLINED' || status === 'CANCELLED') return 'bg-rose-100 text-rose-800';
  if (status === 'COMPLETED' || status === 'ENDED') return 'bg-slate-100 text-slate-700';
  if (status === 'LIVE') return 'bg-emerald-100 text-emerald-800';
  return 'bg-sky-100 text-sky-800';
}

interface OfficeHourFormState {
  subjectId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  mode: string;
  location: string;
  notes: string;
}

const EMPTY_OFFICE_HOUR: OfficeHourFormState = {
  subjectId: '',
  dayOfWeek: 1,
  startTime: '14:00',
  endTime: '15:00',
  mode: 'IN_PERSON',
  location: '',
  notes: '',
};

export default function TeacherMessagesPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showGroup, setShowGroup] = useState(false);
  const [groupAssignment, setGroupAssignment] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [officeHour, setOfficeHour] = useState<OfficeHourFormState>(EMPTY_OFFICE_HOUR);
  const [editingOfficeHourId, setEditingOfficeHourId] = useState<string | null>(null);
  const [sessionAssignment, setSessionAssignment] = useState('');
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionDescription, setSessionDescription] = useState('');
  const [sessionStartsAt, setSessionStartsAt] = useState('');
  const [sessionEndsAt, setSessionEndsAt] = useState('');
  const lastReadRef = useRef<string | null>(null);

  const overview = useQuery({
    queryKey: ['communication', 'teacher', 'overview'],
    queryFn: teacherCommunicationApi.overview,
  });
  const conversations = useQuery({
    queryKey: ['communication', 'teacher', 'conversations', search],
    queryFn: () => teacherCommunicationApi.conversations({ search, pageSize: 100 }),
  });
  const detail = useQuery({
    queryKey: ['communication', 'teacher', 'conversation', selectedId],
    queryFn: () => teacherCommunicationApi.conversation(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const assignments = useMemo(() => overview.data?.assignments ?? [], [overview.data?.assignments]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['communication', 'teacher'] });
  };

  const markRead = useMutation({
    mutationFn: (id: string) => teacherCommunicationApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['communication', 'teacher', 'conversations'],
      });
      void queryClient.invalidateQueries({ queryKey: ['communication', 'teacher', 'overview'] });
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

  const sendMessage = useMutation({
    mutationFn: (payload: Parameters<typeof teacherCommunicationApi.sendMessage>[1]) =>
      teacherCommunicationApi.sendMessage(selectedId as string, payload),
    onSuccess: () => {
      void invalidateAll();
      void queryClient.invalidateQueries({
        queryKey: ['communication', 'teacher', 'conversation', selectedId],
      });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to send message'),
  });

  const pinMessage = useMutation({
    mutationFn: (input: { messageId: string; pinned: boolean }) =>
      input.pinned
        ? teacherCommunicationApi.pinMessage(selectedId as string, input.messageId)
        : teacherCommunicationApi.unpinMessage(selectedId as string, input.messageId),
    onSuccess: () => {
      toast.success('Pinned messages updated');
      void queryClient.invalidateQueries({
        queryKey: ['communication', 'teacher', 'conversation', selectedId],
      });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to update pinned message'),
  });

  const selectedGroupAssignment = useMemo(
    () => assignments[Number(groupAssignment)],
    [assignments, groupAssignment],
  );
  const selectedSessionAssignment = useMemo(
    () => assignments[Number(sessionAssignment)],
    [assignments, sessionAssignment],
  );

  const createGroup = useMutation({
    mutationFn: () => {
      if (!selectedGroupAssignment) throw new Error('Select a class and subject');
      return teacherCommunicationApi.createGroup({
        subjectId: selectedGroupAssignment.subject.id,
        classId: selectedGroupAssignment.class.id,
        sectionId: selectedGroupAssignment.section?.id,
        title: groupTitle.trim() || undefined,
      });
    },
    onSuccess: (conversation) => {
      toast.success('Subject group ready');
      setShowGroup(false);
      setGroupTitle('');
      setSelectedId(conversation.id);
      lastReadRef.current = conversation.id;
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to create subject group'),
  });

  const saveOfficeHour = useMutation({
    mutationFn: () => {
      const payload = {
        subjectId: officeHour.subjectId || undefined,
        dayOfWeek: officeHour.dayOfWeek,
        startTime: officeHour.startTime,
        endTime: officeHour.endTime,
        mode: officeHour.mode,
        location: officeHour.location || undefined,
        notes: officeHour.notes || undefined,
      };
      return editingOfficeHourId
        ? teacherCommunicationApi.updateOfficeHour(editingOfficeHourId, payload)
        : teacherCommunicationApi.createOfficeHour(payload);
    },
    onSuccess: () => {
      toast.success(editingOfficeHourId ? 'Office hour updated' : 'Office hour created');
      setOfficeHour(EMPTY_OFFICE_HOUR);
      setEditingOfficeHourId(null);
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to save office hour'),
  });

  const deleteOfficeHour = useMutation({
    mutationFn: (id: string) => teacherCommunicationApi.deleteOfficeHour(id),
    onSuccess: () => {
      toast.success('Office hour removed');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to remove office hour'),
  });

  const createSession = useMutation({
    mutationFn: () => {
      if (!selectedSessionAssignment) throw new Error('Select a class and subject');
      return teacherCommunicationApi.createSession({
        subjectId: selectedSessionAssignment.subject.id,
        classId: selectedSessionAssignment.class.id,
        sectionId: selectedSessionAssignment.section?.id,
        title: sessionTitle,
        description: sessionDescription || undefined,
        startsAt: new Date(sessionStartsAt).toISOString(),
        endsAt: new Date(sessionEndsAt).toISOString(),
      });
    },
    onSuccess: () => {
      toast.success('Discussion session scheduled');
      setSessionTitle('');
      setSessionDescription('');
      setSessionStartsAt('');
      setSessionEndsAt('');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to schedule session'),
  });

  const updateSession = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      teacherCommunicationApi.updateSessionStatus(input.id, input.status),
    onSuccess: () => {
      toast.success('Session updated');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to update session'),
  });

  const respondConsultation = useMutation({
    mutationFn: (input: { id: string; status: string }) =>
      teacherCommunicationApi.respondConsultation(input.id, { status: input.status }),
    onSuccess: () => {
      toast.success('Consultation updated');
      void invalidateAll();
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to update consultation'),
  });

  const currentConversation = detail.data;
  const list = conversations.data?.data ?? overview.data?.conversations ?? [];

  const loadOfficeHour = (item: CommunicationOfficeHour) => {
    setEditingOfficeHourId(item.id);
    setOfficeHour({
      subjectId: item.subject?.id ?? '',
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      mode: item.mode,
      location: item.location ?? '',
      notes: item.notes ?? '',
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Teacher communication</h1>
        <p className="text-sm text-muted-foreground">
          Reply to students, run subject groups and live sessions, publish office hours, and
          manage consultation requests.
        </p>
      </div>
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
              <Button size="sm" onClick={() => setShowGroup((value) => !value)}>
                <Plus className="mr-2 h-4 w-4" />
                Group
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
                          {conversation.title ?? conversation.type.replaceAll('_', ' ')}
                        </p>
                        {conversation.unreadCount > 0 && (
                          <Badge>{conversation.unreadCount}</Badge>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {conversation.lastMessage?.body || 'No messages yet'}
                      </p>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No conversations yet.</p>
                )}
              </div>
            </CardContent>
          </Card>

          {showGroup && (
            <Card>
              <CardHeader>
                <CardTitle>Subject group</CardTitle>
                <CardDescription>
                  Creates a class group and adds enrolled students.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label htmlFor="group-assignment">Class and subject</Label>
                  <select
                    id="group-assignment"
                    value={groupAssignment}
                    onChange={(event) => setGroupAssignment(event.target.value)}
                    className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                  >
                    <option value="">Select assignment</option>
                    {assignments.map((assignment, index) => (
                      <option key={`${assignment.class.id}-${assignment.subject.id}-${index}`} value={index}>
                        {assignment.class.name}
                        {assignment.section ? ` ${assignment.section.name}` : ''} ·{' '}
                        {assignment.subject.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Input
                  value={groupTitle}
                  onChange={(event) => setGroupTitle(event.target.value)}
                  placeholder="Optional group title"
                />
                <Button
                  className="w-full"
                  disabled={!groupAssignment || createGroup.isPending}
                  onClick={() => createGroup.mutate()}
                >
                  {createGroup.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Create group
                </Button>
              </CardContent>
            </Card>
          )}
        </div>

        <Card className="min-h-[520px]">
          <CardHeader>
            <CardTitle>
              {currentConversation?.title ?? currentConversation?.subject?.name ?? 'Select a conversation'}
            </CardTitle>
            <CardDescription>
              {currentConversation
                ? `${currentConversation.type.replaceAll('_', ' ').toLowerCase()} · ${
                    currentConversation.participants.length
                  } participants`
                : 'Choose a conversation to reply, pin messages, and review delivery state.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selectedId && (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                <MessageSquare className="h-8 w-8" />
                No conversation selected
              </div>
            )}
            {selectedId && detail.isError && <PortalError onRetry={() => detail.refetch()} />}
            {selectedId && detail.isLoading && (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            {currentConversation && (
              <>
                {currentConversation.isLocked && (
                  <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                    This conversation is locked by school safeguarding and cannot receive new
                    messages.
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
                      <MessageRow
                        key={message.id}
                        message={message}
                        onPin={() =>
                          pinMessage.mutate({
                            messageId: message.id,
                            pinned: !message.isPinned,
                          })
                        }
                      />
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">No messages yet.</p>
                  )}
                </div>
                {!currentConversation.isLocked && overview.data && (
                  <MessageComposer
                    policy={overview.data.policy}
                    allowAnnouncement
                    uploader={teacherCommunicationApi.uploadAttachment}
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

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Office hours
            </CardTitle>
            <CardDescription>Publish availability to assigned students.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2">
              <select
                value={officeHour.subjectId}
                onChange={(event) =>
                  setOfficeHour((current) => ({ ...current, subjectId: event.target.value }))
                }
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">All subjects</option>
                {assignments.map((assignment) => (
                  <option key={`${assignment.subject.id}-${assignment.class.id}`} value={assignment.subject.id}>
                    {assignment.subject.name}
                  </option>
                ))}
              </select>
              <select
                value={officeHour.dayOfWeek}
                onChange={(event) =>
                  setOfficeHour((current) => ({
                    ...current,
                    dayOfWeek: Number(event.target.value),
                  }))
                }
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                {DAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="time"
                  value={officeHour.startTime}
                  onChange={(event) =>
                    setOfficeHour((current) => ({ ...current, startTime: event.target.value }))
                  }
                />
                <Input
                  type="time"
                  value={officeHour.endTime}
                  onChange={(event) =>
                    setOfficeHour((current) => ({ ...current, endTime: event.target.value }))
                  }
                />
              </div>
              <select
                value={officeHour.mode}
                onChange={(event) =>
                  setOfficeHour((current) => ({ ...current, mode: event.target.value }))
                }
                className="rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="IN_PERSON">In person</option>
                <option value="ONLINE">Online</option>
                <option value="HYBRID">Hybrid</option>
              </select>
              <Input
                value={officeHour.location}
                onChange={(event) =>
                  setOfficeHour((current) => ({ ...current, location: event.target.value }))
                }
                placeholder="Room or meeting link"
              />
              <Input
                value={officeHour.notes}
                onChange={(event) =>
                  setOfficeHour((current) => ({ ...current, notes: event.target.value }))
                }
                placeholder="Notes"
              />
              <div className="flex gap-2">
                <Button
                  disabled={saveOfficeHour.isPending}
                  onClick={() => saveOfficeHour.mutate()}
                >
                  {saveOfficeHour.isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {editingOfficeHourId ? 'Update' : 'Add'}
                </Button>
                {editingOfficeHourId && (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setEditingOfficeHourId(null);
                      setOfficeHour(EMPTY_OFFICE_HOUR);
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </div>
            <div className="space-y-2">
              {overview.data?.officeHours.length ? (
                overview.data.officeHours.map((item) => (
                  <div key={item.id} className="rounded-md border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {item.dayLabel} · {item.startTime}-{item.endTime}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.subject?.name ?? 'All subjects'} · {item.mode}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => loadOfficeHour(item)}>
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => deleteOfficeHour.mutate(item.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No office hours set.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              Discussion sessions
            </CardTitle>
            <CardDescription>Schedule live subject discussions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <select
              value={sessionAssignment}
              onChange={(event) => setSessionAssignment(event.target.value)}
              className="w-full rounded-md border border-input bg-background p-2 text-sm"
            >
              <option value="">Select assignment</option>
              {assignments.map((assignment, index) => (
                <option key={`${assignment.class.id}-${assignment.subject.id}-${index}`} value={index}>
                  {assignment.class.name}
                  {assignment.section ? ` ${assignment.section.name}` : ''} ·{' '}
                  {assignment.subject.name}
                </option>
              ))}
            </select>
            <Input
              value={sessionTitle}
              onChange={(event) => setSessionTitle(event.target.value)}
              placeholder="Session title"
            />
            <Input
              value={sessionDescription}
              onChange={(event) => setSessionDescription(event.target.value)}
              placeholder="Description"
            />
            <Input
              type="datetime-local"
              value={sessionStartsAt}
              onChange={(event) => setSessionStartsAt(event.target.value)}
            />
            <Input
              type="datetime-local"
              value={sessionEndsAt}
              onChange={(event) => setSessionEndsAt(event.target.value)}
            />
            <Button
              disabled={
                !sessionAssignment ||
                sessionTitle.trim().length < 3 ||
                !sessionStartsAt ||
                !sessionEndsAt ||
                createSession.isPending
              }
              onClick={() => createSession.mutate()}
            >
              {createSession.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Schedule session
            </Button>
            <div className="space-y-2">
              {overview.data?.sessions.length ? (
                overview.data.sessions.map((session) => (
                  <div key={session.id} className="rounded-md border p-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{session.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(session.startsAt)} - {formatDateTime(session.endsAt)}
                        </p>
                      </div>
                      <span className={`rounded px-2 py-0.5 text-[11px] ${statusClass(session.status)}`}>
                        {session.status}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {session.conversation && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setSelectedId(session.conversation?.id ?? null)}
                        >
                          Open
                        </Button>
                      )}
                      {session.status === 'SCHEDULED' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              updateSession.mutate({ id: session.id, status: 'LIVE' })
                            }
                          >
                            Start
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              updateSession.mutate({ id: session.id, status: 'CANCELLED' })
                            }
                          >
                            Cancel
                          </Button>
                        </>
                      )}
                      {session.status === 'LIVE' && (
                        <Button
                          size="sm"
                          onClick={() =>
                            updateSession.mutate({ id: session.id, status: 'ENDED' })
                          }
                        >
                          End
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">No sessions scheduled.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4" />
              Consultations
            </CardTitle>
            <CardDescription>Approve, decline, or complete requests.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.data?.consultations.length ? (
              overview.data.consultations.map((consultation) => (
                <div key={consultation.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{consultation.topic}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(consultation.scheduledAt)} · {consultation.mode}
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
                  <div className="mt-2 flex flex-wrap gap-1">
                    {consultation.status === 'REQUESTED' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            respondConsultation.mutate({
                              id: consultation.id,
                              status: 'APPROVED',
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            respondConsultation.mutate({
                              id: consultation.id,
                              status: 'DECLINED',
                            })
                          }
                        >
                          Decline
                        </Button>
                      </>
                    )}
                    {consultation.status === 'APPROVED' && (
                      <>
                        <Button
                          size="sm"
                          onClick={() =>
                            respondConsultation.mutate({
                              id: consultation.id,
                              status: 'COMPLETED',
                            })
                          }
                        >
                          Complete
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            respondConsultation.mutate({
                              id: consultation.id,
                              status: 'CANCELLED',
                            })
                          }
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">No consultation requests.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
