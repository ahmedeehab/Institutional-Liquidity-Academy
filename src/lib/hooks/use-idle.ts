'use client';

import { useEffect, useState } from 'react';
import { whenIdle } from '../idle';

/** False until the browser first goes idle after mount, then true for good. */
export function useIdle(timeout = 3000): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => whenIdle(() => setIdle(true), timeout), [timeout]);
  return idle;
}
