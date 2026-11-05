export type TrainerPhase = "preparation" | "movement" | "landing" | "strumTiming";
export type TrainerPhaseRating = "steady" | "needsWork";
export type TrainerTimingMark = "early" | "onBeat" | "late";
export type TrainerCauseTag = "late" | "muted" | "fingerMovement" | "tensionFatigue";
export type TrainerDiagnosticTag = TrainerCauseTag | `phase:${TrainerPhase}:${TrainerPhaseRating}` | `timing:${TrainerTimingMark}`;

export const TRAINER_PHASES: Array<{ id: TrainerPhase; label: string }> = [
  { id: "preparation", label: "Prepare / release" },
  { id: "movement", label: "Finger movement" },
  { id: "landing", label: "Chord landing" },
  { id: "strumTiming", label: "Strum timing" }
];

const CAUSE_TAGS: TrainerCauseTag[] = ["late", "muted", "fingerMovement", "tensionFatigue"];
const TIMING_MARKS: TrainerTimingMark[] = ["early", "onBeat", "late"];
const PHASE_RATINGS: TrainerPhaseRating[] = ["steady", "needsWork"];

export function isTrainerDiagnosticTag(value: unknown): value is TrainerDiagnosticTag {
  if (typeof value !== "string") return false;
  if (CAUSE_TAGS.includes(value as TrainerCauseTag)) return true;
  const [, phase, rating, extra] = value.split(":");
  if (value.startsWith("phase:")) return TRAINER_PHASES.some((item) => item.id === phase) && PHASE_RATINGS.includes(rating as TrainerPhaseRating) && extra === undefined;
  return value.startsWith("timing:") && TIMING_MARKS.includes(value.slice("timing:".length) as TrainerTimingMark) && value.split(":").length === 2;
}

export function normalizeTrainerDiagnosticTags(values: unknown[]): TrainerDiagnosticTag[] {
  const causes: TrainerCauseTag[] = [];
  const phases = new Map<TrainerPhase, TrainerDiagnosticTag>();
  let timing: TrainerDiagnosticTag | null = null;
  for (const value of values) {
    if (!isTrainerDiagnosticTag(value)) continue;
    if (CAUSE_TAGS.includes(value as TrainerCauseTag)) {
      if (!causes.includes(value as TrainerCauseTag)) causes.push(value as TrainerCauseTag);
      continue;
    }
    if (value.startsWith("phase:")) phases.set(value.split(":")[1] as TrainerPhase, value);
    else if (value.startsWith("timing:")) timing = value;
  }
  return [
    ...causes.slice(0, 4),
    ...TRAINER_PHASES.flatMap(({ id }) => phases.has(id) ? [phases.get(id)!] : []),
    ...(timing ? [timing] : [])
  ];
}

export function buildFocusedTrainerSpan<T>(route: T[], index: number): T[] {
  if (!route.length || !Number.isInteger(index) || index < 0 || index >= route.length) return [];
  return route.slice(Math.max(0, index - 1), Math.min(route.length, index + 2));
}
