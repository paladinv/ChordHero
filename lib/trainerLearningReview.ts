export type ExperimentArm = "off" | "A" | "B";
export const TRAINER_EXPERIMENT_ARM_KEY = "chord-hero.trainer.experiment-arm.v1";

type HistoryReviewRound = {
  id: string; drill: string; song: string; note: string; pace: number | "manual"; sequence: string[];
  skippedIndices?: number[]; experimentArm?: "A" | "B";
  ratings: { clean: number; needsWork: number; missed: number };
};

export function buildTrainerHistoryView<T extends HistoryReviewRound>(rounds: T[], search: string, drill: string, result: "all" | "clean" | "flagged" | "incomplete") {
  const query = search.trim().toLowerCase();
  const filtered = rounds.filter((round) => {
    const rated = round.ratings.clean + round.ratings.needsWork + round.ratings.missed;
    const outcome = round.skippedIndices?.length || rated < round.sequence.length ? "incomplete" : round.ratings.missed > 0 || round.ratings.needsWork > 0 ? "flagged" : "clean";
    const matches = !query || [round.drill, round.song, round.note, round.pace === "manual" ? "manual" : `${round.pace}s`, ...round.sequence, ...round.sequence.slice(0, -1).map((name, index) => `${name} → ${round.sequence[index + 1]}`)].some((field) => field.toLowerCase().includes(query));
    return matches && (drill === "all" || round.drill === drill) && (result === "all" || outcome === result);
  });
  return { filtered, drills: Array.from(new Set(rounds.map((round) => round.drill))).slice(0, 20), routine: rounds.filter((round) => !round.experimentArm) };
}

type ExperimentRound = {
  id: string;
  experimentArm?: "A" | "B";
  shapeIds?: string[];
  sequence: string[];
  pace: number | "manual";
  ratedCoverage?: number;
  ratings: { clean: number; missed: number; needsWork: number };
  clarity?: {
    tuning: string; capo: number; challenge: string; rhythm: boolean; bpm: number | null;
    instrumentProfile?: string; position?: string; assistance: string; warmUp: boolean; adaptive: boolean;
    preview: boolean; landing: boolean; diagram: string; diagramVisibility: string;
  };
  setupSnapshot?: { strum?: string; level?: number; drill?: string; progression?: string; family?: string; genre?: string; randomKey?: boolean };
};

const FACTORS = ["pace", "preview", "landing", "diagram", "visibility", "strumming"] as const;
type Factor = typeof FACTORS[number];

function factorValues(round: ExperimentRound): Record<Factor, string> {
  const clarity = round.clarity!;
  return {
    pace: round.pace === "manual" ? "manual pace" : `${round.pace}s pace`,
    preview: clarity.preview ? "preview on" : "preview off",
    landing: clarity.landing ? "placement checkpoint on" : "placement checkpoint off",
    diagram: clarity.diagram,
    visibility: clarity.diagramVisibility,
    strumming: round.setupSnapshot?.strum ?? "unknown strumming"
  };
}

function fixedContext(round: ExperimentRound) {
  const clarity = round.clarity!;
  return JSON.stringify([
    round.shapeIds?.join("|"), round.sequence.join("|"), clarity.tuning, clarity.capo, clarity.challenge,
    clarity.rhythm, clarity.bpm, clarity.instrumentProfile ?? "unknown", clarity.position ?? "unknown",
    clarity.assistance, clarity.warmUp, clarity.adaptive,
    round.setupSnapshot?.level ?? null, round.setupSnapshot?.drill ?? "unknown", round.setupSnapshot?.progression ?? "unknown",
    round.setupSnapshot?.family ?? "unknown", round.setupSnapshot?.genre ?? "unknown", round.setupSnapshot?.randomKey ?? false
  ]);
}

function ratedCount(round: ExperimentRound) {
  return round.ratings.clean + round.ratings.missed + round.ratings.needsWork;
}

function eligible(round: ExperimentRound) {
  const total = ratedCount(round);
  const coverage = round.ratedCoverage ?? (round.sequence.length ? total / round.sequence.length * 100 : 0);
  return Boolean(round.experimentArm && !round.clarity?.adaptive && round.clarity && round.shapeIds?.length === round.sequence.length && round.sequence.length >= 2 && total > 0 && coverage >= 80);
}

function average(rounds: ExperimentRound[]) {
  const sample = rounds.slice(0, 3);
  const rated = sample.reduce((sum, round) => sum + ratedCount(round), 0);
  const clean = sample.reduce((sum, round) => sum + round.ratings.clean, 0);
  return { rated, clean, rate: rated ? clean / rated : 0, rounds: sample.length };
}

export function readTrainerExperimentArm(storage: { getItem(key: string): string | null }) {
  try {
    const value = storage.getItem(TRAINER_EXPERIMENT_ARM_KEY);
    return value === "A" || value === "B" ? value : "off" as const;
  } catch {
    return "off" as const;
  }
}

export function matchedExperimentRoute<T>(rounds: Array<{ experimentArm?: "A" | "B"; sequence: string[]; shapeIds?: string[] }>, arm: "A" | "B", resolveShape: (id: string) => T | null | undefined): T[] | null {
  const source = rounds.find((round) => round.experimentArm && round.experimentArm !== arm && round.shapeIds?.length === round.sequence.length && round.sequence.length >= 2);
  if (!source?.shapeIds) return null;
  const route = source.shapeIds.flatMap((id) => { const chord = resolveShape(id); return chord ? [chord] : []; });
  return route.length === source.sequence.length ? route : null;
}

export function compareTrainerExperimentArms(rounds: ExperimentRound[]) {
  const candidates = rounds.slice(0, 100).filter(eligible);
  for (const a of candidates.filter((round) => round.experimentArm === "A")) {
    for (const b of candidates.filter((round) => round.experimentArm === "B")) {
      if (fixedContext(a) !== fixedContext(b)) continue;
      const aValues = factorValues(a);
      const bValues = factorValues(b);
      const differences = FACTORS.filter((factor) => aValues[factor] !== bValues[factor]);
      if (differences.length !== 1) continue;
      const factor = differences[0];
      const base = fixedContext(a);
      const aSignature = JSON.stringify(aValues);
      const bSignature = JSON.stringify(bValues);
      const aRounds = candidates.filter((round) => round.experimentArm === "A" && fixedContext(round) === base && JSON.stringify(factorValues(round)) === aSignature);
      const bRounds = candidates.filter((round) => round.experimentArm === "B" && fixedContext(round) === base && JSON.stringify(factorValues(round)) === bSignature);
      const aResult = average(aRounds);
      const bResult = average(bRounds);
      const factorNames: Record<Factor, string> = { pace: "tempo", preview: "route preview", landing: "placement checkpoint", diagram: "diagram detail", visibility: "diagram visibility", strumming: "strumming prompt" };
      return {
        factor: factorNames[factor], aLabel: aValues[factor], bLabel: bValues[factor],
        aRate: aResult.rate, bRate: bResult.rate, aRated: aResult.rated, bRated: bResult.rated,
        aRounds: aResult.rounds, bRounds: bResult.rounds,
        difference: Math.round((bResult.rate - aResult.rate) * 100)
      };
    }
  }
  return null;
}
