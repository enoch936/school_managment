'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileQuestion,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { studentPortalApi } from '@/features/student-portal/api';
import { PortalError, PortalHeader } from '@/features/student-portal/components';
import type { MarkedPaperQuestion } from '@/lib/api/domain';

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

function displayValue(value: unknown): string {
  if (value === null || value === undefined) return 'No response recorded';
  if (typeof value === 'string') return value || 'No response recorded';
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(displayValue).join(', ');
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return 'Unable to display value';
  }
}

function resultTone(question: MarkedPaperQuestion): string {
  const awarded = question.awardedPoints ?? 0;
  if (awarded >= question.points) return 'bg-emerald-100 text-emerald-800';
  if (awarded > 0) return 'bg-amber-100 text-amber-800';
  return 'bg-rose-100 text-rose-800';
}

function QuestionCard({ question }: { question: MarkedPaperQuestion }) {
  const awarded = question.awardedPoints ?? 0;
  const evaluation =
    awarded >= question.points
      ? { label: 'Correct', icon: CheckCircle2 }
      : awarded > 0
        ? { label: 'Partially correct', icon: FileQuestion }
        : { label: 'Incorrect', icon: XCircle };
  const EvaluationIcon = evaluation.icon;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Question {question.sequence}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{question.type}</Badge>
            <Badge className={resultTone(question)}>
              {awarded}/{question.points} marks
            </Badge>
            <Badge variant="outline" className="gap-1">
              <EvaluationIcon className="h-3 w-3" />
              {evaluation.label}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="whitespace-pre-wrap text-sm">{question.prompt}</p>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Your response
            </p>
            <p className="whitespace-pre-wrap text-sm">{displayValue(question.response)}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Teacher evaluation
            </p>
            <p className="text-sm font-medium">
              {awarded} of {question.points} marks
            </p>
            {question.feedback && (
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {question.feedback}
              </p>
            )}
          </div>
        </div>

        {question.teacherAnnotation && (
          <div className="flex gap-3 rounded-md border border-primary/30 bg-primary/5 p-3">
            <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-primary">
                Teacher annotation
              </p>
              <p className="whitespace-pre-wrap text-sm">{question.teacherAnnotation}</p>
            </div>
          </div>
        )}

        {question.correctAnswer !== undefined && question.correctAnswer !== null && (
          <div className="rounded-md border bg-emerald-50/60 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">
              Released correct answer
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm">
              {displayValue(question.correctAnswer)}
            </p>
          </div>
        )}

        {question.explanation && (
          <div className="rounded-md border bg-sky-50/60 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-sky-800">Explanation</p>
            <p className="mt-1 whitespace-pre-wrap text-sm">{question.explanation}</p>
          </div>
        )}

        {question.rubric !== null && question.rubric !== undefined && (
          <div className="rounded-md border p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Marking rubric
            </p>
            <pre className="mt-1 whitespace-pre-wrap break-words font-sans text-sm">
              {displayValue(question.rubric)}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function MarkedPaperPage() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params.attemptId;
  const [downloading, setDownloading] = useState(false);
  const paper = useQuery({
    queryKey: ['student-portal', 'results', 'paper', attemptId],
    queryFn: () => studentPortalApi.resultPaper(attemptId),
    enabled: Boolean(attemptId),
  });
  const data = paper.data;
  const questionCount = data?.pages.reduce((sum, page) => sum + page.questions.length, 0) ?? 0;

  const download = async () => {
    if (!data) return;
    setDownloading(true);
    try {
      await studentPortalApi.exportMarkedPaper(data.attemptId);
      toast.success('Marked paper downloaded');
    } catch {
      toast.error('Unable to download the marked paper');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="space-y-3">
          <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
            <Link href="/student-portal/results">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to results
            </Link>
          </Button>
          <PortalHeader
            title={data?.title ?? 'Marked paper'}
            description="Page-by-page released script with your responses, marks, teacher feedback, annotations, permitted answers, and rubric."
          />
        </div>
        {data && (
          <Button
            variant="outline"
            size="sm"
            disabled={!data.downloadAvailable || downloading}
            onClick={download}
          >
            <Download className="mr-2 h-4 w-4" />
            {data.downloadAvailable ? 'Download PDF' : 'PDF not enabled'}
          </Button>
        )}
      </div>

      {paper.isError && <PortalError onRetry={() => paper.refetch()} />}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Score</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {data.score}/{data.totalMarks}
                </div>
                <p className="text-xs text-muted-foreground">{data.percentage}%</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Subject</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-lg font-semibold">{data.subject}</div>
                <p className="text-xs text-muted-foreground">{data.className}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Released</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-lg font-semibold">{formatDate(data.releasedAt)}</div>
                <p className="text-xs text-muted-foreground">
                  {data.showCorrectAnswers ? 'Answers permitted' : 'Answers not permitted'}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Questions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{questionCount}</div>
                <p className="text-xs text-muted-foreground">across {data.pages.length} page(s)</p>
              </CardContent>
            </Card>
          </div>

          {(data.feedback || data.markingRubric !== null) && (
            <Card>
              <CardHeader>
                <CardTitle>Overall review</CardTitle>
                <CardDescription>Teacher feedback and examination marking rubric.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {data.feedback && <p className="whitespace-pre-wrap">{data.feedback}</p>}
                {data.markingRubric !== null && data.markingRubric !== undefined && (
                  <pre className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 font-sans">
                    {displayValue(data.markingRubric)}
                  </pre>
                )}
              </CardContent>
            </Card>
          )}

          {data.pages.length === 0 && (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No marked questions are available for this paper.
              </CardContent>
            </Card>
          )}

          {data.pages.map((page) => (
            <section key={page.pageNumber} className="space-y-3">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold">Page {page.pageNumber}</h2>
                <Badge variant="outline">
                  {page.questions.length} question{page.questions.length === 1 ? '' : 's'}
                </Badge>
              </div>
              <div className="space-y-4">
                {page.questions.map((question) => (
                  <QuestionCard key={question.id} question={question} />
                ))}
              </div>
            </section>
          ))}

          <p className="rounded-md border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            Unreleased examinations, hidden answer keys, and other students&apos; records are never
            exposed. If you believe a mark is wrong, use the formal grade appeal workflow.
          </p>
        </>
      )}
    </div>
  );
}
