/**
 * Every key the app writes outside IndexedDB. User data never goes to localStorage (Blueprint §1.2);
 * only this pre-paint mirror of display preferences does, so the first frame has the right theme.
 */
export const LOCAL_KEYS = {
  /** `{ theme, motion, sidebar }`, mirrored from the active profile and the persisted UI slice. */
  displayMirror: 'ila:display',
} as const;

/** Names in the Dexie `kv` table. Profile-scoped keys are prefixed with the profile id. */
export const KV_KEYS = {
  activeProfileId: 'activeProfileId',
  persistRequestedAt: 'storage:persistRequestedAt',
  uiSlice: 'store:ui',
} as const;

/** BroadcastChannel shared by every tab of the app (Blueprint §1.2). */
export const BROADCAST_CHANNEL = 'ila-events';
