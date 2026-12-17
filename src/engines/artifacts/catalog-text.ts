/** What each template makes, and the title and subtitle its documents start with (the builder, the gallery, the documents). */

import type { ArtifactCategory, ArtifactTemplateId } from './catalog';

export interface TemplateText {
  description: string;
  title: string;
  subtitle: string;
}

export const CATEGORY_DESCRIPTIONS: Record<ArtifactCategory, string> = {
  guides: 'Printable guides to a family of concepts, with charts, narratives, conditions and examples.',
  models: 'Entry and delivery models: their windows, checklists, stops, targets and worked risk.',
  study: 'Notes and flashcards to revise from, on paper or in your own flashcard app.',
  reports: 'Your own quizzes, progress, simulator sessions and journal, summarized for a period.',
  playbooks: 'Your playbooks and the academy’s model playbook as print-ready checklists.',
  packages: 'A bundle of guides, notes, a quiz and cards for the concepts you choose.',
};

export const TEMPLATE_TEXT: Record<ArtifactTemplateId, TemplateText> = {
  'pdf-playbook': {
    description:
      'The academy’s model playbook: every chosen model with its window, timeframes, checklist, entry, stop, target, A+ gates, a worked trade and the risk on it.',
    title: 'The Model Playbook',
    subtitle: 'Entry and A+ models, ready to trade from paper',
  },
  'liquidity-guide': {
    description:
      'Buy-side and sell-side liquidity, internal and external range liquidity, the draw on liquidity, sweeps, grabs, raids and how liquidity is generated, transferred, delivered and harvested.',
    title: 'The Liquidity Guide',
    subtitle: 'Where the orders rest, why price goes to them and what happens when it arrives',
  },
  'engineered-liquidity-guide': {
    description:
      'How liquidity is built on purpose: engineered highs and lows, ranges, trendlines, sessions, premium and discount pools, and the engineered arrays and inducement around them.',
    title: 'The Engineered Liquidity Guide',
    subtitle: 'Pools built to be taken: how to see them form and trade their delivery',
  },
  'session-guide': {
    description:
      'The Asian, London and New York sessions, the killzones, the midnight open, the Judas swing and how sessions are manipulated.',
    title: 'The Session Guide',
    subtitle: 'Time as the filter: sessions, killzones and the opens',
  },
  'a-plus-setup-guide': {
    description:
      'The A+ trade models with the house rubric, each model’s own gates, its windows and how its curated examples grade.',
    title: 'The A+ Setup Guide',
    subtitle: 'Only the trades where every gate is in place',
  },
  'trading-checklist': {
    description:
      'Print-ready checklists: before the session, the A+ gates and grade bands, each chosen model’s steps, risk, and the review after the trade. Can add your own playbooks’ checklists.',
    title: 'Trading Checklists',
    subtitle: 'Tick every box before the order goes in',
  },
  'market-structure-guide': {
    description:
      'Swing points, trend structure, BOS, iBOS, eBOS, CHoCH, MSS, weak and strong highs and lows, dealing ranges, displacement, expansion, compression and repricing.',
    title: 'The Market Structure Guide',
    subtitle: 'Reading the swings the way the algorithm delivers them',
  },
  'mss-guide': {
    description:
      'The market structure shift: the displacement that confirms it, how it differs from a change of character, the CISD and the fake shift.',
    title: 'The Market Structure Shift Guide',
    subtitle: 'When the delivery turns and how to prove it did',
  },
  'choch-guide': {
    description:
      'The change of character with the swings it breaks, strong and weak highs and lows, the fake CHoCH and the shift that follows.',
    title: 'The Change of Character Guide',
    subtitle: 'The first break against the trend, and when to believe it',
  },
  'bos-guide': {
    description:
      'Breaks of structure: internal and external, the fake BOS, trend structure and the internal and external ranges they define.',
    title: 'The Break of Structure Guide',
    subtitle: 'Continuation, confirmed one swing at a time',
  },
  'ict-concept-guide': {
    description:
      'The ICT toolkit in one book: draw on liquidity, displacement, MSS, FVG, IFVG, CE, BPR, order blocks, breakers, OTE, killzones, the Judas swing, SMT, CISD and the ICT models.',
    title: 'ICT Concepts',
    subtitle: 'The inner circle trader’s toolkit, concept by concept',
  },
  'smc-concept-guide': {
    description:
      'Smart money concepts: structure, BOS, CHoCH, order blocks, breakers, mitigation, inducement, valid pullbacks, points of interest, premium and discount.',
    title: 'Smart Money Concepts',
    subtitle: 'Structure, inducement and points of interest',
  },
  'fvg-guide': {
    description:
      'Fair value gaps and their family: inversions, consequent encroachment, balanced price ranges, volume imbalances, liquidity voids, and the gap entries.',
    title: 'The Fair Value Gap Guide',
    subtitle: 'Imbalance, rebalance and the entries in between',
  },
  'order-block-guide': {
    description:
      'Order blocks with their inducement, the entry, propulsion and rejection blocks, the refined entry and the points of interest they form.',
    title: 'The Order Block Guide',
    subtitle: 'The last opposing candle and the orders behind it',
  },
  'breaker-guide': {
    description:
      'Breaker blocks: how a failed order block becomes a breaker after the sweep and the shift, and how the breaker entry is traded.',
    title: 'The Breaker Guide',
    subtitle: 'Failed blocks that flip and hold',
  },
  'mitigation-block-guide': {
    description:
      'Mitigation blocks beside breakers, rejection blocks and failure auctions: where trapped orders are mitigated and why price returns there.',
    title: 'The Mitigation Block Guide',
    subtitle: 'Where trapped orders are given their exit',
  },
  'smt-guide': {
    description:
      'SMT divergence and continuation, correlated pair analysis, SMT inducement and the SMT reversal models.',
    title: 'The SMT Guide',
    subtitle: 'When correlated markets disagree at the extremes',
  },
  'amd-guide': {
    description:
      'Accumulation, manipulation and distribution: the campaigns, liquidity accumulation and distribution, the Judas swing and session manipulation.',
    title: 'The AMD Guide',
    subtitle: 'Accumulate, manipulate, distribute',
  },
  'po3-guide': {
    description:
      'The Power of Three: the daily power of three model, the A+ version, the midnight open, the Asian range and the Judas swing that opens it.',
    title: 'The Power of Three Guide',
    subtitle: 'Open, manipulate, expand',
  },
  'silver-bullet-guide': {
    description:
      'The silver bullet and its A+ version, with the killzones, the New York session, displacement and the fair value gap it enters on.',
    title: 'The Silver Bullet Guide',
    subtitle: 'One hour, one gap, one target',
  },
  'venom-guide': {
    description: 'The Venom model with the CISD, the Asian and London sessions and the sweep it trades from.',
    title: 'The Venom Model Guide',
    subtitle: 'The Asian range, the sweep and the change in delivery',
  },
  'study-notes': {
    description:
      'Short notes per concept: the definition, the key points, how to spot it, the common mistakes, two questions to test yourself, your own notes and lines to write on.',
    title: 'Study Notes',
    subtitle: 'Revise one concept per page',
  },
  'flashcard-pack': {
    description:
      'Flashcards to cut out and fold, a list for revision, and a CSV and Anki import file. Academy cards, your own cards or both.',
    title: 'Flashcard Pack',
    subtitle: 'Cut, fold and test yourself',
  },
  'quiz-report': {
    description:
      'Your quiz attempts for a period: scores over time, by mode and by concept, the weakest concepts, every attempt, and the questions you missed with their answers.',
    title: 'Quiz Report',
    subtitle: 'What you got right, what you missed and what to revise',
  },
  'progress-report': {
    description:
      'Mastery by domain and library, the concepts you have mastered and the ones in progress, study time, streaks, lessons, achievements and what to study next.',
    title: 'Learning Progress Report',
    subtitle: 'Where you stand and what comes next',
  },
  'simulator-report': {
    description:
      'Your simulator sessions for a period: net R, win rate, drawdown, process scores, challenge results and every session.',
    title: 'Simulator Report',
    subtitle: 'Practice trades, scored on result and on process',
  },
  'journal-report': {
    description:
      'Your journal for a period: the equity curve, expectancy, profit factor, R distribution, breakdowns by setup, session and classification, mistakes and their cost, insights and every trade.',
    title: 'Trading Journal Report',
    subtitle: 'Your trades, measured',
  },
  'weekly-review': {
    description:
      'One week: study time per day, quizzes, flashcards, lessons, lab rounds, simulator and journal results, your daily and weekly reviews, and space to plan the next week.',
    title: 'Weekly Review',
    subtitle: 'The week in numbers, and the plan for the next',
  },
  'monthly-review': {
    description:
      'One month: study time per week, practice, mastery reached, simulator and journal results by week, your weekly reviews and space to set next month’s goals.',
    title: 'Monthly Review',
    subtitle: 'The month in numbers, and the goals for the next',
  },
  'personal-playbook': {
    description:
      'One of your playbooks in full: its rules, entry, risk, targets, management and invalidation, the checklist on its own page, its versions and how its trades have done.',
    title: 'Personal Playbook',
    subtitle: 'My rules, written down',
  },
  'learning-package': {
    description:
      'Choose concepts and parts: guide chapters, study notes, a quiz with its answer key, flashcards and checklists, in one PDF; the ZIP export adds HTML, Markdown and CSV.',
    title: 'My Learning Package',
    subtitle: 'Everything for the concepts I chose',
  },
};
