'use client';

import { useEffect } from 'react';
import { applyTheme, resolveTheme } from '@/lib/theme/display';
import { useUiStore } from '@/stores/ui-store';

/** Follows the operating system's light or dark setting while the preference is "system". */
export function ThemeController() {
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    if (theme !== 'system') return;
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => applyTheme(resolveTheme('system', query.matches));
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);

  return null;
}
