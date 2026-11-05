export type AudioSampleBuffer = Pick<AudioBuffer, "length" | "numberOfChannels" | "getChannelData">;

const MAX_RMS_SAMPLES = 8192;
const rmsCache = new WeakMap<AudioSampleBuffer, number | null>();

export function estimateAudioBufferRms(buffer: AudioSampleBuffer): number | null {
  if (rmsCache.has(buffer)) return rmsCache.get(buffer) ?? null;

  const length = Number.isInteger(buffer.length) ? buffer.length : 0;
  const channelCount = Number.isInteger(buffer.numberOfChannels) ? Math.min(buffer.numberOfChannels, 32) : 0;
  if (length <= 0 || channelCount <= 0) {
    rmsCache.set(buffer, null);
    return null;
  }

  let squaredTotal = 0;
  let sampleCount = 0;
  const samplesPerChannel = Math.max(1, Math.floor(MAX_RMS_SAMPLES / channelCount));
  const stride = Math.max(1, Math.ceil(length / samplesPerChannel));

  try {
    for (let channel = 0; channel < channelCount; channel++) {
      const data = buffer.getChannelData(channel);
      const limit = Math.min(length, data.length);
      for (let index = 0; index < limit && sampleCount < MAX_RMS_SAMPLES; index += stride) {
        const sample = data[index];
        if (!Number.isFinite(sample)) continue;
        squaredTotal += sample * sample;
        sampleCount++;
      }
    }
  } catch {
    rmsCache.set(buffer, null);
    return null;
  }

  const rms = sampleCount > 0 ? Math.sqrt(squaredTotal / sampleCount) : null;
  const safeRms = rms !== null && Number.isFinite(rms) ? rms : null;
  rmsCache.set(buffer, safeRms);
  return safeRms;
}

export function audioSampleCompensationGains(buffers: readonly AudioSampleBuffer[]): number[] {
  const levels = buffers.map(estimateAudioBufferRms);
  const audible = levels.filter((level): level is number => level !== null && level > 0).sort((a, b) => a - b);
  if (!audible.length) return buffers.map(() => 1);

  const middle = Math.floor(audible.length / 2);
  const target = audible.length % 2 ? audible[middle] : (audible[middle - 1] + audible[middle]) / 2;
  return levels.map(level => {
    if (level === null || level <= 0) return 1;
    return Math.max(0.5, Math.min(2, Math.sqrt(target / level)));
  });
}
