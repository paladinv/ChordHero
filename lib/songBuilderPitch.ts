/** Lightweight autocorrelation pitch estimate and correlation score for reviewable local transcription. */
export function estimateSongPitchWithConfidence(samples: Float32Array, sampleRate: number): { pitch: number; confidence: number } | null {
  const stride = Math.max(1, Math.floor(samples.length / 1024));
  const reduced = new Float32Array(Math.floor(samples.length / stride));
  let energy = 0;
  for (let i = 0; i < reduced.length; i += 1) {
    let total = 0;
    for (let j = 0; j < stride; j += 1) total += samples[i * stride + j] ?? 0;
    reduced[i] = total / stride;
    energy += reduced[i] * reduced[i];
  }
  if (!reduced.length || Math.sqrt(energy / reduced.length) < 0.018) return null;
  const rate = sampleRate / stride;
  const minLag = Math.max(2, Math.floor(rate / 1100));
  const maxLag = Math.min(reduced.length - 4, Math.floor(rate / 35));
  let bestLag = 0;
  let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let cross = 0;
    let left = 0;
    let right = 0;
    for (let i = 0; i < reduced.length - lag; i += 2) {
      const a = reduced[i];
      const b = reduced[i + lag];
      cross += a * b;
      left += a * a;
      right += b * b;
    }
    const score = cross / Math.sqrt(Math.max(1e-9, left * right));
    if (score > bestScore) { bestScore = score; bestLag = lag; }
  }
  if (!bestLag || bestScore < 0.74) return null;
  return { pitch: Math.round(69 + 12 * Math.log2((rate / bestLag) / 440)), confidence: Math.max(0, Math.min(1, bestScore)) };
}

export function estimateSongPitch(samples: Float32Array, sampleRate: number): number | null {
  return estimateSongPitchWithConfidence(samples, sampleRate)?.pitch ?? null;
}

/** Local spectral peak pass for suggesting several simultaneous pitches from a short clip. */
export function estimateSongPitches(samples: Float32Array, sampleRate: number, maxNotes = 6): number[] {
  const size = 2 ** Math.floor(Math.log2(samples.length));
  if (size < 1024 || !Number.isFinite(sampleRate) || sampleRate <= 0) return [];

  const real = new Float64Array(size);
  const imag = new Float64Array(size);
  let energy = 0;
  for (let index = 0; index < size; index += 1) {
    const sample = samples[index] ?? 0;
    energy += sample * sample;
    real[index] = sample * (0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (size - 1)));
  }
  if (Math.sqrt(energy / size) < 0.008) return [];

  // In-place radix-2 FFT.
  for (let i = 1, j = 0; i < size; i += 1) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imag[i], imag[j]] = [imag[j], imag[i]];
    }
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const stepReal = Math.cos(angle);
    const stepImag = Math.sin(angle);
    for (let offset = 0; offset < size; offset += length) {
      let twiddleReal = 1;
      let twiddleImag = 0;
      const half = length >> 1;
      for (let index = 0; index < half; index += 1) {
        const even = offset + index;
        const odd = even + half;
        const oddReal = real[odd] * twiddleReal - imag[odd] * twiddleImag;
        const oddImag = real[odd] * twiddleImag + imag[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imag[odd] = imag[even] - oddImag;
        real[even] += oddReal;
        imag[even] += oddImag;
        const nextReal = twiddleReal * stepReal - twiddleImag * stepImag;
        twiddleImag = twiddleReal * stepImag + twiddleImag * stepReal;
        twiddleReal = nextReal;
      }
    }
  }

  const magnitude = new Float64Array(size >> 1);
  let maximum = 0;
  for (let bin = 1; bin < magnitude.length; bin += 1) {
    const value = Math.hypot(real[bin], imag[bin]);
    magnitude[bin] = value;
    maximum = Math.max(maximum, value);
  }
  if (!maximum) return [];

  const peaks: Array<{ midi: number; frequency: number; strength: number }> = [];
  const minBin = Math.max(2, Math.floor((440 * 2 ** ((28 - 69) / 12) * size) / sampleRate));
  const maxBin = Math.min(magnitude.length - 2, Math.ceil((440 * 2 ** ((96 - 69) / 12) * size) / sampleRate));
  for (let bin = minBin; bin <= maxBin; bin += 1) {
    const strength = magnitude[bin];
    if (strength < maximum * 0.09 || strength < magnitude[bin - 1] || strength < magnitude[bin + 1]) continue;
    const left = Math.log(Math.max(1e-12, magnitude[bin - 1]));
    const center = Math.log(Math.max(1e-12, strength));
    const right = Math.log(Math.max(1e-12, magnitude[bin + 1]));
    const denominator = left - 2 * center + right;
    const adjustment = Math.abs(denominator) < 1e-9 ? 0 : Math.max(-0.5, Math.min(0.5, 0.5 * (left - right) / denominator));
    const frequency = ((bin + adjustment) * sampleRate) / size;
    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    if (midi >= 28 && midi <= 96) peaks.push({ midi, frequency, strength });
  }

  const ranked = peaks.sort((left, right) => right.strength - left.strength);
  const selected: typeof ranked = [];
  for (const peak of ranked) {
    if (selected.some((item) => Math.abs(item.midi - peak.midi) <= 1)) continue;
    const harmonic = selected.some((item) => {
      if (item.frequency >= peak.frequency) return false;
      const ratio = peak.frequency / item.frequency;
      const nearest = Math.round(ratio);
      return nearest >= 2 && nearest <= 6 && Math.abs(ratio - nearest) < 0.035 && item.strength >= peak.strength * 0.22;
    });
    if (!harmonic) selected.push(peak);
    if (selected.length >= maxNotes) break;
  }
  return selected.map((item) => item.midi).sort((left, right) => left - right);
}

export function songPitchName(midi: number): string {
  return `${["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"][((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export type AudioChordSuggestion = { chord: string; startSeconds: number; durationSeconds: number; confidence: number };
export type AudioSongAnalysis = { key: string; keyConfidence: number; meter: "3/4" | "4/4" | "6/8"; meterConfidence: number; downbeatSeconds: number; chords: AudioChordSuggestion[] };
export type AudioAnalysisFrame = { at: number; pitches: number[]; energy: number };
export type AudioReferenceSection = { title: string; kind: "verse" | "chorus" | "bridge" | "intro" | "ending"; measures: Array<{ chord: string; bpm: number }> };

/** Turns a full-song chord/tempo estimate into a reviewable, editable 4-bar arrangement outline. */
export function suggestAudioReferenceArrangement(input: { analysis: AudioSongAnalysis; durationSeconds: number; bpm: number; tempoMap?: Array<{ startSeconds: number; bpm: number }> }): AudioReferenceSection[] {
  const { analysis } = input;
  const duration = Math.max(0, Math.min(240, input.durationSeconds));
  if (duration < 2 || !analysis.chords.length) return [];
  const [, numeratorText, denominatorText] = analysis.meter.match(/^(\d+)\/(\d+)$/) ?? [];
  const numerator = Math.max(1, Number(numeratorText) || 4);
  const denominator = Math.max(1, Number(denominatorText) || 4);
  const quarterBeats = numerator * 4 / denominator;
  const tempoMap = [...(input.tempoMap ?? [])].sort((a, b) => a.startSeconds - b.startSeconds);
  const bpmAt = (seconds: number) => [...tempoMap].reverse().find((item) => item.startSeconds <= seconds)?.bpm ?? input.bpm;
  const measures: Array<{ chord: string; bpm: number }> = [];
  let cursor = Math.max(0, Math.min(analysis.downbeatSeconds, 1.5));
  while (cursor < duration && measures.length < 256) {
    const bpm = Math.max(40, Math.min(240, Math.round(bpmAt(cursor))));
    const length = quarterBeats * 60 / bpm;
    const center = cursor + length / 2;
    const chord = analysis.chords.find((item) => center >= item.startSeconds && center < item.startSeconds + item.durationSeconds)?.chord
      ?? [...analysis.chords].reverse().find((item) => item.startSeconds <= center)?.chord
      ?? analysis.chords[0].chord;
    measures.push({ chord, bpm });
    cursor += length;
  }
  const blocks = Array.from({ length: Math.ceil(measures.length / 4) }, (_, index) => measures.slice(index * 4, index * 4 + 4));
  const signatures = blocks.map((block) => block.map((item) => item.chord).join("-"));
  const counts = new Map<string, number>();
  signatures.forEach((signature) => counts.set(signature, (counts.get(signature) ?? 0) + 1));
  let verse = 0; let chorus = 0; let bridge = 0;
  return blocks.map((block, index) => {
    const repeated = (counts.get(signatures[index]) ?? 0) > 1;
    const kind: AudioReferenceSection["kind"] = repeated ? "chorus" : index === blocks.length - 1 && blocks.length > 2 ? "ending" : index > 0 && index < blocks.length - 1 && index % 3 === 2 ? "bridge" : index === 0 && block.length <= 2 ? "intro" : "verse";
    const title = kind === "chorus" ? `Chorus ${++chorus}` : kind === "bridge" ? `Bridge ${++bridge}` : kind === "ending" ? "Outro" : kind === "intro" ? "Intro" : `Verse ${++verse}`;
    return { title, kind, measures: block };
  });
}

const PITCH_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const CHORD_TEMPLATES = [
  { suffix: "", intervals: [0, 4, 7] }, { suffix: "m", intervals: [0, 3, 7] },
  { suffix: "dim", intervals: [0, 3, 6] }, { suffix: "sus2", intervals: [0, 2, 7] },
  { suffix: "sus4", intervals: [0, 5, 7] },
];

function correlation(left: number[], right: number[]) {
  const leftMean = left.reduce((sum, value) => sum + value, 0) / left.length;
  const rightMean = right.reduce((sum, value) => sum + value, 0) / right.length;
  let product = 0; let leftPower = 0; let rightPower = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index] - leftMean; const b = right[index] - rightMean;
    product += a * b; leftPower += a * a; rightPower += b * b;
  }
  return product / Math.sqrt(Math.max(1e-9, leftPower * rightPower));
}

/** Local, reviewable chord/key/meter suggestions from the same spectral frames used for transcription. */
export function analyzeSongAudio(frames: AudioAnalysisFrame[], bpm: number): AudioSongAnalysis | null {
  if (frames.length < 4 || !Number.isFinite(bpm) || bpm < 40) return null;
  const duration = frames.at(-1)!.at - frames[0].at;
  if (duration <= 0) return null;
  const chroma = Array(12).fill(0) as number[];
  for (const frame of frames) for (const pitch of frame.pitches) chroma[((pitch % 12) + 12) % 12] += Math.max(.01, frame.energy);
  const keyScores: Array<{ key: string; score: number }> = [];
  for (let root = 0; root < 12; root += 1) {
    const major = Array.from({ length: 12 }, (_, index) => MAJOR_PROFILE[(index - root + 12) % 12]);
    const minor = Array.from({ length: 12 }, (_, index) => MINOR_PROFILE[(index - root + 12) % 12]);
    keyScores.push({ key: PITCH_NAMES[root], score: correlation(chroma, major) });
    keyScores.push({ key: `${PITCH_NAMES[root]}m`, score: correlation(chroma, minor) });
  }
  keyScores.sort((left, right) => right.score - left.score);
  const keyConfidence = Math.max(0, Math.min(1, (keyScores[0].score - (keyScores[1]?.score ?? 0)) * 2.4));

  const beatSeconds = 60 / bpm;
  const windowSeconds = beatSeconds * 2;
  const chords: AudioChordSuggestion[] = [];
  const start = frames[0].at;
  for (let windowStart = start; windowStart < frames.at(-1)!.at; windowStart += windowSeconds) {
    const windowEnd = Math.min(frames.at(-1)!.at, windowStart + windowSeconds);
    const weights = Array(12).fill(0) as number[];
    for (const frame of frames) if (frame.at >= windowStart && frame.at < windowEnd) for (const pitch of frame.pitches) weights[((pitch % 12) + 12) % 12] += Math.max(.01, frame.energy);
    const total = weights.reduce((sum, value) => sum + value, 0);
    if (!total) continue;
    const scores: Array<{ chord: string; score: number }> = [];
    for (let root = 0; root < 12; root += 1) for (const template of CHORD_TEMPLATES) {
      const tones = new Set(template.intervals.map((interval) => (root + interval) % 12));
      const inChord = weights.reduce((sum, value, pitch) => sum + (tones.has(pitch) ? value : 0), 0) / total;
      const toneCoverage = [...tones].filter((pitch) => weights[pitch] > total * .025).length / tones.size;
      const rootWeight = weights[root] / total;
      scores.push({ chord: `${PITCH_NAMES[root]}${template.suffix}`, score: inChord * .68 + toneCoverage * .22 + rootWeight * .1 });
    }
    scores.sort((left, right) => right.score - left.score);
    const best = scores[0];
    if (best.score < .57) continue;
    const previous = chords.at(-1);
    const confidence = Math.max(0, Math.min(1, (best.score - .35) / .55));
    if (previous?.chord === best.chord && Math.abs(previous.startSeconds + previous.durationSeconds - windowStart) < .05) previous.durationSeconds += windowEnd - windowStart;
    else chords.push({ chord: best.chord, startSeconds: windowStart - start, durationSeconds: windowEnd - windowStart, confidence });
  }

  const flux = frames.map((frame, index) => Math.max(0, frame.energy - (frames[index - 1]?.energy ?? frame.energy)));
  const candidateOffsetCount = 24;
  let downbeatSeconds = 0; let downbeatScore = -Infinity;
  for (let offsetIndex = 0; offsetIndex < candidateOffsetCount; offsetIndex += 1) {
    const offset = beatSeconds * offsetIndex / candidateOffsetCount;
    let score = 0;
    for (let beat = 0; beat * beatSeconds + offset <= duration; beat += 1) {
      const target = start + offset + beat * beatSeconds;
      const nearest = frames.reduce((best, frame, index) => Math.abs(frame.at - target) < Math.abs(frames[best]?.at - target) ? index : best, 0);
      score += flux[nearest] * (beat % 4 === 0 ? 1.25 : beat % 2 === 0 ? 1 : .75);
    }
    if (score > downbeatScore) { downbeatScore = score; downbeatSeconds = offset; }
  }
  const beatStrength: number[] = [];
  for (let beat = 0; beat * beatSeconds + downbeatSeconds <= duration; beat += 1) {
    const target = start + downbeatSeconds + beat * beatSeconds;
    const nearest = frames.reduce((best, frame, index) => Math.abs(frame.at - target) < Math.abs(frames[best]?.at - target) ? index : best, 0);
    beatStrength.push(flux[nearest]);
  }
  let triple = 0; let quadruple = 0;
  for (let index = 0; index < beatStrength.length; index += 1) {
    triple += beatStrength[index] * (index % 3 === 0 ? 1.2 : index % 3 === 2 ? 1 : .75);
    quadruple += beatStrength[index] * (index % 4 === 0 ? 1.2 : index % 4 === 2 ? 1 : .75);
  }
  triple /= Math.max(1, beatStrength.length);
  quadruple /= Math.max(1, beatStrength.length);
  let compound = 0;
  for (const phase of [downbeatSeconds, downbeatSeconds + beatSeconds / 2]) {
    let candidate = 0;
    let pulses = 0;
    const pulseSeconds = beatSeconds / 2;
    for (let pulse = 0; phase + pulse * pulseSeconds <= duration; pulse += 1) {
      const target = start + phase + pulse * pulseSeconds;
      const nearest = frames.reduce((best, frame, index) => Math.abs(frame.at - target) < Math.abs(frames[best]?.at - target) ? index : best, 0);
      candidate += flux[nearest] * (pulse % 6 === 0 ? 1.2 : pulse % 6 === 3 ? 1 : .7);
      pulses += 1;
    }
    compound = Math.max(compound, candidate / Math.max(1, pulses));
  }
  const meterScores = [{ meter: "3/4" as const, score: triple }, { meter: "4/4" as const, score: quadruple }, { meter: "6/8" as const, score: compound }].sort((left, right) => right.score - left.score);
  const meter = meterScores[0].meter;
  const meterConfidence = Math.max(0, Math.min(1, (meterScores[0].score - meterScores[1].score) / Math.max(1e-6, meterScores[0].score) * 2.5));
  return { key: keyScores[0].key, keyConfidence, meter, meterConfidence, downbeatSeconds, chords: chords.map((item) => ({ ...item, startSeconds: Math.max(0, item.startSeconds - downbeatSeconds) })) };
}

/** Resample a decoded reference clip to a new pitch. Playback compensates the
 * shorter/longer buffer duration, so pitch changes do not move the score sync. */
export async function pitchShiftAudioBuffer(buffer: AudioBuffer, semitones: number): Promise<AudioBuffer> {
  const shift = Math.max(-12, Math.min(12, Math.round(semitones)));
  if (!shift) return buffer;
  const factor = 2 ** (shift / 12);
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const frames = Math.ceil(buffer.length / factor);
  if (buffer.duration > 600) throw new Error("Pitch shifting is limited to ten-minute clips.");
  if (frames * channels * Float32Array.BYTES_PER_ELEMENT > 120_000_000) throw new Error("Pitch-shifted audio would exceed the 120 MB processing limit. Use a shorter reference clip.");
  const offline = new OfflineAudioContext(channels, Math.max(1, frames), buffer.sampleRate);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = factor;
  source.connect(offline.destination);
  source.start(0);
  return offline.startRendering();
}

export function pitchShiftFactor(semitones: number) {
  return 2 ** (Math.max(-12, Math.min(12, Math.round(semitones))) / 12);
}

export function audioBufferToWavBlob(buffer: AudioBuffer) {
  const channels = Math.max(1, Math.min(2, buffer.numberOfChannels));
  const bytes = new ArrayBuffer(44 + buffer.length * channels * 2);
  const view = new DataView(bytes);
  const writeText = (offset: number, value: string) => [...value].forEach((character, index) => view.setUint8(offset + index, character.charCodeAt(0)));
  const dataBytes = buffer.length * channels * 2;
  writeText(0, "RIFF"); view.setUint32(4, dataBytes + 36, true); writeText(8, "WAVE"); writeText(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); writeText(36, "data"); view.setUint32(40, dataBytes, true);
  const data = Array.from({ length: channels }, (_, index) => buffer.getChannelData(index));
  for (let frame = 0; frame < buffer.length; frame += 1) for (let channel = 0; channel < channels; channel += 1) {
    const sample = Math.max(-1, Math.min(1, data[channel][frame]));
    view.setInt16(44 + (frame * channels + channel) * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  return new Blob([bytes], { type: "audio/wav" });
}
