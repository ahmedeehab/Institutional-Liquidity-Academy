'use client';

import { useEffect } from 'react';
import { logger } from '@/lib/diagnostics';

const log = logger('web-vitals');

/** Records Core Web Vitals in the local diagnostics log (Blueprint §22.3). Nothing is sent anywhere. */
export function WebVitalsReporter() {
  useEffect(() => {
    let cancelled = false;
    void import('web-vitals').then(({ onCLS, onFCP, onINP, onLCP, onTTFB }) => {
      if (cancelled) return;
      const report = (metric: { name: string; value: number; rating: string; navigationType: string }) =>
        log.info(metric.name, {
          value: Math.round(metric.value * 1000) / 1000,
          rating: metric.rating,
          navigation: metric.navigationType,
        });
      onCLS(report);
      onFCP(report);
      onINP(report);
      onLCP(report);
      onTTFB(report);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
