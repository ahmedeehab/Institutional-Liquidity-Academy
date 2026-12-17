'use client';

/**
 * The market clock: play and pause, one bar at a time, skip to the next session or an hour ahead, the speed, and how
 * far through the market the clock is. A gauntlet's clock cannot be stopped. Keyboard: Space plays or pauses, the
 * right arrow plays one bar, N skips to the next session.
 */

import { useEffect } from 'react';
import { FastForward, Pause, Play, SkipForward, StepForward } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/controls';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PLAY_SPEEDS } from '@/engines/execution/presets';
import type { ControllerView, SessionController } from '../lib/controller';

/** Keys belong to the control that has focus: a field, a button, a menu. */
const ownsKeys = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target.closest(
      'input, textarea, select, button, a, [role="button"], [role="radio"], [role="tab"], [role="combobox"], [role="option"], [role="slider"], [role="menuitem"], [role="dialog"]',
    ) !== null);

export function ClockBar({ controller, view }: { controller: SessionController; view: ControllerView }) {
  const market = view.market;
  const state = view.state;
  const pausable = state?.config.playback.pausable ?? true;
  const trading = view.status.kind === 'trading' && !view.guided;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || ownsKeys(event.target)) return;
      if (event.key === ' ') {
        event.preventDefault();
        controller.toggle();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        controller.stepBar();
      } else if (event.key === 'n' || event.key === 'N') controller.skipToSession();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controller]);

  const progress =
    market && state
      ? Math.round(((state.revealed - market.startIndex) / Math.max(1, market.endIndex + 1 - market.startIndex)) * 100)
      : 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5 border-t bg-background px-2 py-1.5">
      {pausable ? (
        <Button
          type="button"
          size="sm"
          variant={view.playing ? 'secondary' : 'default'}
          onClick={() => controller.toggle()}
          disabled={!trading}
          aria-keyshortcuts="Space"
        >
          {view.playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          {view.playing ? 'Pause' : 'Play'}
        </Button>
      ) : (
        <Badge variant="destructive" className="h-8 px-2.5">
          {view.playing ? 'Live: no pausing' : 'Gauntlet'}
        </Badge>
      )}
      <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={() => controller.stepBar()}
        disabled={!trading || !pausable}
        aria-label="Play one bar"
        aria-keyshortcuts="ArrowRight"
        title="Play one bar (→)"
      >
        <StepForward aria-hidden />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={() => controller.skipToSession()}
        disabled={!trading || !pausable}
        aria-label="Skip to the next session"
        aria-keyshortcuts="N"
        title="Skip to the next session (N)"
      >
        <SkipForward aria-hidden />
      </Button>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        onClick={() => controller.skipHour()}
        disabled={!trading || !pausable}
        aria-label="Skip an hour"
        title="Skip an hour"
      >
        <FastForward aria-hidden />
      </Button>
      <Select value={String(view.speed)} onValueChange={(value) => controller.setSpeed(Number(value))}>
        <SelectTrigger className="h-8 w-[6.5rem]" aria-label="Speed">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PLAY_SPEEDS.map((speed) => (
            <SelectItem key={speed} value={String(speed)}>
              {speed} bar{speed === 1 ? '' : 's'}/s
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="ml-auto flex min-w-28 flex-1 items-center gap-2 sm:max-w-48">
        <Progress value={progress} aria-label={`${progress}% of the market played`} className="h-1.5" />
        <span className="text-xs tabular-nums text-muted-foreground">{progress}%</span>
      </div>
    </div>
  );
}
