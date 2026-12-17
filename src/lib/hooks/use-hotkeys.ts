'use client';

import { useEffect, useRef } from 'react';
import { createSequenceMatcher, parseHotkey } from '../hotkeys';
import { isApplePlatform, isEditableTarget } from '../platform';

export interface HotkeyBinding {
  /** "mod+k", "?" or a sequence such as "g l". */
  keys: string;
  handler(event: KeyboardEvent): void;
  /** Also fire while focus is in a text field (default false). */
  allowInInputs?: boolean;
}

/**
 * Registers global keyboard shortcuts on `window`. Handlers can change between renders without
 * re-subscribing; the listener always calls the latest ones. Typing in a field never starts a
 * sequence unless the binding allows it.
 */
export function useHotkeys(bindings: HotkeyBinding[], enabled = true): void {
  const latest = useRef(bindings);

  useEffect(() => {
    latest.current = bindings;
  });

  const signature = bindings.map((binding) => `${binding.keys}\u0000${binding.allowInInputs ? 1 : 0}`).join('\u0001');

  useEffect(() => {
    if (!enabled || signature === '') return;
    const apple = isApplePlatform();
    const entries = signature.split('\u0001').map((entry) => {
      const [keys = '', allow] = entry.split('\u0000');
      return { hotkey: parseHotkey(keys), allowInInputs: allow === '1' };
    });
    const anywhere = entries.map((entry, index) => ({ ...entry, index })).filter((entry) => entry.allowInInputs);
    const matchAll = createSequenceMatcher(entries.map((entry) => entry.hotkey));
    const matchInInputs = createSequenceMatcher(anywhere.map((entry) => entry.hotkey));

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return;
      let index: number;
      if (isEditableTarget(event.target)) {
        const local = matchInInputs(event, apple);
        index = local === -1 ? -1 : (anywhere[local]?.index ?? -1);
      } else {
        index = matchAll(event, apple);
      }
      const binding = index === -1 ? undefined : latest.current[index];
      if (!binding) return;
      event.preventDefault();
      binding.handler(event);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [signature, enabled]);
}
