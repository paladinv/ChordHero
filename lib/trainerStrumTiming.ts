export type TrainerStrumTimingResult = {
  bpm: number;
  beatIntervalMs: number;
  expectedBeats: number;
  detectedBeats: number;
  missedBeats: number[];
  extraOnsets: number;
  offsetsMs: number[];
  meanAbsoluteErrorMs: number | null;
  meanSignedOffsetMs: number | null;
  consistencyScore: number | null;
};

/** Compare local mic onset times to a fixed beat grid; this does not assess chord quality. */
export function analyzeTrainerStrumTiming(onsetsMs: readonly number[], bpm: number, beatCount = 8): TrainerStrumTimingResult {
  const safeBpm = Number.isFinite(bpm) ? Math.max(40, Math.min(180, Math.round(bpm))) : 60;
  const safeBeatCount = Number.isFinite(beatCount) ? Math.max(1, Math.min(32, Math.round(beatCount))) : 8;
  const beatIntervalMs = 60_000 / safeBpm;
  const toleranceMs = beatIntervalMs * 0.48;
  const onsets = onsetsMs.filter((time) => Number.isFinite(time) && time >= 0).slice(0, 128).sort((a, b) => a - b);
  const used = new Set<number>();
  const offsetsMs: number[] = [];
  const missedBeats: number[] = [];

  for (let beat = 0; beat < safeBeatCount; beat += 1) {
    const target = beat * beatIntervalMs;
    let nearestIndex = -1;
    let nearestDistance = toleranceMs + 1;
    for (let index = 0; index < onsets.length; index += 1) {
      if (used.has(index)) continue;
      const distance = Math.abs(onsets[index] - target);
      if (distance < nearestDistance) { nearestDistance = distance; nearestIndex = index; }
    }
    if (nearestIndex < 0 || nearestDistance > toleranceMs) missedBeats.push(beat + 1);
    else { used.add(nearestIndex); offsetsMs.push(Math.round(onsets[nearestIndex] - target)); }
  }

  const meanAbsoluteErrorMs = offsetsMs.length ? Math.round(offsetsMs.reduce((sum, offset) => sum + Math.abs(offset), 0) / offsetsMs.length) : null;
  const meanSignedOffsetMs = offsetsMs.length ? Math.round(offsetsMs.reduce((sum, offset) => sum + offset, 0) / offsetsMs.length) : null;
  const consistencyScore = meanAbsoluteErrorMs === null ? null : Math.max(0, Math.round(100 - meanAbsoluteErrorMs / (toleranceMs || 1) * 100));
  return {
    bpm: safeBpm,
    beatIntervalMs,
    expectedBeats: safeBeatCount,
    detectedBeats: offsetsMs.length,
    missedBeats,
    extraOnsets: onsets.length - used.size,
    offsetsMs,
    meanAbsoluteErrorMs,
    meanSignedOffsetMs,
    consistencyScore,
  };
}
