/**
 * Playbooks and their immutable versions (Blueprint §18.5).
 */

import type { PlaybookId, PlaybookTemplateId, PlaybookVersionId, ProfileId, UtcMs } from '@/engines/core';
import type { PlaybookDefinition } from '@/engines/playbook';
import type { ProfileScoped } from './base';

export const PLAYBOOK_STATUSES = ['draft', 'active', 'archived'] as const;
export type PlaybookStatus = (typeof PLAYBOOK_STATUSES)[number];

export interface PlaybookRecord extends ProfileScoped {
  id: PlaybookId;
  name: string;
  status: PlaybookStatus;
  /** 0 until the first version is saved. */
  currentVersion: number;
  currentVersionId: PlaybookVersionId | null;
  templateId: PlaybookTemplateId | null;
  tags: string[];
  /** Autosaved work in progress; becomes a version on save. */
  draft: PlaybookDefinition | null;
}

export interface PlaybookVersionRecord {
  id: PlaybookVersionId;
  playbookId: PlaybookId;
  profileId: ProfileId;
  version: number;
  definition: PlaybookDefinition;
  changelog: string;
  createdAt: UtcMs;
}
