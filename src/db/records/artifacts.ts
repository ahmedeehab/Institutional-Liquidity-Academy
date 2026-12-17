/**
 * Generated artifacts (Phase 14). The artifact record is light (title, template, settings, stats, history), so the
 * library lists hundreds without reading a document; each revision row holds one generated document, the newest
 * being the artifact's current content. Export files are not stored: the PDF writer is deterministic, so any export
 * is rebuilt from its revision, and the SHA-256 kept in the log tells whether the rebuilt file matches the one sent.
 */

import type { Uuid, UtcMs } from '@/engines/core';
import type { ArtifactTemplateId } from '@/engines/artifacts/catalog';
import type { ArtifactSettings } from '@/engines/artifacts/settings';
import type { ArtifactDocument, ExportFormat } from '@/engines/artifacts/types';
import type { ProfileScoped } from './base';

export type ArtifactId = Uuid;

export interface ArtifactStats {
  words: number;
  sections: number;
  /** PDF pages at the last export (null until the first PDF). */
  pages: number | null;
  /** Characters the PDF fonts could not draw at the last PDF export. */
  missingCharacters: number | null;
}

export interface ArtifactHistoryEntry {
  revision: number;
  /** What changed ("Generated", "Regenerated", "Restored revision 2", "Imported"). */
  note: string;
  title: string;
  words: number;
  createdAt: UtcMs;
}

export interface ArtifactRecord extends ProfileScoped {
  id: ArtifactId;
  templateId: ArtifactTemplateId;
  title: string;
  summary: string;
  tags: string[];
  favorite: boolean;
  settings: ArtifactSettings;
  /** The current revision: its row in artifactRevisions holds the document. */
  revision: number;
  /** The stored revisions, newest last (at most 25). */
  history: ArtifactHistoryEntry[];
  stats: ArtifactStats;
  origin: 'generated' | 'imported' | 'duplicated';
  lastExportedAt: UtcMs | null;
}

export interface ArtifactRevisionRecord {
  /** `${artifactId}:${revision}`. */
  id: string;
  artifactId: ArtifactId;
  profileId: string;
  revision: number;
  title: string;
  settings: ArtifactSettings;
  document: ArtifactDocument;
  note: string;
  createdAt: UtcMs;
}

export const EXPORT_METHODS = ['download', 'share', 'copy'] as const;
export type ExportMethod = (typeof EXPORT_METHODS)[number];

export interface ArtifactExportRecord {
  id: Uuid;
  artifactId: ArtifactId;
  profileId: string;
  revision: number;
  /** The title when exported (the artifact may be renamed since). */
  title: string;
  format: ExportFormat;
  fileName: string;
  bytes: number;
  sha256: string;
  method: ExportMethod;
  pages: number | null;
  createdAt: UtcMs;
}
