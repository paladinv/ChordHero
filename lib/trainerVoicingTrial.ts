export type TrainerVoicingTrialContext = {
  tuning: string;
  capo: number;
  challenge: string;
  rhythm: boolean;
  bpm: number | null;
  meter?: string;
  instrumentProfile: string;
  position: string;
  pace: number | "manual";
};

export type TrainerVoicingTrialRound = {
  drill: string;
  experimentArm?: "A" | "B";
  pace?: number | "manual";
  clarity?: Partial<TrainerVoicingTrialContext> & { setupKnown?: boolean };
  transitionResults?: Array<{ key: string; shapeKey?: string; rating: "clean" | "missed" | "needsWork" }>;
};

export function compareTrainerVoicingTrial(rounds: TrainerVoicingTrialRound[], transition: string, shapeA: string, shapeB: string, context?: TrainerVoicingTrialContext) {
  const scores = { a: [] as number[], b: [] as number[] };
  for (const round of rounds.slice(0, 100)) {
    if (!round.drill.startsWith("Voicing A/B") || round.experimentArm === "A" || round.experimentArm === "B") continue;
    if (context && (round.pace !== context.pace || round.clarity?.setupKnown !== true || round.clarity.tuning !== context.tuning || round.clarity.capo !== context.capo || round.clarity.challenge !== context.challenge || round.clarity.rhythm !== context.rhythm || round.clarity.bpm !== context.bpm || round.clarity.meter !== context.meter || round.clarity.instrumentProfile !== context.instrumentProfile || round.clarity.position !== context.position)) continue;
    for (const result of round.transitionResults ?? []) {
      if (result.key !== transition) continue;
      if (result.shapeKey === shapeA) scores.a.push(result.rating === "clean" ? 1 : 0);
      else if (result.shapeKey === shapeB) scores.b.push(result.rating === "clean" ? 1 : 0);
    }
  }
  const rate = (samples: number[]) => samples.length ? samples.reduce((sum, value) => sum + value, 0) / samples.length : null;
  return { a: { attempts: scores.a.length, cleanRate: rate(scores.a) }, b: { attempts: scores.b.length, cleanRate: rate(scores.b) }, provisional: Math.min(scores.a.length, scores.b.length) < 4 };
}
