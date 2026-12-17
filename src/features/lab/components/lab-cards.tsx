/** The five labs as cards (server-rendered), and the links from a concept page to practising it in the lab. */

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Icon } from '@/components/common/icon';
import { href } from '@/config/route-utils';
import type { ConceptId } from '@/engines/core';
import type { LabId } from '@/engines/lab/types';
import type { LabGuide } from '../types';
import { LabIcon } from './lab-icon';

/** Each lab's card opens its guide; the quick run starts five foundation rounds straight away. */
export function LabCards({ labs }: { labs: LabGuide[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {labs.map((lab, index) => (
        <li
          key={lab.id}
          className="relative flex h-full flex-col gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-primary/50"
        >
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <LabIcon lab={lab.id} className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">Lab {index + 1}</p>
              <h3 className="font-semibold">
                <Link
                  href={href('labGuide', { lab: lab.id })}
                  className="after:absolute after:inset-0 focus-visible:outline-none"
                >
                  {lab.title}
                </Link>
              </h3>
            </div>
          </div>
          <p className="flex-1 text-sm text-pretty text-muted-foreground">{lab.summary}</p>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{lab.conceptCount} concepts</span>
            <Link
              href={href('labPlay', undefined, { lab: lab.id, level: 'foundation', rounds: '5' })}
              className="relative z-10 inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 font-medium hover:border-primary/50"
              aria-label={`Quick run: ${lab.title}, five foundation rounds`}
            >
              Quick run <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** On a concept's practice tab: the labs that can be played on this concept's markets. */
export function ConceptLabLinks({
  concept,
  labs,
  supported,
}: {
  concept: ConceptId;
  labs: Pick<LabGuide, 'id' | 'title' | 'summary'>[];
  supported: LabId[];
}) {
  const available = labs.filter((lab) => supported.includes(lab.id));
  if (available.length === 0) return null;
  return (
    <section aria-labelledby="concept-lab" className="flex flex-col gap-3 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-2">
        <Icon name="lab" className="size-5 text-primary" />
        <h2 id="concept-lab" className="text-base font-semibold">
          Practise it in the Learning lab
        </h2>
      </div>
      <p className="text-sm text-muted-foreground">
        Fresh markets of this concept, scored against what the market really did.
      </p>
      <ul className="flex flex-wrap gap-2">
        {available.map((lab) => (
          <li key={lab.id}>
            <Link
              href={href('labGuide', { lab: lab.id }, { concept })}
              className="inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm hover:border-primary/50"
              title={lab.summary}
            >
              <LabIcon lab={lab.id} className="size-4 text-muted-foreground" />
              {lab.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
