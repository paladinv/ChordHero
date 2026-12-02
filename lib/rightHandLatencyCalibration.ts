export type InputLatencySummary = { medianMs: number; spreadMs: number; acceptedSamples: number; usable: boolean };

/** Summarize speaker-to-mic round-trip estimates without calling them pure device latency. */
export function summarizeRightHandInputLatency(samples: readonly number[]): InputLatencySummary {
  const valid = samples.filter((sample) => Number.isFinite(sample) && sample >= 0 && sample <= 250).sort((a, b) => a - b);
  if (!valid.length) return { medianMs: 0, spreadMs: 0, acceptedSamples: 0, usable: false };
  const medianMs = Math.round(valid[Math.floor(valid.length / 2)]);
  const spreadMs = Math.round(valid.at(-1)! - valid[0]);
  return { medianMs, spreadMs, acceptedSamples: valid.length, usable: valid.length >= 5 && spreadMs <= 65 };
}
