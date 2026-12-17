'use client';

import { useEffect, useState } from 'react';

/**
 * The current time, read once when the component mounts and then every `intervalMs` (a minute by default), so
 * "today" moves on at midnight without reading the clock during rendering.
 */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
