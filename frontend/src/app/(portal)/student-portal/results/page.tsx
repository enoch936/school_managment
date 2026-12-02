'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  BookOpen,
  CalendarRange,
  Download,
  FileText,
  GraduationCap,
  LockKeyhole,
  ScrollText,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import type { AssessmentCategory, StudentSubjectResult } from '@/lib/api/domain';

const CATEGORY_LABELS: Record<AssessmentCategory, string> = {
  ASSIGNMENT: 'Assignments',
  QUIZ: 'Quizzes',
  MIDTERM: 'Midterm',
  FINAL: 'Final',
  PRACTICAL: 'Practical',
};

function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function gradeTone(grade: string): string {
  if (['A', 'A+', 'A-'].includes(grade)) return 'bg-emerald-100 text-emerald-800';
  if (['B', 'B+', 'B-'].includes(grade)) return 'bg-sky-100 text-sky-800';
  if (['C', 'C+', 'C-'].includes(grade)) return 'bg-amber-100 text-amber-800';
  if (['D', 'D+', 'D-'].includes(grade)) return 'bg-orange-100 text-orange-800';
  return 'bg-rose-100 text-rose-800';
}

function SubjectCard({ subject }: { subject: StudentSubjectResult }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">
              {subject.subject}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                {subject.subjectCode}
              </span>
            </CardTitle>
            <CardDescription>
              {subject.creditHours} credit{subject.creditHours === 1 ? '' : 's'} ·{' '}
              {subject.gradedCount} graded assessment{subject.gradedCount === 1 ? '' : 's'}
            </CardDescription>
          </div>
          <Badge className={gradeTone(subject.letterGrade)}>{subject.letterGrade}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Subject total</p>
            <p className="text-lg font-semibold">{subject.percentage}%</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">GPA</p>
            <p className="text-lg font-semibold">{subject.gpa.toFixed(2)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Weight covered</p>
            <p className="text-lg font-semibold">{subject.totalWeight}%</p>
          </div>
        </div>

        {subject.categories.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Weighted breakdown
            </p>
            {subject.categories.map((category) => (
              <div
                key={category.category}
                className="flex items-center justify-between gap-3 text-sm"
              >
                <span>
                  {CATEGORY_LABELS[category.category] ?? category.category}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {category.percentage}% × {category.weight}
                  </span>
                </span>
                <span className="font-medium">{category.contribution}%</span>
              </div>
            ))}
          </div>
        )}

        {subject.assessments.length > 0 && (
          <div className="overflow-hidden rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-8">Assessment</TableHead>
                  <TableHead className="h-8">Mark</TableHead>
                  <TableHead className="h-8">Weight</TableHead>
                  <TableHead className="h-8">Counts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {subject.assessments.map((assessment) => (
                  <TableRow key={`${assessment.resultType}-${assessment.id}`}>
                    <TableCell className="py-2">
                      <p className="font-medium">{assessment.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {CATEGORY_LABELS[assessment.category] ?? assessment.category}
                        {assessment.termName ? ` · ${assessment.termName}` : ''}
                      </p>
                    </TableCell>
                    <TableCell className="py-2">
                      {assessment.score}/{assessment.maxScore} ({assessment.percentage}%)
                    </TableCell>
                    <TableCell className="py-2">{assessment.weight}</TableCell>
                    <TableCell className="py-2">{assessment.weightedContribution}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function StudentResultsPage() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const results = useQuery({
    queryKey: ['student-portal', 'results'],
    queryFn: studentPortalApi.results,
  });
  const data = results.data;

  const runDownload = async (key: string, label: string, action: () => Promise<unknown>) => {
    setDownloading(key);
    try {
      await action();
      toast.success(`${label} downloaded`);
    } catch {
      toast.error(`Unable to download ${label.toLowerCase()}`);
    } finally {
      setDownloading(null);
    }
  };

  const progress = data?.progress;
  const ProgressIcon =
    progress?.direction === 'up'
      ? TrendingUp
      : progress?.direction === 'down'
        ? TrendingDown
        : TrendingUp;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <PortalHeader
          title="My results"
          description="Authorized results, transparent weighted marks, semester and annual records, GPA, report cards, and released marked papers."
        />
        {data && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!data.subjects.length || downloading === 'report'}
              onClick={() =>
                runDownload('report', 'Report card', () =>
                  studentPortalApi.exportReportCard(data.academicYearId ?? undefined),
                )
              }
            >
              <FileText className="mr-2 h-4 w-4" />
              Report card
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!data.transcriptAuthorization.authorized || downloading === 'transcript'}
              onClick={() =>
                runDownload('transcript', 'Transcript', () =>
                  studentPortalApi.exportTranscript(data.academicYearId ?? undefined),
                )
              }
            >
              <ScrollText className="mr-2 h-4 w-4" />
              Transcript
            </Button>
          </div>
        )}
      </div>

      {results.isError && <PortalError onRetry={() => results.refetch()} />}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">
                  {data.termName ?? 'Current term'}
                </CardTitle>
                <BookOpen className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{data.percentage}%</div>
                <p className="text-xs text-muted-foreground">
                  {data.letterGrade} · {data.gradeDescription}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Term GPA</CardTitle>
                <Award className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{data.gpa.toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">on a {data.gpaScale}.0 scale</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Cumulative GPA</CardTitle>
                <GraduationCap className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{data.cgpa.toFixed(2)}</div>
                <p className="text-xs text-muted-foreground">{data.credits} credits this year</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">Progress</CardTitle>
                <ProgressIcon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">
                  {progress?.delta === null || progress?.delta === undefined
                    ? '-'
                    : `${progress.delta > 0 ? '+' : ''}${progress.delta}%`}
                </div>
                <p className="text-xs text-muted-foreground">
                  {progress?.previousTerm ? `vs ${progress.previousTerm}` : 'No previous term data'}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Academic record</CardTitle>
                <CardDescription>Authoritative enrollment and grading context.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Student</p>
                  <p className="font-medium">
                    {data.profile.name} · {data.profile.studentNumber}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">School</p>
                  <p className="font-medium">{data.profile.school}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Academic year</p>
                  <p className="font-medium">{data.academicYearName ?? '-'}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Class</p>
                  <p className="font-medium">
                    {[data.profile.gradeLevel, data.profile.className, data.profile.section]
                      .filter(Boolean)
                      .join(' · ') || '-'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Annual average</p>
                  <p className="font-medium">{data.yearPercentage}%</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Grading scale</p>
                  <p className="font-medium">{data.gradingScale.name}</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Transcript access</CardTitle>
                <CardDescription>
                  Official transcripts require examination-office authorization.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {data.transcriptAuthorization.authorized ? (
                  <div className="rounded-md bg-emerald-50 p-3 text-emerald-900">
                    <p className="font-medium">Authorized</p>
                    <p className="text-xs">
                      Reference {data.transcriptAuthorization.referenceNumber}
                    </p>
                    {data.transcriptAuthorization.expiresAt && (
                      <p className="text-xs">
                        Expires {formatDate(data.transcriptAuthorization.expiresAt)}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="flex gap-3 rounded-md bg-muted p-3 text-muted-foreground">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
                    <p className="text-xs">
                      Transcript download is locked. Request an official transcript through Student
                      Requests.
                    </p>
                  </div>
                )}
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/student-portal/requests">Request a document</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link href="/student-portal/appeals">Appeal a result</Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Grading scale</CardTitle>
              <CardDescription>
                {data.gradingScale.name}
                {data.gradingScale.isDefault ? ' (school default)' : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {data.gradingScale.bands.map((band) => (
                <Badge key={band.grade} variant="outline" className="px-3 py-1">
                  {band.grade}: {band.minPercentage}-{band.maxPercentage}%
                  {band.gpaValue !== undefined ? ` · ${band.gpaValue} GPA` : ''}
                </Badge>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Subject results</CardTitle>
              <CardDescription>
                Every subject shows exactly how its final mark was calculated.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {data.subjects.length ? (
                <div className="grid gap-4 xl:grid-cols-2">
                  {data.subjects.map((subject) => (
                    <SubjectCard key={subject.subjectId} subject={subject} />
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No released subject results for this term yet.
                </p>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Term history</CardTitle>
                <CardDescription>Multi-semester published averages.</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Term</TableHead>
                      <TableHead>Average</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>GPA</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.terms.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                          No term results yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {data.terms.map((term) => (
                      <TableRow key={term.termId}>
                        <TableCell className="font-medium">
                          {term.termName}
                          {term.isCurrent && (
                            <Badge variant="outline" className="ml-2">
                              Current
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{term.percentage}%</TableCell>
                        <TableCell>{term.letterGrade}</TableCell>
                        <TableCell>{term.gpa.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Annual results</CardTitle>
                <CardDescription>Published results across academic years.</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Year</TableHead>
                      <TableHead>Average</TableHead>
                      <TableHead>Grade</TableHead>
                      <TableHead>GPA</TableHead>
                      <TableHead>Credits</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.years.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No annual results yet.
                        </TableCell>
                      </TableRow>
                    )}
                    {data.years.map((year) => (
                      <TableRow key={year.academicYearId}>
                        <TableCell className="font-medium">
                          {year.academicYearName}
                          {year.isCurrent && (
                            <Badge variant="outline" className="ml-2">
                              Current
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{year.percentage}%</TableCell>
                        <TableCell>{year.letterGrade}</TableCell>
                        <TableCell>{year.gpa.toFixed(2)}</TableCell>
                        <TableCell>{year.credits}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Marked examination papers</CardTitle>
              <CardDescription>
                Only papers explicitly released by a teacher or examination officer appear here.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Paper</TableHead>
                    <TableHead>Score</TableHead>
                    <TableHead>Released</TableHead>
                    <TableHead>Review</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.papers.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                        No marked papers have been released.
                      </TableCell>
                    </TableRow>
                  )}
                  {data.papers.map((paper) => (
                    <TableRow key={paper.attemptId}>
                      <TableCell>
                        <p className="font-medium">{paper.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {paper.subject}
                          {paper.termName ? ` · ${paper.termName}` : ''}
                        </p>
                      </TableCell>
                      <TableCell>
                        {paper.score}/{paper.totalMarks} ({paper.percentage}%)
                      </TableCell>
                      <TableCell>{formatDate(paper.releasedAt)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {paper.showCorrectAnswers && <Badge variant="outline">Answers</Badge>}
                          {paper.showExplanations && <Badge variant="outline">Explanations</Badge>}
                          <Badge variant="outline">
                            {paper.downloadAvailable ? 'PDF enabled' : 'View only'}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link href={`/student-portal/results/papers/${paper.attemptId}`}>
                              Open
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            disabled={!paper.downloadAvailable || downloading === paper.attemptId}
                            onClick={() =>
                              runDownload(paper.attemptId, 'Marked paper', () =>
                                studentPortalApi.exportMarkedPaper(paper.attemptId),
                              )
                            }
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <CalendarRange className="h-4 w-4" />
              <span>
                {data.termName ?? 'Current term'} · {data.academicYearName ?? 'Current year'}
              </span>
            </div>
            <span>Only published and authorized academic records are shown.</span>
          </div>
        </>
      )}
    </div>
  );
}
