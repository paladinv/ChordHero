const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export type AcousticChordCheck = { status: "no-signal" | "match" | "partial" | "mismatch"; detected: number[]; matched: number[]; missing: number[]; extra: number[]; confidence: number };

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

export function expectedChordMidi(frets: readonly number[], tuning: readonly string[], capo = 0) {
  if (frets.length !== tuning.length || frets.length < 4 || frets.length > 7) return [];
  const openMidi = [40, 45, 50, 55, 59, 64, 71];
  const openPitches = [4, 9, 2, 7, 11, 4, 11];
  return frets.flatMap((fret, index) => {
    const pitch = NOTE_PITCH[tuning[index]];
    if (!Number.isInteger(fret) || fret < 0 || pitch === undefined) return [];
    let delta = (pitch - openPitches[index] + 12) % 12;
    if (delta > 6) delta -= 12;
    return [openMidi[index] + delta + fret + Math.max(0, Math.min(24, Math.round(capo)))];
  });
}
