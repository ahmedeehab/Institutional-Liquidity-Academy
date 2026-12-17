'use client';

/**
 * The quizzes page: today's daily quiz, a quiz built from a library (or all of them), timed or untimed, and the
 * attempts taken so far with their scores.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarCheck, ListChecks, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { href } from '@/config/route-utils';
import { getRepositories } from '@/db/client';
import type { QuizAttemptRecord } from '@/db/records';
import { useProfileStore } from '@/stores/profile-store';
import type { PracticePageData } from '../types';

const COUNTS = ['10', '20', '30'] as const;

export function QuizBuilder({ data }: { data: PracticePageData }) {
  const [scope, setScope] = useState('all');
  const [count, setCount] = useState<string>('10');
  const [timed, setTimed] = useState(false);
  const router = useRouter();
  const profileId = useProfileStore((state) => (state.status === 'ready' ? state.activeProfileId : null));
  const [attempts, setAttempts] = useState<QuizAttemptRecord[] | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let alive = true;
    void getRepositories()
      .quizzes.all(profileId)
      .then((all) => {
        if (alive)
          setAttempts(
            all
              .filter((attempt) => attempt.status === 'finished' && attempt.result)
              .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
              .slice(0, 12),
          );
      })
      .catch(() => alive && setAttempts([]));
    return () => {
      alive = false;
    };
  }, [profileId]);

  const total = data.libraries.reduce((sum, library) => sum + library.questions, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarCheck className="size-4" aria-hidden /> Daily quiz
            </CardTitle>
            <CardDescription>
              Ten questions drawn from every library, the same set all day. A quick way to keep everything fresh.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link href={href('quizPlay', undefined, { id: 'daily' })}>Start today&apos;s quiz</Link>
            </Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ListChecks className="size-4" aria-hidden /> Build a quiz
            </CardTitle>
            <CardDescription>
              {total.toLocaleString('en-US')} questions across {data.libraries.length} libraries. Questions are mixed
              across concepts and their answers shuffled.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="quiz-scope">Questions from</Label>
                <Select value={scope} onValueChange={setScope}>
                  <SelectTrigger id="quiz-scope">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Every library</SelectItem>
                    {data.libraries.map((library) => (
                      <SelectItem key={library.id} value={`library:${library.id}`}>
                        {library.label} ({library.questions})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="quiz-count">Questions</Label>
                <Select value={count} onValueChange={setCount}>
                  <SelectTrigger id="quiz-count">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTS.map((value) => (
                      <SelectItem key={value} value={value}>
                        {value} questions
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="quiz-timed" checked={timed} onCheckedChange={setTimed} />
              <Label htmlFor="quiz-timed" className="flex items-center gap-1">
                <Timer className="size-3.5" aria-hidden /> Timed: 45 seconds a question
              </Label>
            </div>
            <div>
              <Button
                type="button"
                onClick={() =>
                  // A fresh seed for each quiz; the link it opens replays the same questions.
                  router.push(
                    href('quizPlay', undefined, {
                      id: 'custom',
                      scope,
                      count,
                      ...(timed ? { timed: '1' as const } : {}),
                      seed: String(1 + Math.floor(Math.random() * 2_000_000_000)),
                    }),
                  )
                }
              >
                Start quiz
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="quiz-history" className="flex flex-col gap-3">
        <h2 id="quiz-history" className="text-base font-semibold">
          Recent attempts
        </h2>
        {attempts === null ? (
          <p className="text-sm text-muted-foreground">{profileId ? 'Loading…' : 'Your attempts appear here.'}</p>
        ) : attempts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No attempts yet. Your first quiz will appear here.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {attempts.map((attempt) => (
              <li key={attempt.id}>
                <Link
                  href={href('quizResult', undefined, { attempt: attempt.id })}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-muted/50"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-medium">{attempt.assembled.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(attempt.finishedAt ?? attempt.startedAt).toLocaleString()}
                    </span>
                  </span>
                  <span className="flex items-center gap-2">
                    {attempt.result?.passed === true ? <Badge variant="secondary">Passed</Badge> : null}
                    {attempt.result?.passed === false ? <Badge variant="outline">Not passed</Badge> : null}
                    <span className="numeric font-medium">{attempt.result?.score ?? 0}%</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
