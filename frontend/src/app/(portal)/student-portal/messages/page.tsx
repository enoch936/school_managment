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

export default function StudentMessagesPage() {
  const queryClient = useQueryClient();
  const [teacherId, setTeacherId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const messages = useQuery({
    queryKey: ['student-portal', 'messages'],
    queryFn: studentPortalApi.messages,
  });
  const teachers = useQuery({
    queryKey: ['student-portal', 'teachers'],
    queryFn: studentPortalApi.teachers,
  });

  const send = useMutation({
    mutationFn: () => studentPortalApi.sendMessage(teacherId, subject, body),
    onSuccess: () => {
      toast.success('Message sent to your teacher');
      setSubject('');
      setBody('');
      void queryClient.invalidateQueries({ queryKey: ['student-portal', 'messages'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to send message'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => studentPortalApi.markMessageRead(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['student-portal'] }),
    onError: (error: Error) => toast.error(error.message || 'Unable to mark message read'),
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="Teacher messages"
        description="Contact only teachers assigned to your class and read messages sent to you."
      />
      {messages.isError && <PortalError onRetry={() => messages.refetch()} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Inbox</CardTitle>
            <CardDescription>{messages.data?.unreadCount ?? 0} unread messages.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {messages.data?.items.length ? (
              messages.data.items.map((message) => (
                <div key={message.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{message.subject ?? '(no subject)'}</p>
                      <p className="text-xs text-muted-foreground">
                        {message.teacher} · {new Date(message.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {message.readAt ? (
                      <Badge variant="outline">Read</Badge>
                    ) : (
                      <Button variant="ghost" size="sm" onClick={() => markRead.mutate(message.id)}>
                        Mark read
                      </Button>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap">{message.body}</p>
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No teacher messages yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact teacher</CardTitle>
            <CardDescription>Recipients are derived from your class assignments.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="teacher">Teacher</Label>
              <select
                id="teacher"
                value={teacherId}
                onChange={(event) => setTeacherId(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="">Select a teacher</option>
                {teachers.data?.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.name} - {teacher.subjects.join(', ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="subject">Subject</Label>
              <Input
                id="subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="Question about today's lesson"
              />
            </div>
            <div>
              <Label htmlFor="body">Message</Label>
              <textarea
                id="body"
                rows={5}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              />
            </div>
            <Button
              className="w-full"
              disabled={!teacherId || !subject.trim() || !body.trim() || send.isPending}
              onClick={() => send.mutate()}
            >
              {send.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send message
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
