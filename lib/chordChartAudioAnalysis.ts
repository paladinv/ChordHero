const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const NOTE_INDEX: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const QUALITIES = [
  { name: "major", suffix: "", intervals: [0, 4, 7] },
  { name: "minor", suffix: "m", intervals: [0, 3, 7] },
  { name: "diminished", suffix: "dim", intervals: [0, 3, 6] },
  { name: "dominant 7", suffix: "7", intervals: [0, 4, 7, 10] },
  { name: "major 7", suffix: "maj7", intervals: [0, 4, 7, 11] },
  { name: "minor 7", suffix: "m7", intervals: [0, 3, 7, 10] },
  { name: "sus 2", suffix: "sus2", intervals: [0, 2, 7] },
  { name: "sus 4", suffix: "sus4", intervals: [0, 5, 7] },
] as const;
const FFT_SIZE = 4096;
const ANALYSIS_RATE = 11_025;
export const MAX_CHART_AUDIO_SECONDS = 30;

export type ChordAudioEstimate = {
  root: string;
  quality: string;
  symbol: string;
  score: number;
  supportedTones: number;
  fromSeconds: number;
  toSeconds: number;
};

export type SpectrumChordMatch = {
  score: number;
  detectedNotes: string[];
  matchedNotes: string[];
  missingNotes: string[];
  otherNotes: string[];
};

const pitchClass = (midi: number) => ((midi % 12) + 12) % 12;
const frequencyToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);

function fft(real: Float64Array, imaginary: Float64Array) {
  const size = real.length;
  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    if (index < reversed) {
      [real[index], real[reversed]] = [real[reversed], real[index]];
      [imaginary[index], imaginary[reversed]] = [imaginary[reversed], imaginary[index]];
    }
  }
  for (let width = 2; width <= size; width <<= 1) {
    const angle = -2 * Math.PI / width;
    const stepReal = Math.cos(angle);
    const stepImaginary = Math.sin(angle);
    for (let start = 0; start < size; start += width) {
      let twiddleReal = 1;
      let twiddleImaginary = 0;
      for (let offset = 0; offset < width / 2; offset += 1) {
        const even = start + offset;
        const odd = even + width / 2;
        const oddReal = real[odd] * twiddleReal - imaginary[odd] * twiddleImaginary;
        const oddImaginary = real[odd] * twiddleImaginary + imaginary[odd] * twiddleReal;
        real[odd] = real[even] - oddReal;
        imaginary[odd] = imaginary[even] - oddImaginary;
        real[even] += oddReal;
        imaginary[even] += oddImaginary;
        const nextReal = twiddleReal * stepReal - twiddleImaginary * stepImaginary;
        twiddleImaginary = twiddleReal * stepImaginary + twiddleImaginary * stepReal;
        twiddleReal = nextReal;
      }
    }
  }
}

function spectrumFromPcm(samples: ArrayLike<number>, sampleRate: number) {
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  let squareSum = 0;
  for (let index = 0; index < FFT_SIZE; index += 1) {
    const sample = Number(samples[index]) || 0;
    squareSum += sample * sample;
    const window = 0.5 - 0.5 * Math.cos(2 * Math.PI * index / (FFT_SIZE - 1));
    real[index] = sample * window;
  }
  if (Math.sqrt(squareSum / FFT_SIZE) < 0.002) return null;
  fft(real, imaginary);
  const bins = new Float32Array(FFT_SIZE / 2);
  for (let index = 0; index < bins.length; index += 1) bins[index] = Math.hypot(real[index], imaginary[index]) / FFT_SIZE;
  return { bins, sampleRate };
}

function strengthsFromSpectrum(bins: ArrayLike<number>, sampleRate: number, fftSize: number, isDecibels: boolean) {
  const strengths = new Float64Array(12);
  const length = Math.min(bins.length, Math.floor(fftSize / 2));
  let maximum = 0;
  for (let index = 2; index < length; index += 1) {
    const raw = Number(bins[index]);
    const magnitude = isDecibels ? 10 ** (Math.max(-120, Math.min(0, raw)) / 20) : Math.max(0, raw);
    if (magnitude > maximum) maximum = magnitude;
  }
  if (!maximum) return strengths;
  const peaks: Array<{ midi: number; hz: number; strength: number }> = [];
  const minHz = 55;
  const maxHz = Math.min(1_500, sampleRate / 2);
  for (let index = Math.max(2, Math.floor(minHz * fftSize / sampleRate)); index < length - 1; index += 1) {
    const raw = Number(bins[index]);
    const magnitude = isDecibels ? 10 ** (Math.max(-120, Math.min(0, raw)) / 20) : Math.max(0, raw);
    const previousRaw = Number(bins[index - 1]);
    const nextRaw = Number(bins[index + 1]);
    const previous = isDecibels ? 10 ** (Math.max(-120, Math.min(0, previousRaw)) / 20) : Math.max(0, previousRaw);
    const next = isDecibels ? 10 ** (Math.max(-120, Math.min(0, nextRaw)) / 20) : Math.max(0, nextRaw);
    if (magnitude < maximum * 0.035 || magnitude < previous || magnitude < next) continue;
    const hz = index * sampleRate / fftSize;
    if (hz < minHz || hz > maxHz) continue;
    const midi = Math.round(frequencyToMidi(hz));
    if (midi < 33 || midi > 88 || Math.abs(frequencyToMidi(hz) - midi) > 0.48) continue;
    peaks.push({ midi, hz, strength: magnitude / maximum });
  }
  // Reduce strong upper partials that can look like extra chord notes. The
  // fundamental remains evidence; harmonics are only a weaker supplement.
  for (const peak of peaks) {
    const explainedByLowerPartial = peaks.some((lower) => {
      if (lower === peak || lower.hz >= peak.hz || lower.strength < peak.strength * 0.55) return false;
      const ratio = peak.hz / lower.hz;
      return Math.abs(ratio - Math.round(ratio)) < 0.035 && ratio >= 2 && ratio <= 6;
    });
    const contribution = peak.strength * (explainedByLowerPartial ? 0.24 : 1);
    const pc = pitchClass(peak.midi);
    strengths[pc] = Math.max(strengths[pc], contribution);
  }
  return strengths;
}

function rankChord(strengths: Float64Array) {
  const maximum = Math.max(...strengths);
  if (maximum < 0.05) return null;
  const total = strengths.reduce((sum, value) => sum + value, 0) || 1;
  let best: { root: string; quality: string; symbol: string; score: number; supportedTones: number } | null = null;
  for (let root = 0; root < 12; root += 1) {
    for (const quality of QUALITIES) {
      const tones = quality.intervals.map((interval) => pitchClass(root + interval));
      const supportedTones = tones.filter((tone) => strengths[tone] >= maximum * 0.14).length;
      const expected = tones.reduce((sum, tone) => sum + strengths[tone], 0);
      const extra = strengths.reduce((sum, value, tone) => sum + (tones.includes(tone) ? 0 : value), 0);
      const concentration = expected / total;
      const coverage = supportedTones / tones.length;
      const score = Math.round(100 * (coverage * 0.68 + concentration * 0.32) * (supportedTones >= 2 ? 1 : 0.48));
      const candidate = { root: NOTE_NAMES[root], quality: quality.name, symbol: `${NOTE_NAMES[root]}${quality.suffix}`, score, supportedTones };
      if (!best || candidate.score > best.score) best = candidate;
    }
  }
  return best;
}

export function matchTargetChordSpectrum(spectrumDb: ArrayLike<number>, sampleRate: number, fftSize: number, root: string, qualityName: string): SpectrumChordMatch {
  const strengths = strengthsFromSpectrum(spectrumDb, sampleRate, fftSize, true);
  const maximum = Math.max(...strengths);
  const rootPitch = NOTE_INDEX[root.trim().replace("♯", "#").replace("♭", "b")];
  const normalizedQuality = qualityName.toLowerCase().replace(/[\s_-]/g, "");
  const quality = QUALITIES.find((candidate) => candidate.name.replace(/\s/g, "") === normalizedQuality || candidate.suffix === qualityName);
  if (rootPitch === undefined || !quality || maximum < 0.05) return { score: 0, detectedNotes: [], matchedNotes: [], missingNotes: [], otherNotes: [] };
  const detectedPitchClasses = Array.from(strengths, (value, index) => value >= maximum * 0.18 ? index : -1).filter((pitch) => pitch >= 0);
  const detectedNotes = detectedPitchClasses.map((pitch) => NOTE_NAMES[pitch]);
  const tones = quality.intervals.map((interval) => pitchClass(rootPitch + interval));
  const matched = tones.filter((tone) => strengths[tone] >= maximum * 0.14);
  const expected = tones.reduce((sum, tone) => sum + strengths[tone], 0);
  const total = strengths.reduce((sum, value) => sum + value, 0) || 1;
  const score = Math.round(100 * (matched.length / tones.length * 0.68 + expected / total * 0.32) * (matched.length >= 2 ? 1 : 0.48));
  return {
    score,
    detectedNotes: detectedNotes.slice(0, 8),
    matchedNotes: matched.map((tone) => NOTE_NAMES[tone]),
    missingNotes: tones.filter((tone) => !matched.includes(tone)).map((tone) => NOTE_NAMES[tone]),
    otherNotes: detectedPitchClasses.filter((pitch) => !tones.includes(pitch)).slice(0, 8).map((pitch) => NOTE_NAMES[pitch]),
  };
}

export function analyzeAudioProgression(samples: ArrayLike<number>, sampleRate: number): ChordAudioEstimate[] {
  if (!Number.isFinite(sampleRate) || sampleRate < 8_000 || !samples.length || samples.length / sampleRate > MAX_CHART_AUDIO_SECONDS) return [];
  const sourcePerOutput = sampleRate / ANALYSIS_RATE;
  const downsampledLength = Math.floor(samples.length / sourcePerOutput);
  const downsampled = new Float32Array(downsampledLength);
  for (let output = 0; output < downsampledLength; output += 1) {
    const sourcePosition = output * sourcePerOutput;
    const left = Math.floor(sourcePosition);
    const right = Math.min(samples.length - 1, left + 1);
    const fraction = sourcePosition - left;
    downsampled[output] = (Number(samples[left]) || 0) * (1 - fraction) + (Number(samples[right]) || 0) * fraction;
  }
  const hop = Math.floor(ANALYSIS_RATE * 0.2);
  const frames: Array<{ candidate: NonNullable<ReturnType<typeof rankChord>>; from: number; to: number }> = [];
  for (let start = 0; start + FFT_SIZE <= downsampled.length; start += hop) {
    const frame = downsampled.subarray(start, start + FFT_SIZE);
    const spectrum = spectrumFromPcm(frame, ANALYSIS_RATE);
    if (!spectrum) continue;
    const candidate = rankChord(strengthsFromSpectrum(spectrum.bins, ANALYSIS_RATE, FFT_SIZE, false));
    if (candidate && candidate.score >= 42) frames.push({ candidate, from: start / ANALYSIS_RATE, to: (start + FFT_SIZE) / ANALYSIS_RATE });
  }
  const grouped: ChordAudioEstimate[] = [];
  for (const frame of frames) {
    const last = grouped.at(-1);
    if (last?.symbol === frame.candidate.symbol && frame.from <= last.toSeconds + 0.28) {
      last.toSeconds = Math.min(samples.length / sampleRate, frame.to);
      last.score = Math.round((last.score + frame.candidate.score) / 2);
      last.supportedTones = Math.max(last.supportedTones, frame.candidate.supportedTones);
    } else {
      grouped.push({ root: frame.candidate.root, quality: frame.candidate.quality, symbol: frame.candidate.symbol, score: frame.candidate.score, supportedTones: frame.candidate.supportedTones, fromSeconds: frame.from, toSeconds: Math.min(samples.length / sampleRate, frame.to) });
    }
  }
  return grouped.slice(0, 80);
}
