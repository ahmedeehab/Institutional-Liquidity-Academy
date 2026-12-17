'use client';

import { useRouter } from 'next/navigation';
import { destinationShortcuts } from '@/config/navigation';
import { isStaticRoute, staticHref } from '@/config/route-utils';
import { useHotkeys, type HotkeyBinding } from '@/lib/hooks/use-hotkeys';
import { useUiStore } from '@/stores/ui-store';

/** App-wide shortcuts: ⌘K palette, ? help, ⌘B sidebar, and G then H/L/P/T/J to jump (Blueprint §4). */
export function GlobalHotkeys() {
  const router = useRouter();
  const setPaletteOpen = useUiStore((state) => state.setPaletteOpen);
  const setShortcutsOpen = useUiStore((state) => state.setShortcutsSheetOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);

  const bindings: HotkeyBinding[] = [
    {
      keys: 'mod+k',
      allowInInputs: true,
      handler: () => setPaletteOpen(!useUiStore.getState().paletteOpen),
    },
    { keys: '?', handler: () => setShortcutsOpen(true) },
    { keys: 'mod+b', handler: toggleSidebar },
    ...destinationShortcuts().flatMap((shortcut) => {
      const route = shortcut.route;
      return isStaticRoute(route) ? [{ keys: shortcut.keys, handler: () => router.push(staticHref(route)) }] : [];
    }),
  ];

  useHotkeys(bindings);
  return null;
}
