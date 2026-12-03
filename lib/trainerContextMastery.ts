export type TrainerMasteryContext = {
  tuning: string;
  capo: number;
  challenge: string;
  rhythm: boolean;
  bpm: number | null;
  meter?: string;
  instrumentProfile: string;
  position: string;
};

export type TrainerContextTransitionRound = {
  drill?: string;
  experimentArm?: "A" | "B";
  clarity?: Partial<TrainerMasteryContext> & { setupKnown?: boolean };
  transitionResults?: Array<{ key: string; shapeKey?: string; rating: "clean" | "missed" | "needsWork" }>;
};

export type ContextTransitionRecord = { clean: number; missed: number; needsWork: number; score: number; previousScore: number };

function matchesContext(round: TrainerContextTransitionRound, context: TrainerMasteryContext) {
  const saved = round.clarity;
  return round.experimentArm !== "A" && round.experimentArm !== "B" && !round.drill?.startsWith("Voicing A/B") && saved?.setupKnown === true &&
    saved.tuning === context.tuning && saved.capo === context.capo && saved.challenge === context.challenge &&
    saved.rhythm === context.rhythm && saved.bpm === context.bpm && saved.meter === context.meter && saved.instrumentProfile === context.instrumentProfile &&
    saved.position === context.position;
}

/** Build adaptive transition records only from rated examples using this setup and its active physical shapes. */
export function buildTrainerContextTransitions(
  rounds: TrainerContextTransitionRound[],
  context: TrainerMasteryContext,
  shapeByTransition: Record<string, string>,
) {
  const matchingRounds = rounds.slice(0, 100).filter((round) => matchesContext(round, context));
  const records: Record<string, ContextTransitionRecord> = {};
  let ratedAttempts = 0;
  for (const round of [...matchingRounds].reverse()) {
    for (const result of round.transitionResults ?? []) {
      if (!result.shapeKey || result.shapeKey !== shapeByTransition[result.key]) continue;
      const current = records[result.key] ?? { clean: 0, missed: 0, needsWork: 0, score: 0.5, previousScore: 0.5 };
      const previousScore = current.score;
      const score = result.rating === "clean" ? 1 : result.rating === "needsWork" ? 0.45 : 0;
      records[result.key] = {
        clean: current.clean + (result.rating === "clean" ? 1 : 0),
        missed: current.missed + (result.rating === "missed" ? 1 : 0),
        needsWork: current.needsWork + (result.rating === "needsWork" ? 1 : 0),
        score: current.score * 0.75 + score * 0.25,
        previousScore,
      };
      ratedAttempts += 1;
    }
  }
  return { records, matchingRounds: matchingRounds.length, ratedAttempts };
}
