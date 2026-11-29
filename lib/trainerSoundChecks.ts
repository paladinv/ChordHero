export type TrainerTempoDrift = {
  sampleCount: number;
  firstHalfOffsetMs: number;
  secondHalfOffsetMs: number;
  driftMsPerBeat: number;
  direction: "steady" | "rushing" | "dragging";
};

/** A positive trend means the player's attacks are landing progressively later. */
export function analyzeTrainerTempoDrift(offsetsMs: readonly number[]): TrainerTempoDrift | null {
  const offsets = offsetsMs.filter(Number.isFinite).slice(0, 64);
  if (offsets.length < 8) return null;
  const middle = Math.floor(offsets.length / 2);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const firstHalfOffsetMs = mean(offsets.slice(0, middle));
  const secondHalfOffsetMs = mean(offsets.slice(middle));
  const driftMsPerBeat = Math.round((secondHalfOffsetMs - firstHalfOffsetMs) / Math.max(1, offsets.length - middle));
  return {
    sampleCount: offsets.length,
    firstHalfOffsetMs: Math.round(firstHalfOffsetMs),
    secondHalfOffsetMs: Math.round(secondHalfOffsetMs),
    driftMsPerBeat,
    direction: driftMsPerBeat > 3 ? "dragging" : driftMsPerBeat < -3 ? "rushing" : "steady",
  };
}

export type TrainerSwingResult = {
  expectedOffbeats: number;
  detectedOffbeats: number;
  targetRatio: number;
  measuredRatio: number | null;
  meanOffsetMs: number | null;
};

/** Estimate the long:short eighth-note ratio from attacks on the offbeat. */
export function analyzeTrainerSwingFeel(onsetsMs: readonly number[], bpm: number, beatCount = 8, targetRatio = 2) {
  const safeBpm = Number.isFinite(bpm) ? Math.max(40, Math.min(180, Math.round(bpm))) : 60;
  const safeBeatCount = Number.isFinite(beatCount) ? Math.max(2, Math.min(32, Math.round(beatCount))) : 8;
  const safeTarget = Number.isFinite(targetRatio) ? Math.max(1, Math.min(3, targetRatio)) : 2;
  const beatMs = 60_000 / safeBpm;
  const expectedOffset = beatMs * safeTarget / (safeTarget + 1);
  const onsets = onsetsMs.filter((time) => Number.isFinite(time) && time >= 0).slice(0, 128).sort((a, b) => a - b);
  const used = new Set<number>();
  const offsets: number[] = [];
  for (let beat = 0; beat < safeBeatCount; beat += 1) {
    const target = beat * beatMs + expectedOffset;
    let nearestIndex = -1;
    let nearestDistance = beatMs * 0.18;
    for (let index = 0; index < onsets.length; index += 1) {
      if (used.has(index)) continue;
      const relative = onsets[index] - beat * beatMs;
      if (relative < beatMs * 0.25 || relative > beatMs * 0.88) continue;
      const distance = Math.abs(onsets[index] - target);
      if (distance < nearestDistance) { nearestDistance = distance; nearestIndex = index; }
    }
    if (nearestIndex >= 0) { used.add(nearestIndex); offsets.push(onsets[nearestIndex] - beat * beatMs); }
  }
  const measuredOffset = offsets.length ? offsets.reduce((sum, value) => sum + value, 0) / offsets.length : null;
  const enoughSamples = offsets.length >= Math.max(4, Math.ceil(safeBeatCount / 2));
  const measuredRatio = !enoughSamples || measuredOffset === null || measuredOffset <= 0 || measuredOffset >= beatMs
    ? null
    : Math.round((measuredOffset / (beatMs - measuredOffset)) * 100) / 100;
  return {
    expectedOffbeats: safeBeatCount,
    detectedOffbeats: offsets.length,
    targetRatio: safeTarget,
    measuredRatio,
    meanOffsetMs: measuredOffset === null ? null : Math.round(measuredOffset - expectedOffset),
  } satisfies TrainerSwingResult;
}

export type TrainerStringBalance = { levelsDb: number[]; medianDb: number; rangeDb: number; quietStrings: number[]; loudStrings: number[] };

/** Summarize six sequential, isolated-string RMS samples; this is not chord-string separation. */
export function analyzeTrainerStringBalance(rmsLevels: readonly number[]): TrainerStringBalance | null {
  if (rmsLevels.length !== 6 || rmsLevels.some((value) => !Number.isFinite(value) || value < 0)) return null;
  if (rmsLevels.filter((value) => value >= 0.003).length < 4) return null;
  const levelsDb = rmsLevels.map((value) => Math.round(20 * Math.log10(Math.max(0.00001, value))));
  const sorted = [...levelsDb].sort((a, b) => a - b);
  const medianDb = Math.round((sorted[2] + sorted[3]) / 2);
  return {
    levelsDb,
    medianDb,
    rangeDb: sorted[5] - sorted[0],
    quietStrings: levelsDb.flatMap((value, index) => value < medianDb - 6 ? [index + 1] : []),
    loudStrings: levelsDb.flatMap((value, index) => value > medianDb + 6 ? [index + 1] : []),
  };
}

export type TrainerDampingResult = { decayDb: number; residualDb: number; label: "muted" | "lingering" | "inconclusive" };

/** Compare chord energy before and after the player's visual mute cue, relative to room noise. */
export function analyzeTrainerDamping(activeRms: number, residualRms: number, noiseRms: number): TrainerDampingResult | null {
  if (![activeRms, residualRms, noiseRms].every((value) => Number.isFinite(value) && value >= 0) || activeRms < Math.max(noiseRms * 2.5, 0.003)) return null;
  const decayDb = Math.round(20 * Math.log10(Math.max(0.00001, activeRms) / Math.max(0.00001, residualRms)));
  const residualDb = Math.round(20 * Math.log10(Math.max(0.00001, residualRms) / Math.max(0.00001, activeRms)));
  return { decayDb, residualDb, label: residualRms <= noiseRms * 2.5 || decayDb >= 18 ? "muted" : decayDb < 8 ? "lingering" : "inconclusive" };
}
