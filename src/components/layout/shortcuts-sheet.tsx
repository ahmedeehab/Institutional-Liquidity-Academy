'use client';

import { SHORTCUT_SCOPE_LABELS, SHORTCUTS } from '@/config/shortcuts';
import type { Shortcut } from '@/config/types';
import { displayKeys } from '@/lib/hotkeys';
import { isApplePlatform } from '@/lib/platform';
import { useUiStore } from '@/stores/ui-store';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../ui/dialog';
import { Kbd } from '../ui/misc';

/** The `?` sheet: every keyboard shortcut, grouped by where it works (Blueprint §4). */
export function ShortcutsSheet() {
  const open = useUiStore((state) => state.shortcutsSheetOpen);
  const setOpen = useUiStore((state) => state.setShortcutsSheetOpen);
  const apple = open && isApplePlatform();

  const scopes = [...new Set(SHORTCUTS.map((shortcut) => shortcut.scope))] as Shortcut['scope'][];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Sequences such as G then L are typed one key after the other.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          {scopes.map((scope) => (
            <section key={scope} aria-labelledby={`shortcuts-${scope}`}>
              <h3
                id={`shortcuts-${scope}`}
                className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase"
              >
                {SHORTCUT_SCOPE_LABELS[scope]}
              </h3>
              <dl className="grid gap-1.5">
                {SHORTCUTS.filter((shortcut) => shortcut.scope === scope).map((shortcut) => (
                  <div key={shortcut.id} className="flex items-center justify-between gap-4 text-sm">
                    <dt>{shortcut.description}</dt>
                    <dd className="flex shrink-0 gap-1">
                      {displayKeys(shortcut.keys, apple).map((key) => (
                        <Kbd key={key}>{key}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
