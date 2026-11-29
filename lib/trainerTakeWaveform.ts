export type TrainerWaveformSummary = { bars: number[]; onsetSeconds: number[]; durationSeconds: number };

/** Extracts a display envelope and coarse attack times from decoded local audio samples. */
export function summarizeTrainerWaveform(samples: Float32Array, sampleRate: number, maxBars = 160): TrainerWaveformSummary | null {
  if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0) return null;
  const barCount = Math.max(24, Math.min(240, Math.floor(maxBars)));
  const durationSeconds = samples.length / sampleRate;
  const bars = Array.from({ length: barCount }, (_, index) => {
    const start = Math.floor(index * samples.length / barCount);
    const end = Math.max(start + 1, Math.floor((index + 1) * samples.length / barCount));
    let energy = 0;
    for (let cursor = start; cursor < Math.min(samples.length, end); cursor += 1) energy += samples[cursor] * samples[cursor];
    return Math.round(Math.sqrt(energy / Math.max(1, Math.min(samples.length, end) - start)) * 1000) / 10;
  });
  const frameSize = Math.max(1, Math.floor(sampleRate * 0.02));
  const frameRms: number[] = [];
  for (let start = 0; start < samples.length; start += frameSize) {
    const end = Math.min(samples.length, start + frameSize);
    let energy = 0;
    for (let cursor = start; cursor < end; cursor += 1) energy += samples[cursor] * samples[cursor];
    frameRms.push(Math.sqrt(energy / Math.max(1, end - start)));
  }
  const sorted = [...frameRms].sort((left, right) => left - right);
  const noiseFloor = sorted[Math.floor(sorted.length * 0.35)] ?? 0;
  const threshold = Math.max(0.012, noiseFloor * 2.6);
  const onsetSeconds: number[] = [];
  let lastOnset = -Infinity;
  for (let index = 1; index < frameRms.length - 1; index += 1) {
    const previous = frameRms[index - 1];
    const current = frameRms[index];
    if (current >= threshold && current > previous * 1.22 && current >= frameRms[index + 1] * 0.82 && index * 0.02 - lastOnset >= 0.09) {
      lastOnset = index * 0.02;
      onsetSeconds.push(Math.round(lastOnset * 1000) / 1000);
    }
  }
  return { bars, onsetSeconds, durationSeconds };
}

export function compareTrainerOnsetsToBeatGrid(onsets: readonly number[], bpm: number, phaseSeconds = 0) {
  const safeBpm = Math.max(40, Math.min(180, Number.isFinite(bpm) ? bpm : 60));
  const beatSeconds = 60 / safeBpm;
  const phase = Math.max(0, Math.min(beatSeconds, Number.isFinite(phaseSeconds) ? phaseSeconds : 0));
  const offsets = onsets.filter(Number.isFinite).map((time) => {
    const nearestBeat = Math.round((time - phase) / beatSeconds) * beatSeconds + phase;
    return time - nearestBeat;
  }).filter((offset) => Math.abs(offset) <= 0.22);
  const meanAbsoluteOffsetMs = offsets.length ? Math.round(offsets.reduce((sum, value) => sum + Math.abs(value), 0) / offsets.length * 1000) : null;
  return { matchedAttacks: offsets.length, meanAbsoluteOffsetMs, beatSeconds, phaseSeconds: phase };
}
