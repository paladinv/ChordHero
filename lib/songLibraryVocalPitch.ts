const NOTE_NAMES = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

export type VocalPitchEstimate = { midi: number; note: string; frequencyHz: number; confidence: number };

export function estimateVocalPitch(samples: Float32Array, sampleRate: number): VocalPitchEstimate | undefined {
  if (samples.length < 512 || !Number.isFinite(sampleRate) || sampleRate < 8_000) return undefined;
  let mean = 0;
  for (const sample of samples) mean += sample;
  mean /= samples.length;
  let energy = 0;
  for (const sample of samples) energy += (sample - mean) ** 2;
  if (Math.sqrt(energy / samples.length) < 0.008) return undefined;
  const minLag = Math.max(2, Math.floor(sampleRate / 1_000));
  const maxLag = Math.min(Math.floor(samples.length / 2), Math.ceil(sampleRate / 75));
  let bestLag = 0; let best = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let correlation = 0; let leftEnergy = 0; let rightEnergy = 0;
    for (let index = 0; index < samples.length - lag; index += 1) {
      const left = samples[index] - mean; const right = samples[index + lag] - mean;
      correlation += left * right; leftEnergy += left * left; rightEnergy += right * right;
    }
    const score = correlation / Math.sqrt(Math.max(1e-12, leftEnergy * rightEnergy));
    if (score > best) { best = score; bestLag = lag; }
  }
  if (!bestLag || best < 0.35) return undefined;
  const frequencyHz = sampleRate / bestLag;
  const midi = Math.round(69 + 12 * Math.log2(frequencyHz / 440));
  const note = `${NOTE_NAMES[(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}`;
  return { midi, note, frequencyHz: Math.round(frequencyHz * 10) / 10, confidence: Math.min(100, Math.round(best * 100)) };
}

export function parseVocalTargetNotes(value: string): number[] {
  const names: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  return value.trim().split(/[\s,;]+/).slice(0, 128).flatMap((token) => {
    const match = token.match(/^([A-G](?:#|b)?)(-?\d)$/i);
    if (!match) return [];
    const pitchClass = names[match[1][0].toUpperCase() + match[1].slice(1)];
    return pitchClass === undefined ? [] : [(Number(match[2]) + 1) * 12 + pitchClass];
  });
}

export function centsFromTarget(actualMidi: number, targetMidi: number): number {
  return Math.round((actualMidi - targetMidi) * 100);
}
