/** Worker status (Blueprint §6.2): which workers are warm, tasks in flight and the last error. Not persisted. */

import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import { WORKER_NAMES, type WorkerName } from '@/workers/contracts';
import type { WorkersStore } from './types';

const notReady = Object.fromEntries(WORKER_NAMES.map((name) => [name, false])) as Record<WorkerName, boolean>;

export const useWorkersStore = create<WorkersStore>()(
  devtools(
    (set) => ({
      ready: notReady,
      tasks: [],
      lastError: null,

      setReady: (worker, ready) => set((state) => ({ ready: { ...state.ready, [worker]: ready } })),
      taskStarted: (task) => set((state) => ({ tasks: [...state.tasks.filter((t) => t.id !== task.id), task] })),
      taskProgress: (id, progress) =>
        set((state) => ({ tasks: state.tasks.map((task) => (task.id === id ? { ...task, progress } : task)) })),
      taskFinished: (id) => set((state) => ({ tasks: state.tasks.filter((task) => task.id !== id) })),
      reportError: (worker, message) => set({ lastError: { worker, message, at: Date.now() } }),
    }),
    { name: 'workers', enabled: process.env.NODE_ENV === 'development' },
  ),
);
