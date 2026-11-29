export type VoiceLeadingShape = { frets: readonly number[]; effort?: number; shapeId?: string };
export type VoiceLeadingPath = { candidateIndexes: number[]; transitionCosts: number[]; totalCost: number };

/** Finds a low-motion path through small candidate sets. This is a ranking aid, not a fingering guarantee. */
export function optimizeVoicingSequence(candidateSetsInput: readonly (readonly VoiceLeadingShape[])[]): VoiceLeadingPath | null {
  const candidateSets = candidateSetsInput.slice(0, 32).map((set) => set.slice(0, 8));
  if (!candidateSets.length || candidateSets.some((set) => !set.length)) return null;
  const shapeCost = (shape: VoiceLeadingShape) => Math.max(0, Math.min(100, Number(shape.effort) || 0)) * 0.18;
  const moveCost = (from: VoiceLeadingShape, to: VoiceLeadingShape) => {
    const strings = Math.min(7, Math.max(from.frets.length, to.frets.length));
    let moved = 0;
    let held = 0;
    for (let string = 0; string < strings; string += 1) {
      const left = from.frets[string] ?? -1;
      const right = to.frets[string] ?? -1;
      if (left === right) { if (left > 0) held += 1; continue; }
      moved += left < 0 || right < 0 ? 3 : left === 0 || right === 0 ? 2 : Math.abs(left - right);
    }
    return moved * 2.5 - Math.min(held, 4) * 0.7;
  };
  const costs: number[][] = candidateSets.map((set) => Array(set.length).fill(Infinity));
  const previous: number[][] = candidateSets.map((set) => Array(set.length).fill(-1));
  candidateSets[0].forEach((shape, index) => { costs[0][index] = shapeCost(shape); });
  for (let chord = 1; chord < candidateSets.length; chord += 1) {
    candidateSets[chord].forEach((shape, index) => {
      let bestCost = Infinity;
      let bestPrevious = -1;
      candidateSets[chord - 1].forEach((prior, priorIndex) => {
        const candidateCost = costs[chord - 1][priorIndex] + moveCost(prior, shape) + shapeCost(shape);
        if (candidateCost < bestCost) { bestCost = candidateCost; bestPrevious = priorIndex; }
      });
      costs[chord][index] = bestCost;
      previous[chord][index] = bestPrevious;
    });
  }
  const lastCosts = costs.at(-1)!;
  let current = lastCosts.indexOf(Math.min(...lastCosts));
  const candidateIndexes = Array(candidateSets.length).fill(0);
  for (let chord = candidateSets.length - 1; chord >= 0; chord -= 1) {
    candidateIndexes[chord] = current;
    current = chord > 0 ? previous[chord][current] : -1;
  }
  const transitionCosts = candidateIndexes.map((index, chord) => chord === 0 ? shapeCost(candidateSets[chord][index]) : moveCost(candidateSets[chord - 1][candidateIndexes[chord - 1]], candidateSets[chord][index]));
  return { candidateIndexes, transitionCosts, totalCost: Math.round(Math.min(...lastCosts) * 10) / 10 };
}
