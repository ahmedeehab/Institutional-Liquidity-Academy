import { Badge } from '@/components/ui/badge';
import type { ChallengeStatus } from '@/engines/execution/types';

const LABELS: Record<Exclude<ChallengeStatus, 'active'>, { long: string; short: string }> = {
  passed: { long: 'Challenge passed', short: 'Passed' },
  failed: { long: 'Challenge failed', short: 'Failed' },
  abandoned: { long: 'Ended early', short: 'Ended' },
};

/** A finished challenge's outcome; nothing while it runs or for sessions without one. */
export function ChallengeBadge({ status, short = false }: { status: ChallengeStatus | null; short?: boolean }) {
  if (!status || status === 'active') return null;
  return (
    <Badge variant={status === 'passed' ? 'default' : 'destructive'}>
      {short ? LABELS[status].short : LABELS[status].long}
    </Badge>
  );
}
