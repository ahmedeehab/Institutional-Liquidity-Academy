/** Which area of the app a route belongs to, for booking active time (see ./activity-clock). */

import type { ActivityArea } from '@/engines/progress/types';

/** The area of the app a path belongs to. */
export function activityAreaOf(pathname: string): ActivityArea {
  const segment = pathname.split('/').find(Boolean) ?? '';
  switch (segment) {
    case 'learn':
    case 'concepts':
    case 'price-action':
    case 'inducement':
    case 'sessions':
    case 'entry-models':
    case 'a-plus-models':
    case 'compare':
    case 'conditions':
    case 'glossary':
      return 'library';
    case 'lab':
      return 'lab';
    case 'practice':
      return 'practice';
    case 'simulator':
    case 'chart':
    case 'replay':
      return 'simulator';
    case 'journal':
      return 'journal';
    case 'playbooks':
      return 'playbooks';
    case 'progress':
    case 'profile':
      return 'progress';
    default:
      return 'other';
  }
}
