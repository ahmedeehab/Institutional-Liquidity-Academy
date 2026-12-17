import { PageHeader } from '@/components/common/page-header';
import { pageMetadata } from '@/config/page-metadata';

export const metadata = pageMetadata('disclaimer');

const SECTIONS = [
  {
    title: 'Education only',
    body: 'The Institutional Liquidity Academy teaches ways of reading markets. Nothing in it is financial, investment, tax or legal advice, and nothing in it recommends buying or selling any instrument.',
  },
  {
    title: 'Generated markets and simulated results',
    body: 'Examples, drills and simulator sessions run on generated price data or on data you import. Simulated and hypothetical results have inherent limits: they are prepared with hindsight, involve no real money and do not reflect slippage, liquidity or emotions as real trading does. Past or simulated performance does not indicate future results.',
  },
  {
    title: 'Concepts are interpretations',
    body: 'ICT and Smart Money Concepts are trading frameworks, not established facts about how markets work. Educators define terms and session times differently; the academy states its own definitions and shows the evidence it has, including sample sizes. Statistics shown in the app describe the data they were computed from and may not hold in other markets or periods.',
  },
  {
    title: 'Trading risk',
    body: 'Trading leveraged products such as futures, forex and CFDs carries a high level of risk and can lose more than your initial deposit. Only trade with money you can afford to lose, and consider independent advice from a qualified professional.',
  },
  {
    title: 'Prop-firm rules',
    body: 'Challenge rules in the simulator are simplified models for practice. Always read the current rules of any firm you trade with.',
  },
  {
    title: 'No affiliation',
    body: 'The academy is independent and is not affiliated with or endorsed by any educator, broker, exchange or proprietary trading firm.',
  },
] as const;

export default function DisclaimerPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Risk disclaimer" description="Please read this before using the academy." icon="disclaimer" />
      <div className="grid max-w-3xl gap-5">
        {SECTIONS.map((section) => (
          <section key={section.title} className="space-y-1.5">
            <h2 className="text-base font-semibold">{section.title}</h2>
            <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
