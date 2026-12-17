/**
 * Keyboard shortcuts (Blueprint §4, Keyboard). The `?` sheet lists these; global ones are bound in
 * the app shell, workspace ones by the chart workspace when it ships.
 */

import { destinationShortcuts } from './navigation';
import type { Shortcut } from './types';

export const SHORTCUTS: Shortcut[] = [
  { id: 'palette', keys: 'mod+k', description: 'Search and commands', scope: 'global' },
  { id: 'shortcuts', keys: '?', description: 'Show keyboard shortcuts', scope: 'global' },
  { id: 'sidebar', keys: 'mod+b', description: 'Collapse or expand the sidebar', scope: 'global' },
  ...destinationShortcuts().map((shortcut): Shortcut => ({
    id: `go-${shortcut.route}`,
    keys: shortcut.keys,
    description: `Go to ${shortcut.label}`,
    scope: 'global',
  })),
  { id: 'replay-toggle', keys: 'space', description: 'Play or pause replay', scope: 'replay' },
  { id: 'replay-step', keys: 'right', description: 'Step one bar', scope: 'replay' },
  { id: 'replay-next-event', keys: 'shift+right', description: 'Jump to the next event', scope: 'replay' },
  { id: 'tool-cancel', keys: 'esc', description: 'Cancel the active drawing tool', scope: 'workspace' },
];

export const SHORTCUT_SCOPE_LABELS: Record<Shortcut['scope'], string> = {
  global: 'Everywhere',
  workspace: 'Chart workspace',
  replay: 'Replay',
  quiz: 'Quizzes',
  review: 'Flashcard review',
};
