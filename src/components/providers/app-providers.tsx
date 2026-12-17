'use client';

import { lazy, Suspense, type ReactNode } from 'react';
import { useUiStore } from '@/stores/ui-store';
import { Deferred } from '../common/deferred';
import { MotionProvider } from '../common/motion';
import { GlobalHotkeys } from '../layout/global-hotkeys';
import { Toaster } from '../ui/sonner';
import { TooltipProvider } from '../ui/tooltip';
import { AppBootstrap } from './app-bootstrap';
import { InstallPromptListener, ServiceWorkerManager, StorageGuard } from './pwa';
import { ThemeController } from './theme-controller';
import { WebVitalsReporter } from './web-vitals';

// Occasional overlays are split out and mounted when idle or first opened (Blueprint §22.2).
const CommandPalette = lazy(() =>
  import('../layout/command-palette').then((module) => ({ default: module.CommandPalette })),
);
const ShortcutsSheet = lazy(() =>
  import('../layout/shortcuts-sheet').then((module) => ({ default: module.ShortcutsSheet })),
);
// Progress tracking (the activity clock and the tracker) starts once the browser is idle.
const ProgressRuntime = lazy(() =>
  import('./progress-runtime').then((module) => ({ default: module.ProgressRuntime })),
);

function DeferredOverlays() {
  const paletteOpen = useUiStore((state) => state.paletteOpen);
  const shortcutsOpen = useUiStore((state) => state.shortcutsSheetOpen);
  return (
    <>
      <Deferred when={paletteOpen}>
        <Suspense fallback={null}>
          <CommandPalette />
        </Suspense>
      </Deferred>
      <Deferred when={shortcutsOpen}>
        <Suspense fallback={null}>
          <ShortcutsSheet />
        </Suspense>
      </Deferred>
    </>
  );
}

/** Client providers mounted once in the root layout (Blueprint §5, Root and shells). */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <TooltipProvider>
        <AppBootstrap>{children}</AppBootstrap>
        <DeferredOverlays />
        <GlobalHotkeys />
        <ThemeController />
        <ServiceWorkerManager />
        <InstallPromptListener />
        <StorageGuard />
        <WebVitalsReporter />
        <Deferred when={false}>
          <Suspense fallback={null}>
            <ProgressRuntime />
          </Suspense>
        </Deferred>
        <Toaster />
      </TooltipProvider>
    </MotionProvider>
  );
}
