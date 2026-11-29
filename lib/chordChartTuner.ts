const PITCH_CLASS: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
export const TUNER_NOTE_NAMES = ["C", "C♯/D♭", "D", "D♯/E♭", "E", "F", "F♯/G♭", "G", "G♯/A♭", "A", "A♯/B♭", "B"] as const;

export type PitchEstimate = { hz: number; midi: number; note: string; centsFromTarget: number | null; confidence: number };

export function notePitchClass(note: string) {
  const normalized = note.trim().replace(/♯/g, "#").replace(/♭/g, "b");
  return PITCH_CLASS[(normalized[0]?.toUpperCase() ?? "") + normalized.slice(1)] ?? null;
}

export function nearestMidiForPitchClass(pitchClass: number, referenceMidi: number) {
  const target = ((Math.round(pitchClass) % 12) + 12) % 12;
  let best = Math.round(referenceMidi);
  let distance = Infinity;
  for (let midi = Math.max(24, Math.floor(referenceMidi) - 18); midi <= Math.min(96, Math.ceil(referenceMidi) + 18); midi += 1) {
    if (midi % 12 !== target) continue;
    const candidateDistance = Math.abs(midi - referenceMidi);
    if (candidateDistance < distance) { best = midi; distance = candidateDistance; }
  }
  return best;
}

/** Estimates one plucked string from a bounded monophonic time-domain window. */
export function estimateMonophonicPitch(samples: ArrayLike<number>, sampleRate: number, targetNote?: string, referenceMidi = 60, referenceA4Hz = 440, minConfidence = 0.62): PitchEstimate | null {
  if (!Number.isFinite(sampleRate) || sampleRate < 4_000 || samples.length < 512) return null;
  const calibratedA4 = Number.isFinite(referenceA4Hz) ? Math.max(430, Math.min(450, referenceA4Hz)) : 440;
  const confidenceThreshold = Number.isFinite(minConfidence) ? Math.max(0.5, Math.min(0.95, minConfidence)) : 0.62;
  let energy = 0;
  for (let index = 0; index < samples.length; index += 1) {
    const value = Number(samples[index]) || 0;
    energy += value * value;
  }
  const rms = Math.sqrt(energy / samples.length);
  if (rms < 0.003) return null;

  const expectedHz = targetNote && notePitchClass(targetNote) !== null
    ? calibratedA4 * Math.pow(2, (nearestMidiForPitchClass(notePitchClass(targetNote)!, referenceMidi) - 69) / 12)
    : null;
  const minHz = expectedHz ? Math.max(45, expectedHz * 0.72) : 45;
  const maxHz = expectedHz ? Math.min(1_200, expectedHz * 1.4) : 1_000;
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(Math.floor(sampleRate / minHz), Math.floor(samples.length / 2));
  let bestLag = 0;
  let bestCorrelation = 0;
  let priorCorrelation = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let dot = 0;
    let leftEnergy = 0;
    let rightEnergy = 0;
    for (let index = 0; index < samples.length - lag; index += 1) {
      const left = Number(samples[index]) || 0;
      const right = Number(samples[index + lag]) || 0;
      dot += left * right;
      leftEnergy += left * left;
      rightEnergy += right * right;
    }
    const correlation = dot / (Math.sqrt(leftEnergy * rightEnergy) || 1);
    if (correlation > bestCorrelation && correlation >= priorCorrelation) { bestCorrelation = correlation; bestLag = lag; }
    priorCorrelation = correlation;
  }
  if (!bestLag || bestCorrelation < confidenceThreshold) return null;
  const hz = sampleRate / bestLag;
  const midi = 69 + 12 * Math.log2(hz / calibratedA4);
  const roundedMidi = Math.round(midi);
  const pitchClass = ((roundedMidi % 12) + 12) % 12;
  const targetPitchClass = targetNote ? notePitchClass(targetNote) : null;
  const centsFromTarget = targetPitchClass === null ? null : (midi - nearestMidiForPitchClass(targetPitchClass, referenceMidi)) * 100;
  return { hz, midi, note: TUNER_NOTE_NAMES[pitchClass], centsFromTarget, confidence: Math.round(Math.max(0, Math.min(1, bestCorrelation)) * 100) };
}
