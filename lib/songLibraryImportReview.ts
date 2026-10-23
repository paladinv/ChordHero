import type { LibrarySong } from "./songLibrary";

export const OFFLINE_IMPORT_REVIEW_FIELDS = ["title", "artist", "source", "sourceUrl", "license", "rights", "key", "timeSignature", "bpm", "difficulty", "tags", "sections", "variations", "composition", "notes"] as const;
export type OfflineImportReviewField = typeof OFFLINE_IMPORT_REVIEW_FIELDS[number];
export type OfflineImportFieldChoice = Partial<Record<OfflineImportReviewField, "existing" | "incoming">>;

export function differingOfflineImportFields(existing: LibrarySong, incoming: LibrarySong): OfflineImportReviewField[] {
  return OFFLINE_IMPORT_REVIEW_FIELDS.filter((field) => JSON.stringify(existing[field] ?? null) !== JSON.stringify(incoming[field] ?? null));
}

/** Resolve a duplicate into a new record; never silently overwrites the existing library entry. */
export function mergeOfflineImportFields(existing: LibrarySong, incoming: LibrarySong, choices: OfflineImportFieldChoice, newId: string): LibrarySong {
  const merged = { ...existing, id: newId, origin: "imported" as const, updatedAt: new Date().toISOString() };
  for (const field of OFFLINE_IMPORT_REVIEW_FIELDS) {
    if (choices[field] === "incoming") (merged as unknown as Record<string, unknown>)[field] = incoming[field];
  }
  return merged;
}
