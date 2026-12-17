'use client';

import { useEffect } from 'react';
import { recordConceptView } from '@/lib/progress-record';

/**
 * Records that a concept page was opened (once a day per concept): the learning record's "introduced" evidence and
 * the progress pages' "opened" count. Renders nothing.
 */
export function ConceptVisit({ conceptId }: { conceptId: string }) {
  useEffect(() => {
    void recordConceptView(conceptId);
  }, [conceptId]);
  return null;
}
