import { href } from '@/config/route-utils';
import type { WorkspaceTab } from './workspace-shell';

/** Tabs shown in the Trade Lab workspaces. */
export function tradeLabTabs(active: 'chart' | 'replay' | 'simulator'): WorkspaceTab[] {
  return [
    { label: 'Chart Lab', href: href('chart'), active: active === 'chart' },
    { label: 'Replay', href: href('replay'), active: active === 'replay' },
    { label: 'Simulator', href: href('simulator'), active: active === 'simulator' },
  ];
}
