/**
 * Runs a task when the main thread is idle, or after `timeout` ms at the latest. Safari has no
 * requestIdleCallback, so it falls back to a short timer. Returns a function that cancels the task.
 */
export function whenIdle(task: () => void, timeout = 3000): () => void {
  if (typeof window === 'undefined') return () => undefined;
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(() => task(), { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, Math.min(timeout, 1500));
  return () => window.clearTimeout(id);
}
