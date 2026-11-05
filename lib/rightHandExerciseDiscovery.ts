import type { RightHandExercise } from "./rightHandExercises";

export type RightHandExerciseProgress = {
  sessions?: number;
  cleanSessions?: number;
};

export type RightHandExerciseFilter = "all" | "new" | "practiced" | "clean";

/** Search authored drill names, their coaching focus, and their playable tokens. */
export function filterRightHandExercises(
  exercises: readonly RightHandExercise[],
  query: string,
  filter: RightHandExerciseFilter,
  progress: Readonly<Record<string, RightHandExerciseProgress | undefined>> = {}
) {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return exercises.filter((exercise) => {
    const itemProgress = progress[exercise.id];
    const sessions = Number.isFinite(itemProgress?.sessions) ? Math.max(0, itemProgress?.sessions ?? 0) : 0;
    const cleanSessions = Number.isFinite(itemProgress?.cleanSessions) ? Math.max(0, itemProgress?.cleanSessions ?? 0) : 0;
    if (filter === "new" && sessions > 0) return false;
    if (filter === "practiced" && sessions === 0) return false;
    if (filter === "clean" && cleanSessions === 0) return false;
    if (!terms.length) return true;
    const searchable = `${exercise.title} ${exercise.focus} ${exercise.coaching} ${exercise.pattern.join(" ")}`.toLowerCase();
    return terms.every((term) => searchable.includes(term));
  });
}
