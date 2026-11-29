const NOTES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export type SongAudioDraftAnalysis = { bpm: number; key: string; keyConfidence: number; chordCandidates: string[]; repeatHints: string[]; analyzedSeconds: number };

function goertzelPower(samples: Float32Array, start: number, size: number, sampleRate: number, frequency: number): number {
  const omega = 2 * Math.PI * frequency / sampleRate;
  const coefficient = 2 * Math.cos(omega);
  let previous = 0; let beforePrevious = 0;
  for (let index = start; index < start + size; index += 1) {
    const current = samples[index] + coefficient * previous - beforePrevious;
    beforePrevious = previous; previous = current;
  }
  return Math.max(0, previous * previous + beforePrevious * beforePrevious - coefficient * previous * beforePrevious);
}

function estimateTempo(samples: Float32Array, sampleRate: number): number {
  const hop = Math.max(1, Math.round(sampleRate * 0.05));
  const count = Math.min(900, Math.floor(samples.length / hop));
  if (count < 40) return 90;
  const envelope = new Float32Array(count);
  for (let frame = 0; frame < count; frame += 1) {
    const start = frame * hop; const end = Math.min(samples.length, start + hop);
    let energy = 0;
    for (let index = start; index < end; index += 1) energy += samples[index] * samples[index];
    envelope[frame] = Math.sqrt(energy / Math.max(1, end - start));
  }
  const onset = new Float32Array(count);
  for (let index = 1; index < count; index += 1) onset[index] = Math.max(0, envelope[index] - envelope[index - 1]);
  const minLag = Math.max(1, Math.floor(60 / (200 * 0.05)));
  const maxLag = Math.min(count >> 1, Math.ceil(60 / (40 * 0.05)));
  let bestLag = 0; let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let score = 0; let left = 0; let right = 0;
    for (let index = lag; index < count; index += 1) {
      score += onset[index] * onset[index - lag];
      left += onset[index] ** 2; right += onset[index - lag] ** 2;
    }
    const normalized = score / Math.sqrt(Math.max(1e-12, left * right));
    if (normalized > bestScore) { bestScore = normalized; bestLag = lag; }
  }
  if (!bestLag || bestScore < 0.04) return 90;
  const bpm = 60 / (bestLag * 0.05);
  return Math.round(clamp(bpm > 155 ? bpm / 2 : bpm < 58 ? bpm * 2 : bpm, 40, 200));
}

/** Analyze a bounded mono PCM buffer; callers must obtain the audio from an explicit local file selection. */
export function analyzeSongAudio(samples: Float32Array, sampleRate: number): SongAudioDraftAnalysis | undefined {
  if (!(samples instanceof Float32Array) || !Number.isFinite(sampleRate) || sampleRate < 8_000 || sampleRate > 48_000 || samples.length < sampleRate * 8) return undefined;
  const maxSamples = Math.floor(sampleRate * 180);
  const limited = samples.length > maxSamples ? samples.subarray(0, maxSamples) : samples;
  const frameSize = Math.min(4096, 2 ** Math.floor(Math.log2(limited.length / 2)));
  if (frameSize < 1024) return undefined;
  const hop = Math.max(frameSize, Math.round(sampleRate * 4));
  const chroma = new Float64Array(12);
  const segmentChroma: Float64Array[] = [];
  for (let start = 0; start + frameSize <= limited.length && segmentChroma.length < 48; start += hop) {
    const bins = new Float64Array(12);
    for (let pitchClass = 0; pitchClass < 12; pitchClass += 1) {
      for (const octave of [48, 60, 72]) {
        const frequency = 440 * 2 ** ((octave + pitchClass - 69) / 12);
        if (frequency < sampleRate * 0.48) bins[pitchClass] += goertzelPower(limited, start, frameSize, sampleRate, frequency);
      }
      chroma[pitchClass] += bins[pitchClass];
    }
    segmentChroma.push(bins);
  }
  if (!segmentChroma.length) return undefined;
  const keyScores: Array<{ key: string; score: number }> = [];
  for (let root = 0; root < 12; root += 1) for (const [mode, profile] of [["", MAJOR], ["m", MINOR]] as const) {
    let score = 0;
    for (let index = 0; index < 12; index += 1) score += chroma[(root + index) % 12] * profile[index];
    keyScores.push({ key: NOTES[root] + mode, score });
  }
  keyScores.sort((a, b) => b.score - a.score);
  const topScore = keyScores[0]?.score ?? 0;
  const keyConfidence = topScore > 0 ? Math.round(clamp(100 * (topScore - (keyScores[1]?.score ?? 0)) / topScore, 0, 100)) : 0;
  const chordCandidates: string[] = []; const chordSequence: string[] = [];
  for (const bins of segmentChroma) {
    let best = { chord: "", score: -Infinity };
    const total = bins.reduce((sum, value) => sum + value, 0) || 1;
    for (let root = 0; root < 12; root += 1) for (const [suffix, third] of [["", 4], ["m", 3]] as const) {
      const score = (bins[root] + bins[(root + third) % 12] + bins[(root + 7) % 12]) / total;
      if (score > best.score) best = { chord: NOTES[root] + suffix, score };
    }
    const candidate = best.score > 0.35 ? best.chord : "?";
    if (candidate !== "?" && chordSequence.at(-1) !== candidate) chordSequence.push(candidate);
    if (candidate !== "?" && !chordCandidates.includes(candidate)) chordCandidates.push(candidate);
    if (chordCandidates.length >= 8) break;
  }
  const repeatHints: string[] = [];
  for (let size = 2; size <= 4; size += 1) {
    for (let start = 0; start + size * 2 <= chordSequence.length; start += 1) {
      const motif = chordSequence.slice(start, start + size);
      const repeatAt = chordSequence.findIndex((_, index) => index >= start + size + 1 && motif.every((chord, offset) => chordSequence[index + offset] === chord));
      if (repeatAt >= 0) {
        const label = `${motif.join(" → ")} may repeat around ${Math.round(start * 4)}s and ${Math.round(repeatAt * 4)}s`;
        if (!repeatHints.includes(label)) repeatHints.push(label);
      }
      if (repeatHints.length >= 4) break;
    }
    if (repeatHints.length >= 4) break;
  }
  return { bpm: estimateTempo(limited, sampleRate), key: keyScores[0]?.key ?? "C", keyConfidence, chordCandidates, repeatHints, analyzedSeconds: Math.round(limited.length / sampleRate) };
}

/** Convert decoded channels to bounded mono PCM without retaining a full-resolution copy. */
export function downmixAudioChannels(channels: Float32Array[], sampleRate: number, seconds: number): { samples: Float32Array; sampleRate: number } {
  const outputRate = Math.min(11_025, sampleRate);
  const sourceStride = Math.max(1, Math.ceil(sampleRate / outputRate));
  const mixChannels = channels.slice(0, 2);
  if (!mixChannels.length) return { samples: new Float32Array(), sampleRate: outputRate };
  const length = Math.min(Math.floor(Math.max(0, seconds) * sampleRate), ...mixChannels.map((channel) => channel.length));
  const output = new Float32Array(Math.floor(length / sourceStride));
  for (let outIndex = 0, sourceIndex = 0; outIndex < output.length; outIndex += 1, sourceIndex += sourceStride) {
    let value = 0;
    for (const channel of mixChannels) value += channel[sourceIndex] ?? 0;
    output[outIndex] = value / mixChannels.length;
  }
  return { samples: output, sampleRate: sampleRate / sourceStride };
}
