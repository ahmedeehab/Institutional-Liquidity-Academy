import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';
import { QuizBuilder } from '@/features/practice/components/quiz-builder';
import { practicePageData } from '@/features/practice/server';

export const metadata = pageMetadata('quizzes');

export default function QuizzesPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quizzes"
        description="Questions from every concept, mixed across libraries with shuffled answers. Each answer is explained, and every attempt is saved for review and progress."
        icon="quiz"
      />
      <QuizBuilder data={practicePageData()} />
    </div>
  );
}
