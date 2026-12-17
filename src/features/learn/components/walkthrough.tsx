/** The orientation walkthrough: how the academy is organized, how its examples are made and how progress works. */

import type { Route } from 'next';
import Link from 'next/link';
import { href } from '@/config/route-utils';

const SECTIONS: { title: string; body: string; links: { label: string; href: Route }[] }[] = [
  {
    title: 'Six libraries, one method',
    body: 'Every concept lives in one of six libraries: liquidity; price action; inducement; sessions, SMT and timeframes; entry models; and A+ trade models. Each concept page has the same parts: the definition and the institutional objective, the smart money narrative, how it forms, how it is confirmed and invalidated, the entry, stop, targets and management, and how it behaves in fourteen market conditions.',
    links: [
      { label: 'Liquidity library', href: href('concepts') },
      { label: 'Sessions, SMT and timeframes', href: href('sessions') },
    ],
  },
  {
    title: 'Generated examples, never a fake history',
    body: 'Every chart is generated from the concept’s recipe: fourteen market conditions times nine archetypes (clean, complex, messy, failed, trap, advanced, multi-timeframe, multi-liquidity and multi-inducement). Each generated market passes an automatic check that the concept really happened on it. To meet a concept in real prices, import your own price history into Replay.',
    links: [{ label: 'Replay', href: href('replay') }],
  },
  {
    title: 'Learn in order',
    body: 'Ten tracks take you from market mechanics to the capstone A+ models. Each module is a short list of lessons, one concept each, with a checkpoint at the end of every lesson and an assessment at the end of the module.',
    links: [{ label: 'All tracks', href: href('learn') }],
  },
  {
    title: 'Practise what you know and what you see',
    body: 'Quizzes and flashcards test recall; the Learning Lab and the drills test recognition on fresh charts; the simulator tests execution bar by bar; the journal and playbooks turn practice into a process.',
    links: [
      { label: 'Practice', href: href('practice') },
      { label: 'Learning lab', href: href('lab') },
      { label: 'Simulator', href: href('simulator') },
    ],
  },
  {
    title: 'Progress you can trust',
    body: 'Every answer, review, lab round and trade is recorded on this device and adds evidence to each concept’s mastery. Nothing leaves your device unless you export it, and the academy works offline once installed.',
    links: [
      { label: 'Progress', href: href('progress') },
      { label: 'Settings and data', href: href('settings') },
    ],
  },
];

export function AcademyWalkthrough() {
  return (
    <div className="flex flex-col gap-5">
      {SECTIONS.map((section, index) => (
        <section key={section.title} className="flex flex-col gap-2">
          <h3 className="font-semibold">
            <span className="numeric mr-2 text-muted-foreground">{index + 1}.</span>
            {section.title}
          </h3>
          <p className="text-sm leading-relaxed">{section.body}</p>
          <p className="flex flex-wrap gap-3 text-sm">
            {section.links.map((link) => (
              <Link key={link.label} href={link.href} className="font-medium text-primary hover:underline">
                {link.label}
              </Link>
            ))}
          </p>
        </section>
      ))}
    </div>
  );
}
