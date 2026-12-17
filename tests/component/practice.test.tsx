/**
 * v1.0 practice components: a question is answered, checked and explained; a quiz runs to its end and saves every
 * answer through the progress writer; the study guide lists its ten examples with their cells.
 */

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuestionCard } from '@/components/practice/question-card';
import { QuizRunner } from '@/components/practice/quiz-runner';
import { assembleQuiz, toInstance } from '@/engines/quiz/assemble';
import type { QuestionResponse } from '@/engines/quiz';
import { StudyExamples } from '@/features/concepts/components/study-guide';
import { studyGuide } from '@/features/concepts/study.server';
import { conceptBundle } from '../helpers/library';

const recordPracticeAnswer = vi.fn(() => Promise.resolve());
const recordQuizFinish = vi.fn(() => Promise.resolve());
vi.mock('@/lib/progress-record', () => ({
  recordPracticeAnswer: (...args: unknown[]) => recordPracticeAnswer(...(args as [])),
  recordQuizFinish: (...args: unknown[]) => recordQuizFinish(...(args as [])),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe('a question card', () => {
  it('checks the chosen answer and explains it', () => {
    const question = conceptBundle('cisd').questions.find((item) => item.type === 'single-choice')!;
    const item = toInstance(question, 1, question.explanation)!;
    let response: QuestionResponse | null = null;
    const onCheck = vi.fn();
    const { rerender } = render(
      <QuestionCard
        item={item}
        response={response}
        onRespond={(next) => (response = next)}
        outcome={null}
        onCheck={onCheck}
      />,
    );
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Check answer' }).disabled).toBe(true);
    const wrong = item.options.find((option) => option.id !== question.options[0]!.id)!;
    fireEvent.click(screen.getByRole('radio', { name: new RegExp(wrong.text.slice(0, 20)) }));
    rerender(
      <QuestionCard item={item} response={response} onRespond={() => undefined} outcome={null} onCheck={onCheck} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
    expect(onCheck).toHaveBeenCalled();
    rerender(
      <QuestionCard
        item={item}
        response={response}
        onRespond={() => undefined}
        outcome={{ correct: false, feedback: wrong.feedback ?? '' }}
        onCheck={onCheck}
      />,
    );
    expect(screen.getByText('Not quite')).toBeTruthy();
    expect(screen.getByText(question.explanation)).toBeTruthy();
    expect(screen.getByLabelText('Correct answer')).toBeTruthy();
  });
});

describe('the quiz runner', () => {
  it('records each checked answer in one attempt and finishes', async () => {
    const quiz = assembleQuiz(
      conceptBundle('judas-swing').questions.filter((item) => item.type === 'true-false'),
      { quizId: 'daily:test', title: 'Daily', mode: 'daily', count: 1, seed: 1, now: 0 },
    );
    const onFinish = vi.fn();
    render(<QuizRunner quiz={quiz} md={{}} conceptTitles={{ 'judas-swing': 'Judas Swing' }} onFinish={onFinish} />);
    fireEvent.click(screen.getByRole('button', { name: 'True' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
    expect(await screen.findByText(/^(Correct|Not quite)$/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See results' }));
    await waitFor(() => expect(onFinish).toHaveBeenCalled());
    expect(recordPracticeAnswer).toHaveBeenCalledTimes(1);
    expect(recordQuizFinish).not.toHaveBeenCalled();
    const [input] = recordPracticeAnswer.mock.calls[0] as unknown as [{ quiz: { quizId: string; items: unknown[] } }];
    expect(input.quiz.quizId).toBe('daily:test');
    expect(input.quiz.items).toHaveLength(1);
  });
});

describe('the study guide', () => {
  it('lists the ten study examples, each linked to its example cell or section', () => {
    const bundle = conceptBundle('liquidity-nesting');
    render(<StudyExamples bundle={bundle} guide={studyGuide(bundle)} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(10);
    expect(links[0]?.getAttribute('href')).toBe('/concepts/liquidity-nesting/examples/?archetype=clean&condition=bull');
    expect(links[8]?.getAttribute('href')).toBe('#real-market');
    expect(links[9]?.getAttribute('href')).toBe('#risk-management');
  });
});
