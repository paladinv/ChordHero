/** Small bounded helpers used by local chart practice controls. */

export type TempoLadderState = { bpm: number; cleanStreak: number; cleanTarget: number; step: number; minimum: number; maximum: number };

/** Advance the optional ladder only after an explicit player mark. */
export function recordTempoLadderOutcome(state: TempoLadderState, clean: boolean): TempoLadderState {
  const minimum = Math.max(30, Math.min(240, Math.round(state.minimum) || 40));
  const maximum = Math.max(minimum, Math.min(240, Math.round(state.maximum) || 160));
  const step = Math.max(1, Math.min(20, Math.round(state.step) || 4));
  const cleanTarget = Math.max(1, Math.min(20, Math.round(state.cleanTarget) || 3));
  const bpm = Math.max(minimum, Math.min(maximum, Math.round(state.bpm) || minimum));
  if (!clean) return { ...state, bpm: Math.max(minimum, bpm - step), cleanStreak: 0, cleanTarget, step, minimum, maximum };
  const cleanStreak = Math.min(cleanTarget, Math.max(0, Math.round(state.cleanStreak) || 0) + 1);
  return cleanStreak >= cleanTarget
    ? { ...state, bpm: Math.min(maximum, bpm + step), cleanStreak: 0, cleanTarget, step, minimum, maximum }
    : { ...state, bpm, cleanStreak, cleanTarget, step, minimum, maximum };
}

/** Exact physical fingering matches, regardless of chord label or library id. */
export function findExactPlayableShapeDuplicates<T extends { id: string; chord: { name?: string; frets: readonly number[] } }>(entries: readonly T[]) {
  const groups = new Map<string, T[]>();
  entries.slice(0, 500).forEach((entry) => {
    const frets = entry.chord.frets.slice(0, 12).map((fret) => Number.isInteger(fret) ? Math.max(-1, Math.min(36, fret)) : -1);
    if (!frets.length) return;
    const fingerprint = frets.join(",");
    groups.set(fingerprint, [...(groups.get(fingerprint) ?? []), entry]);
  });
  return Array.from(groups.entries()).flatMap(([fingerprint, group]) => group.length > 1 ? [{ fingerprint, keeperId: group[0].id, entries: group }] : []).slice(0, 100);
}

/** Remove only explicitly supplied duplicate ids while preserving selected order. */
export function removeDuplicateShapeIds(selectedIds: readonly string[], groups: readonly { entries: readonly { id: string }[] }[]) {
  const removeIds = new Set(groups.flatMap((group) => group.entries.slice(1).map((entry) => entry.id)));
  return selectedIds.filter((id) => !removeIds.has(id));
}

export type CardAnnotationFields = { pivot: string; troublesome: string; substitute: string };

/** Apply shared card annotations with safe fill-only defaults and bounded text. */
export function mergeSelectedCardAnnotations(
  annotations: Record<string, CardAnnotationFields>,
  selectedIds: readonly string[],
  patch: CardAnnotationFields,
  replaceExisting = false,
  clearBlank = false,
) {
  const next = { ...annotations };
  selectedIds.slice(0, 120).forEach((id) => {
    if (!id || id.length > 120) return;
    const existing = next[id] ?? { pivot: "", troublesome: "", substitute: "" };
    const merged = { ...existing };
    (Object.keys(patch) as Array<keyof CardAnnotationFields>).forEach((key) => {
      const value = typeof patch[key] === "string" ? patch[key].trim().slice(0, 80) : "";
      if (value) { if (replaceExisting || !existing[key]) merged[key] = value; }
      else if (clearBlank) merged[key] = "";
    });
    if (Object.values(merged).some(Boolean)) next[id] = merged;
    else delete next[id];
  });
  return Object.fromEntries(Object.entries(next).slice(-120));
}

export type StringMove = { stringIndex: number; from: number; to: number; kind: "held" | "move" | "mute" | "add" };

/** Describe physical fret changes without inferring finger identity or hand motion. */
export function compareFretPositions(from: readonly number[], to: readonly number[]): StringMove[] {
  const count = Math.max(Math.min(from.length, 12), Math.min(to.length, 12));
  return Array.from({ length: count }, (_, stringIndex) => {
    const left = Number.isInteger(from[stringIndex]) ? Math.max(-1, Math.min(36, from[stringIndex])) : -1;
    const right = Number.isInteger(to[stringIndex]) ? Math.max(-1, Math.min(36, to[stringIndex])) : -1;
    const kind: StringMove["kind"] = left === right ? "held" : right < 0 ? "mute" : left < 0 ? "add" : "move";
    return { stringIndex, from: left, to: right, kind };
  });
}

export type ChartPracticeGoal = { targetBpm: number; cleanChanges: number; requiredCleanChanges: number; updatedAt: string };

export function recordChartPracticeGoalOutcome(goal: ChartPracticeGoal, clean: boolean, bpm: number, at = new Date().toISOString()): ChartPracticeGoal {
  const targetBpm = Math.max(30, Math.min(240, Math.round(Number(goal.targetBpm) || 80)));
  const requiredCleanChanges = Math.max(1, Math.min(100, Math.round(Number(goal.requiredCleanChanges) || 8)));
  const cleanChanges = clean ? Math.min(requiredCleanChanges, Math.max(0, Math.round(Number(goal.cleanChanges) || 0) + (bpm >= targetBpm ? 1 : 0))) : 0;
  return { ...goal, targetBpm, cleanChanges, requiredCleanChanges, updatedAt: at.slice(0, 40) };
}

export type RehearsalCheckpoint = {
  chartId: string;
  entryId: string;
  section: string;
  bpm: number;
  savedAt: string;
  sectionId?: string;
  repeat?: number;
  occurrenceIndex?: number;
};

export type PracticeDimensionRecord = { reps: number; hits: number; misses: number };
export type PracticeDimensionTransition = { outcome: "clean" | "needs-work" | "missed"; durationMs?: number };

/** Separate observed signals from skills the app has not actually measured. */
export function summarizePracticeSkillDimensions(
  records: readonly PracticeDimensionRecord[],
  transitions: readonly PracticeDimensionTransition[],
  comfortRatings: readonly number[],
) {
  const safeRecords = records.slice(-120);
  const reps = safeRecords.reduce((sum, item) => sum + Math.max(0, Math.min(10_000, Math.round(Number(item.reps) || 0))), 0);
  const hits = safeRecords.reduce((sum, item) => sum + Math.max(0, Math.min(10_000, Math.round(Number(item.hits) || 0))), 0);
  const misses = safeRecords.reduce((sum, item) => sum + Math.max(0, Math.min(10_000, Math.round(Number(item.misses) || 0))), 0);
  const timed = transitions.slice(-240).flatMap((item) => Number.isFinite(item.durationMs) && Number(item.durationMs) >= 0 ? [Math.max(0, Math.min(120_000, Number(item.durationMs)))] : []);
  const ratings = comfortRatings.slice(-120).filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
  return {
    explicitHitRatePercent: reps ? Math.max(0, Math.min(100, Math.round(hits / reps * 100))) : null,
    chordChecks: reps,
    misses,
    transitionAverageMs: timed.length ? Math.round(timed.reduce((sum, duration) => sum + duration, 0) / timed.length) : null,
    timedTransitions: timed.length,
    comfortAverage: ratings.length ? Math.round(ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length * 10) / 10 : null,
    comfortSamples: ratings.length,
    rhythmTimingMeasured: false as const,
    cleanFrettingMeasured: false as const,
  };
}

/** Validate a tiny local-only pointer; it never contains chart/audio content. */
export function normalizeRehearsalCheckpoint(value: unknown): RehearsalCheckpoint | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Partial<RehearsalCheckpoint>;
  if (typeof item.chartId !== "string" || !item.chartId.trim() || typeof item.entryId !== "string" || !item.entryId.trim()) return null;
  const sectionId = typeof item.sectionId === "string" ? item.sectionId.trim().slice(0, 120) : "";
  const repeat = Number.isInteger(item.repeat) ? Math.max(1, Math.min(8, Number(item.repeat))) : undefined;
  const occurrenceIndex = Number.isInteger(item.occurrenceIndex) ? Math.max(0, Math.min(511, Number(item.occurrenceIndex))) : undefined;
  return {
    chartId: item.chartId.trim().slice(0, 120),
    entryId: item.entryId.trim().slice(0, 100),
    section: typeof item.section === "string" ? item.section.trim().slice(0, 80) || "all" : "all",
    bpm: Math.max(30, Math.min(240, Math.round(Number(item.bpm) || 80))),
    savedAt: typeof item.savedAt === "string" ? item.savedAt.slice(0, 40) : "",
    ...(sectionId && repeat !== undefined && occurrenceIndex !== undefined ? { sectionId, repeat, occurrenceIndex } : {}),
  };
}

export function findRehearsalCheckpointIndex<T extends { id: string; sectionId?: string; repeat?: number; occurrenceIndex?: number }>(
  entries: readonly T[],
  checkpoint: RehearsalCheckpoint,
) {
  if (checkpoint.sectionId && checkpoint.repeat !== undefined && checkpoint.occurrenceIndex !== undefined) {
    const exactIndex = entries.findIndex((entry) => entry.id === checkpoint.entryId && entry.sectionId === checkpoint.sectionId && entry.repeat === checkpoint.repeat && entry.occurrenceIndex === checkpoint.occurrenceIndex);
    if (exactIndex >= 0) return exactIndex;
  }
  return entries.findIndex((entry) => entry.id === checkpoint.entryId);
}

export function normalizeChartPracticeGoals(value: unknown): Record<string, ChartPracticeGoal> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value as Record<string, unknown>).slice(-20).reduce<Record<string, ChartPracticeGoal>>((result, [key, raw]) => {
    if (!raw || typeof raw !== "object" || key.length > 120) return result;
    const item = raw as Partial<ChartPracticeGoal>;
    result[key] = {
      targetBpm: Math.max(30, Math.min(240, Math.round(Number(item.targetBpm) || 80))),
      cleanChanges: Math.max(0, Math.min(10000, Math.round(Number(item.cleanChanges) || 0))),
      requiredCleanChanges: Math.max(1, Math.min(100, Math.round(Number(item.requiredCleanChanges) || 8))),
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt.slice(0, 40) : "",
    };
    return result;
  }, {});
}
