/** Today's active minutes against the daily goal, as a ring (its own module: home's panel takes only this chart). */

import { formatMinutes } from '../labels';

export function GoalRing({ minutes, goal, size = 88 }: { minutes: number; goal: number; size?: number }) {
  const share = goal > 0 ? Math.min(1, minutes / goal) : 0;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const met = minutes >= goal;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`${formatMinutes(minutes)} of a ${goal}-minute goal today${met ? ': goal met' : ''}`}
      className="shrink-0"
    >
      <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="10" className="stroke-muted" />
      <circle
        cx="50"
        cy="50"
        r={radius}
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${share * circumference} ${circumference}`}
        transform="rotate(-90 50 50)"
        className={met ? 'stroke-success' : 'stroke-primary'}
      />
      <text x="50" y="49" textAnchor="middle" className="fill-foreground text-[22px] font-semibold">
        {Math.floor(minutes)}
      </text>
      <text x="50" y="66" textAnchor="middle" className="fill-muted-foreground text-[11px]">
        of {goal} min
      </text>
    </svg>
  );
}
