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

const CATEGORIES = [
  'ACADEMIC',
  'ATTENDANCE',
  'DOCUMENT',
  'TRANSPORT',
  'LIBRARY',
  'TECHNOLOGY',
  'SAFETY',
  'COUNSELING',
  'FINANCIAL',
  'OTHER',
];

export default function StudentRequestsPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState('ACADEMIC');
  const [priority, setPriority] = useState('NORMAL');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const requests = useQuery({
    queryKey: ['student-portal', 'requests'],
    queryFn: studentPortalApi.requests,
  });

  const create = useMutation({
    mutationFn: () => studentPortalApi.createRequest({ category, priority, subject, description }),
    onSuccess: () => {
      toast.success('Request submitted');
      setSubject('');
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['student-portal'] });
    },
    onError: (error: Error) => toast.error(error.message || 'Unable to submit request'),
  });

  return (
    <div className="space-y-6">
      <PortalHeader
        title="My requests"
        description="Submit academic, attendance, technology, safety, and other service requests."
      />
      {requests.isError && <PortalError onRetry={() => requests.refetch()} />}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Request history</CardTitle>
            <CardDescription>{requests.data?.pending ?? 0} pending request(s).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {requests.data?.items.length ? (
              requests.data.items.map((request) => (
                <div key={request.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{request.subject}</p>
                      <p className="text-xs text-muted-foreground">
                        {request.referenceNumber} · {request.category} ·{' '}
                        {new Date(request.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <Badge variant="outline">{request.status}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap">{request.description}</p>
                  {request.reviewNote && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Review: {request.reviewNote}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No requests submitted yet.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>New request</CardTitle>
            <CardDescription>Use this form to report a problem or request support.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label htmlFor="category">Category</Label>
              <select
                id="category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="priority">Priority</Label>
              <select
                id="priority"
                value={priority}
                onChange={(event) => setPriority(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                {['LOW', 'NORMAL', 'HIGH', 'URGENT'].map((item) => (
                  <option key={item} value={item}>
                    {item}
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
              />
            </div>
            <div>
              <Label htmlFor="description">Description</Label>
              <textarea
                id="description"
                rows={5}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              />
            </div>
            <Button
              className="w-full"
              disabled={
                subject.trim().length < 3 || description.trim().length < 10 || create.isPending
              }
              onClick={() => create.mutate()}
            >
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit request
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
