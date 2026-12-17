/** Prop contracts for the app shell components. */

import type { ReactNode } from 'react';
import type { NavItem } from '@/config/types';

export interface BreadcrumbItem {
  label: string;
  href: string | null;
}

export interface AppShellProps {
  children: ReactNode;
}

export interface TopBarProps {
  breadcrumbs: BreadcrumbItem[];
  onOpenSearch: () => void;
  streakDays: number;
}

export interface BottomNavProps {
  items: NavItem[];
  activeId: string | null;
  badges: Record<string, number>;
}

export interface FocusShellProps {
  title: string;
  /** Fraction complete, 0 to 1; null hides the bar. */
  progress: number | null;
  exitHref: string;
  children: ReactNode;
  /** Room for a chart beside a panel (the Learning Lab); default is a reading column. */
  wide?: boolean;
}
