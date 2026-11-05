import type { LibrarySong, SongPracticeProgress } from "./songLibrary";

export type QuickSongFilter = "all" | "recent" | "due" | "ready";

export function matchesQuickSongFilter(song: LibrarySong, progress: SongPracticeProgress | undefined, recent: ReadonlySet<string>, filter: QuickSongFilter, now: number): boolean {
  if (filter === "recent") return recent.has(song.id);
  if (filter === "due") return Object.values(progress?.sectionReviews ?? {}).some(review => Date.parse(review.dueAt) <= now && song.sections.some(section => section.id === review.sectionId));
  if (filter === "ready") return (progress?.confidence ?? -1) >= 80 && song.sections.length > 0 && song.sections.every(section => (progress?.sectionMastery?.[section.id] ?? -1) >= 80);
  return true;
}
