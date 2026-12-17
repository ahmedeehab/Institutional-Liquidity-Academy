/**
 * Identifier aliases.
 *
 * Every id is a string; the aliases document intent and keep signatures readable.
 * - User-created records use UUID v4 values from `crypto.randomUUID()`, so records can sync later without collisions.
 * - Authored content uses stable kebab-case ids that never change once published (slugs may change, ids may not).
 */

/** UUID v4, e.g. "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90". */
export type Uuid = string;

/** Stable kebab-case id of an authored content item, e.g. "engineered-equal-highs". */
export type ContentId = string;

/** Hex digest used as a content-addressed cache key. */
export type HexHash = string;

// ---- Authored content --------------------------------------------------------

export type ConceptId = ContentId;
export type TrackId = ContentId;
export type ModuleId = ContentId;
export type LessonId = ContentId;
export type SectionId = ContentId;
export type RecipeId = ContentId;
export type QuestionId = ContentId;
export type QuestionTemplateId = ContentId;
export type QuizId = ContentId;
export type DrillId = ContentId;
export type AssessmentId = ContentId;
export type TermId = ContentId;
export type PlaybookTemplateId = ContentId;
export type AchievementId = ContentId;
export type ExampleSlotId = ContentId;
/** Rulebook rule path, e.g. "classification.sweep". */
export type RuleId = string;

// ---- Cards and decks (system ids are content ids, user ids are UUIDs) -------

export type CardId = string;
export type DeckId = string;

// ---- User records --------------------------------------------------------------

export type ProfileId = Uuid;
export type EntryId = Uuid;
export type AttachmentId = Uuid;
export type PlaybookId = Uuid;
export type PlaybookVersionId = Uuid;
export type SimSessionId = Uuid;
export type OrderId = Uuid;
export type FillId = Uuid;
export type PositionId = Uuid;
export type TradeId = Uuid;
export type DatasetId = Uuid;
export type DrawingId = Uuid;
export type WorkspaceId = Uuid;
export type AttemptId = Uuid;
export type NoteId = Uuid;
export type BookmarkId = Uuid;

// ---- Market and engine ids ----------------------------------------------------

/** Instrument symbol, e.g. "EURUSD", "NQ", "XAUUSD". */
export type InstrumentSymbol = string;
/** Instrument profile used to scale scenarios, e.g. "fx-major". */
export type InstrumentProfileId = string;
/** Session profile id, e.g. "ny-clock-default". */
export type SessionProfileId = string;
/** Annotation id; unique within one analysis result or scenario bundle. */
export type AnnotationId = string;
