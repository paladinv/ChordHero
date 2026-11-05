import { normalizeTrainerDiagnosticTags, TRAINER_PHASES, type TrainerDiagnosticTag, type TrainerPhase, type TrainerPhaseRating, type TrainerTimingMark } from "./trainerDiagnosticTags.ts";
export { buildFocusedTrainerSpan, isTrainerDiagnosticTag, normalizeTrainerDiagnosticTags, TRAINER_PHASES } from "./trainerDiagnosticTags.ts";
export type { TrainerCauseTag, TrainerDiagnosticTag, TrainerPhase, TrainerPhaseRating, TrainerTimingMark } from "./trainerDiagnosticTags.ts";
export type TrainerRating = "clean" | "missed" | "needsWork";

export type TrainerDiagnosticSummary = {
  phases: Array<{ id: TrainerPhase; label: string; steady: number; needsWork: number; total: number }>;
  timing: { early: number; onBeat: number; late: number; total: number };
};

export function summarizeTrainerDiagnostics(rounds: Array<{ missTags?: Record<number, string[]> }>): TrainerDiagnosticSummary {
  const phases = TRAINER_PHASES.map(({ id, label }) => ({ id, label, steady: 0, needsWork: 0, total: 0 }));
  const timing = { early: 0, onBeat: 0, late: 0, total: 0 };
  for (const round of rounds.slice(0, 100)) {
    for (const tags of Object.values(round.missTags ?? {})) {
      const normalized = normalizeTrainerDiagnosticTags(tags);
      for (const tag of normalized) {
        if (tag.startsWith("phase:")) {
          const [, phaseId, rating] = tag.split(":") as [string, TrainerPhase, TrainerPhaseRating];
          const phase = phases.find((item) => item.id === phaseId);
          if (phase) { phase.total += 1; phase[rating] += 1; }
        } else if (tag.startsWith("timing:")) {
          const mark = tag.slice("timing:".length) as TrainerTimingMark;
          if (mark === "early" || mark === "onBeat" || mark === "late") { timing[mark] += 1; timing.total += 1; }
        }
      }
    }
  }
  return { phases, timing };
}

export type CueDependenceGroup = { stage: "full" | "reduced" | "faded"; label: string; rated: number; clean: number; cleanRate: number | null };

export function summarizeTrainerCueDependence(
  trail: string,
  ratings: Record<number, TrainerRating>
): CueDependenceGroup[] {
  const latestByIndex = new Map<number, { stage: CueDependenceGroup["stage"]; revealed: boolean }>();
  for (const token of trail.split("|").slice(-80)) {
    const [rawIndex, enabled, revealState, rawStage] = token.split(":");
    const index = Number(rawIndex);
    const level = Number(rawStage);
    if (enabled !== "on" || !Number.isInteger(index) || index < 0 || !Number.isFinite(level)) continue;
    const stage = revealState === "revealed" || level < 1 ? "full" : level < 2 ? "reduced" : "faded";
    latestByIndex.set(index, { stage, revealed: revealState === "revealed" });
  }
  const groups: CueDependenceGroup[] = [
    { stage: "full", label: "Full cues", rated: 0, clean: 0, cleanRate: null },
    { stage: "reduced", label: "Some cues faded", rated: 0, clean: 0, cleanRate: null },
    { stage: "faded", label: "Current cue faded", rated: 0, clean: 0, cleanRate: null }
  ];
  latestByIndex.forEach(({ stage }, index) => {
    const rating = ratings[index];
    if (!rating) return;
    const group = groups.find((item) => item.stage === stage)!;
    group.rated += 1;
    if (rating === "clean") group.clean += 1;
  });
  groups.forEach((group) => { group.cleanRate = group.rated ? Math.round(group.clean / group.rated * 100) : null; });
  return groups;
}

export function matchingTrainerTransferBaseline<T extends { drill?: string; shapeIds?: string[]; sequence: string[]; ratings: { clean: number; missed: number; needsWork: number }; ratedCoverage?: number }>(rounds: T[], currentShapeIds: string[]) {
  const signature = [...new Set(currentShapeIds.filter(Boolean))].sort().join("|");
  if (!signature) return null;
  return rounds.find((round) => {
    if ((round.drill ?? "").startsWith("Cold transfer") || round.shapeIds?.length !== round.sequence.length || round.shapeIds.length < 2) return false;
    const roundSignature = [...new Set(round.shapeIds.filter(Boolean))].sort().join("|");
    const rated = round.ratings.clean + round.ratings.missed + round.ratings.needsWork;
    const coverage = round.ratedCoverage ?? (round.sequence.length ? rated / round.sequence.length * 100 : 0);
    return roundSignature === signature && coverage >= 80 && rated > 0;
  }) ?? null;
}
