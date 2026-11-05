export type ReliablePaceRound = {
  id: string;
  date: string;
  pace: number | "manual";
  sequence: string[];
  shapeIds?: string[];
  experimentArm?: "A" | "B";
  ratedCoverage?: number;
  ratings: { clean: number; missed: number; needsWork: number };
  clarity?: {
    shapeSignature?: string;
    tuning?: string;
    capo?: number;
    challenge?: string;
    rhythm?: boolean;
    bpm?: number | null;
    assistance?: string;
    diagram?: string;
    diagramVisibility?: string;
    preview?: boolean;
    landing?: boolean;
    warmUp?: boolean;
    adaptive?: boolean;
    instrumentProfile?: string;
    position?: string;
    setupKnown?: boolean;
  };
  setupSnapshot?: {
    drill?: string; strum?: string; orientation?: string; neckLock?: string;
    progression?: string; family?: string; genre?: string; randomKey?: boolean; songId?: string;
  };
};

export type ReliablePace = { pace: number; accuracy: number; rounds: number; route: string };

/**
 * Finds the quickest interval (lower seconds per change) with at least three
 * fully rated rounds on the same physical route and setup, at 80%+ clean.
 * Experimental, manual-tempo, and legacy/unknown-setup rounds are excluded.
 */
export function findReliableTrainerPace(rounds: ReliablePaceRound[], minimumRounds = 3, minimumCleanRate = 0.8): ReliablePace | null {
  const bySetup = new Map<string, ReliablePaceRound[]>();
  for (const round of rounds.slice(0, 100)) {
    if (round.experimentArm || round.pace === "manual" || !Number.isFinite(round.pace) || round.sequence.length < 2) continue;
    if (round.shapeIds?.length !== round.sequence.length || round.shapeIds.some((id) => !id)) continue;
    if (round.clarity?.setupKnown !== true || !round.setupSnapshot) continue;
    const rated = round.ratings.clean + round.ratings.missed + round.ratings.needsWork;
    if (rated !== round.sequence.length || (round.ratedCoverage !== undefined && round.ratedCoverage < 100)) continue;
    const clarity = round.clarity;
    const key = JSON.stringify([
      round.shapeIds,
      clarity.shapeSignature ?? "",
      clarity.tuning ?? "unknown",
      clarity.capo ?? null,
      clarity.challenge ?? "unknown",
      clarity.rhythm ?? null,
      clarity.bpm ?? null,
      clarity.assistance ?? "unknown",
      clarity.diagram ?? "unknown",
      clarity.diagramVisibility ?? "unknown",
      clarity.preview ?? null,
      clarity.landing ?? null,
      clarity.warmUp ?? null,
      clarity.adaptive ?? null,
      clarity.instrumentProfile ?? "unknown",
      clarity.position ?? "unknown",
      round.setupSnapshot.drill ?? "unknown",
      round.setupSnapshot.strum ?? "unknown",
      round.setupSnapshot.orientation ?? "unknown",
      round.setupSnapshot.neckLock ?? "unknown",
      round.setupSnapshot.progression ?? "unknown",
      round.setupSnapshot.family ?? "unknown",
      round.setupSnapshot.genre ?? "unknown",
      round.setupSnapshot.randomKey ?? null,
      round.setupSnapshot.songId ?? "unknown"
    ]);
    bySetup.set(key, [...(bySetup.get(key) ?? []), round]);
  }

  const candidates: ReliablePace[] = [];
  for (const group of bySetup.values()) {
    const byPace = new Map<number, ReliablePaceRound[]>();
    for (const round of group) {
      if (typeof round.pace !== "number") continue;
      byPace.set(round.pace, [...(byPace.get(round.pace) ?? []), round]);
    }
    for (const [pace, attempts] of byPace) {
      const recent = attempts.sort((left, right) => right.date.localeCompare(left.date)).slice(0, 5);
      if (recent.length < minimumRounds) continue;
      const clean = recent.reduce((sum, round) => sum + round.ratings.clean, 0);
      const rated = recent.reduce((sum, round) => sum + round.sequence.length, 0);
      const accuracy = rated ? clean / rated : 0;
      if (accuracy >= minimumCleanRate) {
        candidates.push({ pace, accuracy: Math.round(accuracy * 100), rounds: recent.length, route: recent[0].sequence.join(" → ") });
      }
    }
  }
  return candidates.sort((left, right) => left.pace - right.pace || right.accuracy - left.accuracy || right.rounds - left.rounds)[0] ?? null;
}
