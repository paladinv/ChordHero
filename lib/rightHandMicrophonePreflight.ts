export type RightHandMicrophonePreflightMetrics = {
  rms: number;
  /** RMS of the short ambient check; no performance audio is retained. */
  noiseRms: number;
  peak: number;
  clippingRatio: number;
  sampleCount: number;
};

export type RightHandMicrophoneReadiness = "ready" | "too-quiet" | "noisy" | "clipping" | "no-signal";

export type RightHandMicrophonePreflight = RightHandMicrophonePreflightMetrics & {
  readiness: RightHandMicrophoneReadiness;
  guidance: string;
};

/** Advisory setup thresholds; post-record diagnostics remain authoritative for takes. */
export const RIGHT_HAND_MIC_PREFLIGHT_QUIET_RMS = 0.008;
export const RIGHT_HAND_MIC_PREFLIGHT_NOISE_RMS = 0.035;

/** Measure a temporary microphone sample. This intentionally accepts samples, not a Blob. */
export function measureRightHandMicrophoneSample(samples: readonly number[]): RightHandMicrophonePreflightMetrics {
  const finite = samples.filter((value) => Number.isFinite(value)).map((value) => Math.max(-1, Math.min(1, value)));
  if (!finite.length) return { rms: 0, noiseRms: 0, peak: 0, clippingRatio: 0, sampleCount: 0 };
  const squared = finite.reduce((sum, value) => sum + value * value, 0);
  const peak = finite.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  const clipped = finite.filter((value) => Math.abs(value) >= 0.985).length;
  return {
    rms: Math.sqrt(squared / finite.length),
    noiseRms: Math.sqrt(squared / finite.length),
    peak,
    clippingRatio: clipped / finite.length,
    sampleCount: finite.length,
  };
}

/**
 * Give setup guidance only. These thresholds are for input readiness, never for take scoring.
 * A preflight sample is deliberately discarded by the recording coach after this function runs.
 */
export function assessRightHandMicrophonePreflight(metrics: RightHandMicrophonePreflightMetrics): RightHandMicrophonePreflight {
  if (!metrics.sampleCount || metrics.peak < 0.002) return { ...metrics, readiness: "no-signal", guidance: "No microphone signal detected. Check the selected input and browser permission, then try again." };
  if (metrics.clippingRatio >= 0.01 || metrics.peak >= 0.985) return { ...metrics, readiness: "clipping", guidance: "Input is clipping. Lower the microphone or interface gain, then check again." };
  if (metrics.noiseRms < RIGHT_HAND_MIC_PREFLIGHT_QUIET_RMS) return { ...metrics, readiness: "too-quiet", guidance: "Signal is very quiet. Move the microphone closer or reduce input suppression before recording." };
  if (metrics.noiseRms > RIGHT_HAND_MIC_PREFLIGHT_NOISE_RMS) return { ...metrics, readiness: "noisy", guidance: "Ambient input is high before a take. Reduce room noise or input gain, then check again." };
  return { ...metrics, readiness: "ready", guidance: "Microphone level looks usable. This test was discarded; it is not part of your score." };
}

export function inspectRightHandMicrophoneSamples(samples: readonly number[]): RightHandMicrophonePreflight {
  return assessRightHandMicrophonePreflight(measureRightHandMicrophoneSample(samples));
}
