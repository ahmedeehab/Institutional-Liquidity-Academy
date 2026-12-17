/**
 * Each lab's icon. Kept out of the shared icon map, which every page carries, so the five icons load only where the
 * lab is shown.
 */

import { MapPinned, Medal, Navigation, Ruler, ScanSearch, type LucideIcon, type LucideProps } from 'lucide-react';
import type { LabId } from '@/engines/lab/types';

const LAB_ICONS = {
  map: MapPinned,
  classify: ScanSearch,
  draw: Navigation,
  plan: Ruler,
  grade: Medal,
} satisfies Record<LabId, LucideIcon>;

/** Decorative: the lab's name is always written beside it. */
export function LabIcon({ lab, ...props }: Omit<LucideProps, 'ref'> & { lab: LabId }) {
  const Component = LAB_ICONS[lab];
  return <Component aria-hidden {...props} />;
}
