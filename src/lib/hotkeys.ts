/**
 * Keyboard shortcut matching (Blueprint §4, Keyboard). A binding is either a combination such as
 * "mod+k" ("mod" is ⌘ on Apple platforms and Ctrl elsewhere) or a two-step sequence such as "g l".
 */

export const SEQUENCE_TIMEOUT_MS = 1200;

export interface KeyCombo {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

export interface ParsedHotkey {
  steps: KeyCombo[];
}

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  space: ' ',
  left: 'arrowleft',
  right: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
};

function parseCombo(text: string): KeyCombo {
  const parts = text.toLowerCase().split('+');
  const key = parts.pop() ?? '';
  return {
    key: KEY_ALIASES[key] ?? key,
    mod: parts.includes('mod'),
    shift: parts.includes('shift'),
    alt: parts.includes('alt'),
  };
}

export function parseHotkey(keys: string): ParsedHotkey {
  return { steps: keys.trim().split(/\s+/).map(parseCombo) };
}

export interface KeyEventLike {
  /**
   * The key pressed. Absent, or empty, on the synthetic `keydown` events that browser autofill (Chrome filling a
   * saved name or address) and password managers dispatch when they fill a field: those are plain `Event`s typed as
   * keyboard events, with no `key`.
   */
  key?: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** Whether the event names a key. Synthetic events from autofill and extensions do not, and are not keystrokes. */
export function hasKey(event: KeyEventLike): event is KeyEventLike & { key: string } {
  return typeof event.key === 'string' && event.key !== '';
}

/** Whether a key event matches one step. Printable characters such as "?" ignore Shift. */
export function matchesCombo(event: KeyEventLike, combo: KeyCombo, applePlatform: boolean): boolean {
  if (!hasKey(event)) return false;
  const key = event.key.toLowerCase();
  if (key !== combo.key) return false;
  const modPressed = applePlatform ? event.metaKey : event.ctrlKey;
  if (combo.mod !== modPressed) return false;
  if (combo.alt !== event.altKey) return false;
  const printable = combo.key.length === 1 && !/[a-z0-9]/.test(combo.key);
  if (!printable && combo.shift !== event.shiftKey) return false;
  return true;
}

/** "mod+k" → ["⌘", "K"] or ["Ctrl", "K"]; "g l" → ["G", "L"] for <kbd> display. */
export function displayKeys(keys: string, applePlatform: boolean): string[] {
  return parseHotkey(keys).steps.flatMap((combo) => {
    const parts: string[] = [];
    if (combo.mod) parts.push(applePlatform ? '⌘' : 'Ctrl');
    if (combo.alt) parts.push(applePlatform ? '⌥' : 'Alt');
    if (combo.shift) parts.push('Shift');
    const named: Record<string, string> = {
      escape: 'Esc',
      ' ': 'Space',
      arrowleft: '←',
      arrowright: '→',
      arrowup: '↑',
      arrowdown: '↓',
    };
    parts.push(named[combo.key] ?? combo.key.toUpperCase());
    return parts;
  });
}

/**
 * Tracks the first step of sequences. Returns the binding index that matched, or -1.
 * Create one per listener; it is stateful by design.
 */
export function createSequenceMatcher(bindings: ParsedHotkey[], clock: () => number = Date.now) {
  let pending: { index: number; at: number }[] = [];

  return (event: KeyEventLike, applePlatform: boolean): number => {
    // An event without a key (autofill, a password manager) neither matches nor breaks a sequence in progress.
    if (!hasKey(event)) return -1;
    const time = clock();
    pending = pending.filter((entry) => time - entry.at <= SEQUENCE_TIMEOUT_MS);

    for (const entry of pending) {
      const second = bindings[entry.index]?.steps[1];
      if (second && matchesCombo(event, second, applePlatform)) {
        pending = [];
        return entry.index;
      }
    }

    const started: { index: number; at: number }[] = [];
    for (let index = 0; index < bindings.length; index += 1) {
      const steps = bindings[index]?.steps ?? [];
      const first = steps[0];
      if (!first || !matchesCombo(event, first, applePlatform)) continue;
      if (steps.length === 1) {
        pending = [];
        return index;
      }
      started.push({ index, at: time });
    }
    pending = started;
    return -1;
  };
}
