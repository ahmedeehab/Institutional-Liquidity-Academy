'use client';

import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useUiStore } from '@/stores/ui-store';

/** Toast host. Follows the app theme; sits above the bottom navigation on phones. */
export function Toaster(props: ToasterProps) {
  const theme = useUiStore((state) => state.theme);
  return (
    <Sonner
      theme={theme}
      className="toaster group"
      position="bottom-right"
      offset={{ bottom: 24, right: 24 }}
      mobileOffset={{ bottom: 'calc(4.5rem + env(safe-area-inset-bottom))' }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
        } as React.CSSProperties
      }
      {...props}
    />
  );
}
