const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export type AcousticChordCheck = { status: "no-signal" | "match" | "partial" | "mismatch"; detected: number[]; matched: number[]; missing: number[]; extra: number[]; confidence: number };
export type AcousticTextureCheck = { rms: number; zeroCrossingRate: number; spectralFlatness: number; possibleBroadbandNoise: boolean };

/** Broad transient texture only; it deliberately cannot distinguish fret buzz from room/pick noise. */
export function analyzeAcousticTexture(samples: ArrayLike<number>, magnitudesDb: ArrayLike<number>, sampleRate: number): AcousticTextureCheck {
  if (samples.length < 128 || magnitudesDb.length < 16 || !Number.isFinite(sampleRate) || sampleRate < 8000) return { rms: 0, zeroCrossingRate: 0, spectralFlatness: 0, possibleBroadbandNoise: false };
  let energy = 0, crossings = 0, previous = Number(samples[0]) || 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = Number(samples[index]) || 0;
    energy += value * value;
    if (index > 0 && ((value >= 0) !== (previous >= 0))) crossings += 1;
    previous = value;
  }
  const rms = Math.sqrt(energy / samples.length);
  const zeroCrossingRate = crossings / samples.length;
  const start = Math.max(1, Math.floor(70 * magnitudesDb.length * 2 / sampleRate));
  const end = Math.min(magnitudesDb.length, Math.floor(6500 * magnitudesDb.length * 2 / sampleRate));
  let logSum = 0, powerSum = 0, count = 0;
  for (let index = start; index < end; index += 1) {
    const db = Number(magnitudesDb[index]);
    if (!Number.isFinite(db) || db <= -120) continue;
    const power = Math.max(1e-12, 10 ** (Math.max(-120, Math.min(0, db)) / 10));
    logSum += Math.log(power);
    powerSum += power;
    count += 1;
  }
  const spectralFlatness = count && powerSum > 0 ? Math.exp(logSum / count) / (powerSum / count) : 0;
  return { rms, zeroCrossingRate, spectralFlatness, possibleBroadbandNoise: rms > 0.006 && zeroCrossingRate > 0.12 && spectralFlatness > 0.3 };
}

/** Converts analyser dB bins into conservative pitch-class evidence; it never records audio. */
export function analyzeChordSpectrum(magnitudesDb: ArrayLike<number>, sampleRate: number, fftSize: number, expectedMidi: readonly number[]): AcousticChordCheck {
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || !Number.isInteger(fftSize) || fftSize < 256 || magnitudesDb.length < fftSize / 2) return { status: "no-signal", detected: [], matched: [], missing: [], extra: [], confidence: 0 };
  let peakDb = -120;
  for (let i = 0; i < fftSize / 2; i += 1) peakDb = Math.max(peakDb, Number(magnitudesDb[i]) || -120);
  const expected = [...new Set(expectedMidi.filter((midi) => Number.isFinite(midi)).map((midi) => ((midi % 12) + 12) % 12))];
  if (peakDb < -78) return { status: "no-signal", detected: [], matched: [], missing: expected, extra: [], confidence: 0 };
  const floor = Math.max(-82, peakDb - 28), detected = new Set<number>();
  for (let index = 2; index < fftSize / 2 - 2; index += 1) {
    const value = Number(magnitudesDb[index]);
    if (!Number.isFinite(value) || value < floor || value < Number(magnitudesDb[index - 1]) || value <= Number(magnitudesDb[index + 1])) continue;
    const frequency = index * sampleRate / fftSize;
    if (frequency < 65 || frequency > 1400) continue;
    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    const exactFrequency = 440 * 2 ** ((midi - 69) / 12);
    if (Math.abs(12 * Math.log2(frequency / exactFrequency)) <= 0.45) detected.add(((midi % 12) + 12) % 12);
  }
  const matched = expected.filter((pitch) => detected.has(pitch));
  const missing = expected.filter((pitch) => !detected.has(pitch));
  const extra = [...detected].filter((pitch) => !expected.includes(pitch));
  const confidence = expected.length ? Math.max(0, Math.round((matched.length / expected.length) * 100 - extra.length * 10)) : 0;
  return { status: !detected.size ? "no-signal" : missing.length === 0 && extra.length === 0 ? "match" : matched.length ? "partial" : "mismatch", detected: [...detected].sort((a, b) => a - b), matched, missing, extra, confidence };
}

export const chordPitchName = (pitch: number) => SHARP_NOTES[((pitch % 12) + 12) % 12];

export function expectedChordMidi(frets: readonly number[], tuning: readonly string[], capo = 0, tuningOffsets: readonly number[] = []) {
  if (frets.length !== tuning.length || frets.length < 4 || frets.length > 7) return [];
  const openMidi = frets.length === 7 ? [35, 40, 45, 50, 55, 59, 64] : [40, 45, 50, 55, 59, 64].slice(-frets.length);
  const openPitches = openMidi.map((midi) => midi % 12);
  return frets.flatMap((fret, index) => {
    const pitch = NOTE_PITCH[tuning[index]];
    if (!Number.isInteger(fret) || fret < 0 || pitch === undefined) return [];
    let delta = (pitch - openPitches[index] + 12) % 12;
    if (delta > 6) delta -= 12;
    const offset = Number.isInteger(tuningOffsets[index]) ? Math.max(-24, Math.min(24, tuningOffsets[index])) : 0;
    return [openMidi[index] + delta + fret + offset + Math.max(0, Math.min(24, Math.round(capo)))];
  });
}
