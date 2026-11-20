export const TRAINER_METRONOME_OFFSETS = [-120, -80, -40, 0, 40, 80, 120] as const;

export type TrainerLoopbackEstimate = { medianMs: number; suggestedOffsetMs: number; samples: number };

/** Convert detected speaker-to-microphone onset deltas into a conservative, user-confirmed phase suggestion. */
export function estimateTrainerLoopback(samples: readonly number[]): TrainerLoopbackEstimate | null {
  const valid = samples.filter((value) => Number.isFinite(value) && value >= 0 && value <= 350).slice(0, 12).sort((left, right) => left - right);
  if (valid.length < 3) return null;
  const middle = Math.floor(valid.length / 2);
  const medianMs = Math.round(valid.length % 2 ? valid[middle] : (valid[middle - 1] + valid[middle]) / 2);
  const target = Math.max(-120, Math.min(120, Math.round(-medianMs / 40) * 40));
  const suggestedOffsetMs = TRAINER_METRONOME_OFFSETS.reduce((best, value) => Math.abs(value - target) < Math.abs(best - target) ? value : best, TRAINER_METRONOME_OFFSETS[0]);
  return { medianMs, suggestedOffsetMs, samples: valid.length };
}
