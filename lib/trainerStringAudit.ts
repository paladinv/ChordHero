export function trainerNoteToMidi(note: string) {
  const match = /^([A-G])([#b♯♭]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const accidental = match[2] === "#" || match[2] === "♯" ? 1 : match[2] === "b" || match[2] === "♭" ? -1 : 0;
  const midi = (Number(match[3]) + 1) * 12 + base[match[1]] + accidental;
  return midi >= 0 && midi <= 127 ? midi : null;
}

export function trainerMidiToNote(midi: number) {
  const names = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
  const rounded = Math.round(midi);
  return `${names[(rounded % 12 + 12) % 12]}${Math.floor(rounded / 12) - 1}`;
}

/** Coarse single-note estimate from a short, user-triggered FFT snapshot. */
export function estimateTrainerStringPitch(dbBins: Float32Array, sampleRate: number, fftSize: number, expectedMidi: number) {
  if (!dbBins.length || !Number.isFinite(sampleRate) || sampleRate <= 0 || !Number.isFinite(fftSize) || fftSize <= 0) return null;
  const level = (frequency: number) => {
    const bin = Math.round(frequency * fftSize / sampleRate);
    return Math.max(dbBins[bin - 1] ?? -120, dbBins[bin] ?? -120, dbBins[bin + 1] ?? -120);
  };
  const score = (midi: number) => {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const fundamental = level(frequency);
    const second = level(frequency * 2);
    const third = level(frequency * 3);
    return Math.max(-120, fundamental) + Math.max(-120, second) * 0.22 + Math.max(-120, third) * 0.1;
  };
  const candidates = Array.from({ length: 53 }, (_, index) => index + 36);
  const best = candidates.map((midi) => ({ midi, score: score(midi) })).sort((left, right) => right.score - left.score)[0];
  const targetScore = score(expectedMidi);
  const targetLevel = level(440 * 2 ** ((expectedMidi - 69) / 12));
  if (!best || targetLevel < -88 || best.score < -190) return { status: "quiet" as const, expectedMidi, detectedMidi: null, targetDb: Math.round(targetLevel) };
  const octaveTolerance = Math.abs(best.midi - expectedMidi) <= 12;
  const targetDominant = targetScore >= best.score - 7;
  return {
    status: best.midi % 12 === expectedMidi % 12 && (octaveTolerance || targetDominant) ? "target" as const : "different" as const,
    expectedMidi,
    detectedMidi: best.midi,
    targetDb: Math.round(targetLevel),
  };
}
