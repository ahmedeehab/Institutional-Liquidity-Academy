/**
 * Saving journal entries (Blueprint §15): derivations recomputed, excursions read from imported bars when the trade
 * has none, pictures written with the entry in one transaction, and the events the rest of the app follows
 * (`journal.saved`; a first review counts as learning activity).
 */

import { getRepositories } from '@/db/client';
import type { AttachmentRecord, JournalEntryRecord, ProgressEventRecord } from '@/db/records';
import type { AttachmentChanges } from '@/db/repositories/types';
import { TIMEFRAMES, type AttachmentId, type EntryId, type ProfileId } from '@/engines/core';
import { averagePrice, deriveEntry } from '@/engines/journal/derive';
import { duplicateEntryData } from '@/engines/journal/entry';
import { excursionsFromBars } from '@/engines/journal/excursions';
import type { JournalEntryData } from '@/engines/journal/types';
import { checklistCompliance } from '@/engines/journal/samples';
import { appEvents } from '@/lib/event-bus';
import { newId } from '@/lib/ids';

/** A picture in the editor: one already stored, or one added in this edit and not saved yet. */
export interface MediaItem {
  id: AttachmentId;
  caption: string;
  width: number;
  height: number;
  mime: string;
  /** Set for pictures added in this edit. */
  pending: { blob: Blob; thumbnail: Blob; bytes: number } | null;
}

export interface SaveRequest {
  profileId: ProfileId;
  id: EntryId;
  data: JournalEntryData;
  /** The stored entry the edit started from (null for a new one). */
  previous: JournalEntryRecord | null;
  media: MediaItem[];
  /** Captions as stored, to write only the ones that changed. */
  storedCaptions: Record<AttachmentId, string>;
}

/**
 * Excursions from the profile's imported bars, for a closed trade with a stop and none yet: the dataset of the same
 * instrument that covers the trade, at its base timeframe.
 */
export async function excursionsFromDatasets(
  profileId: ProfileId,
  data: JournalEntryData,
): Promise<{ maeR: number; mfeR: number } | null> {
  if (data.status !== 'closed' || data.closedAt === null || data.stopLoss === null) return null;
  if (data.outcome.maeR !== null && data.outcome.mfeR !== null) return null;
  const entry = averagePrice(data.entries);
  if (entry === null) return null;
  const repositories = getRepositories();
  const datasets = await repositories.datasets.list(profileId);
  const dataset = datasets.find(
    (item) =>
      item.deletedAt === null &&
      item.instrument === data.instrument &&
      item.range.from <= data.openedAt &&
      item.range.to >= data.closedAt!,
  );
  const barMs = dataset ? TIMEFRAMES[dataset.baseTimeframe].durationMs : null;
  if (!dataset || barMs === null) return null;
  const bars = await repositories.datasets.readRange(
    dataset.id,
    { from: data.openedAt - barMs, to: data.closedAt },
    dataset.baseTimeframe,
  );
  const result = excursionsFromBars(
    bars,
    { direction: data.direction, entry, stop: data.stopLoss, openedAt: data.openedAt, closedAt: data.closedAt },
    barMs,
  );
  return result ? { maeR: result.maeR, mfeR: result.mfeR } : null;
}

function reviewEvent(profileId: ProfileId, entry: JournalEntryRecord): ProgressEventRecord {
  const compliance = checklistCompliance(entry.plan.checklist);
  return {
    id: newId(),
    profileId,
    at: entry.review.reviewedAt ?? Date.now(),
    verb: 'reviewed',
    objectType: 'trade',
    objectId: `journal:${entry.id}`,
    conceptIds: entry.conceptIds,
    result: {
      score: compliance === null ? null : compliance / 100,
      success: null,
      durationMs: entry.outcome.holdingMs,
      response: { rMultiple: entry.outcome.rMultiple, mistakes: entry.mistakes, status: entry.review.status },
    },
    context: {
      source: 'journal',
      archetype: entry.scenario?.archetype ?? null,
      condition: entry.context.conditions[0] ?? null,
      timeframe: entry.context.timeframes[0] ?? null,
      classification: entry.classification,
    },
  };
}

/** Derives, stamps and saves an entry with its pictures; returns the saved record. */
export async function saveEntry(request: SaveRequest): Promise<JournalEntryRecord> {
  const { profileId, id, previous, media } = request;
  const now = Date.now();
  let data = deriveEntry({ ...request.data, attachmentIds: media.map((item) => item.id) });
  const excursions = await excursionsFromDatasets(profileId, data).catch(() => null);
  if (excursions) data = { ...data, outcome: { ...data.outcome, ...excursions } };
  const firstReview = data.review.status !== 'unreviewed' && (previous?.review.status ?? 'unreviewed') === 'unreviewed';
  if (data.review.status === 'unreviewed') data = { ...data, review: { ...data.review, reviewedAt: null } };
  else if (firstReview || data.review.reviewedAt === null)
    data = { ...data, review: { ...data.review, reviewedAt: now } };

  const record: JournalEntryRecord = {
    ...data,
    id,
    profileId,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
    rev: previous?.rev ?? 0,
    deletedAt: null,
  };
  const kept = new Set(media.map((item) => item.id));
  const add: AttachmentRecord[] = media.flatMap((item) =>
    item.pending
      ? [
          {
            id: item.id,
            profileId,
            ownerType: 'journal-entry' as const,
            ownerId: id,
            mime: item.mime,
            blob: item.pending.blob,
            thumbnail: item.pending.thumbnail,
            width: item.width,
            height: item.height,
            bytes: item.pending.bytes,
            caption: item.caption.trim(),
            createdAt: now,
          },
        ]
      : [],
  );
  const captions: Record<AttachmentId, string> = {};
  for (const item of media)
    if (!item.pending && (request.storedCaptions[item.id] ?? '') !== item.caption.trim())
      captions[item.id] = item.caption.trim();
  const changes: AttachmentChanges = {
    add,
    remove: (previous?.attachmentIds ?? []).filter((attachment) => !kept.has(attachment)),
    captions,
  };
  const repositories = getRepositories();
  await repositories.journal.saveWithAttachments(record, changes, previous ? previous.rev : null);
  const saved = (await repositories.journal.get(id)) ?? record;
  appEvents.emit('journal.saved', { entryId: id });
  if (firstReview) await repositories.progress.append(reviewEvent(profileId, saved)).catch(() => undefined);
  return saved;
}

/** Writes a new entry (capture, import, duplicate) as it is, with pictures already made. */
export async function createEntry(
  profileId: ProfileId,
  data: JournalEntryData,
  attachments: Omit<AttachmentRecord, 'ownerId' | 'ownerType' | 'profileId'>[] = [],
): Promise<JournalEntryRecord> {
  const id = newId();
  const media: MediaItem[] = attachments.map((item) => ({
    id: item.id,
    caption: item.caption ?? '',
    width: item.width,
    height: item.height,
    mime: item.mime,
    pending: { blob: item.blob, thumbnail: item.thumbnail ?? item.blob, bytes: item.bytes },
  }));
  return saveEntry({ profileId, id, data, previous: null, media, storedCaptions: {} });
}

/** Writes many imported entries at once (no pictures, no excursions: an import can hold thousands). */
export async function createEntries(profileId: ProfileId, entries: readonly JournalEntryData[]): Promise<EntryId[]> {
  const now = Date.now();
  const records: JournalEntryRecord[] = entries.map((data) => ({
    ...deriveEntry(data),
    id: newId(),
    profileId,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    deletedAt: null,
  }));
  const repositories = getRepositories();
  for (let start = 0; start < records.length; start += 1_000)
    await repositories.journal.bulkPut(records.slice(start, start + 1_000));
  for (const record of records) appEvents.emit('journal.saved', { entryId: record.id });
  return records.map((record) => record.id);
}

/** A planned copy of an entry: the plan and context, without the fills, result, review or pictures. */
export async function duplicateEntry(profileId: ProfileId, entry: JournalEntryRecord): Promise<JournalEntryRecord> {
  return createEntry(profileId, duplicateEntryData(entry, Date.now()));
}

/** Deletes an entry and its pictures. */
export async function deleteEntry(id: EntryId): Promise<void> {
  await getRepositories().journal.removeWithAttachments(id);
  appEvents.emit('journal.saved', { entryId: id });
}

/** Marks an entry reviewed or flagged without opening it (the list's quick action); its pictures stay as they are. */
export async function setReviewStatus(
  profileId: ProfileId,
  entry: JournalEntryRecord,
  status: JournalEntryRecord['review']['status'],
): Promise<JournalEntryRecord> {
  return saveEntry({
    profileId,
    id: entry.id,
    data: { ...entry, review: { ...entry.review, status } },
    previous: entry,
    media: entry.attachmentIds.map((id) => ({ id, caption: '', width: 0, height: 0, mime: '', pending: null })),
    storedCaptions: {},
  });
}
