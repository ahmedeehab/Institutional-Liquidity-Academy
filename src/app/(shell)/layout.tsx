import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';

/** Shell group: sidebar, rail or bottom bar around every content and hub page. */
export default function ShellLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
