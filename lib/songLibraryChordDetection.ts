export type ChordDetection = { chord: string; confidence: number };

const ROOTS = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];
const TEMPLATES = [
  { suffix: "", intervals: [0, 4, 7] },
  { suffix: "m", intervals: [0, 3, 7] },
  { suffix: "7", intervals: [0, 4, 7, 10] },
  { suffix: "m7", intervals: [0, 3, 7, 10] },
  { suffix: "maj7", intervals: [0, 4, 7, 11] },
  { suffix: "dim", intervals: [0, 3, 6] },
];

/** Convert analyser FFT bins into a confidence-ranked chord vocabulary estimate. */
export function detectChordFromSpectrum(spectrum: Float32Array, sampleRate: number, fftSize: number): ChordDetection | undefined {
  if (!spectrum.length || !Number.isFinite(sampleRate) || fftSize <= 0) return undefined;
  const chroma = new Float64Array(12); const binHz = sampleRate / fftSize;
  for (let bin = 1; bin < spectrum.length; bin += 1) {
    const db = spectrum[bin]; if (!Number.isFinite(db) || db < -90) continue;
    const frequency = bin * binHz; if (frequency < 65 || frequency > 1400) continue;
    const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
    const weight = Math.pow(10, db / 20);
    chroma[((midi % 12) + 12) % 12] += weight;
  }
  const maximum = Math.max(...chroma); if (maximum <= 0) return undefined;
  for (let i = 0; i < 12; i += 1) chroma[i] /= maximum;
  let best: { chord: string; score: number } | undefined; let second = 0;
  for (let root = 0; root < 12; root += 1) for (const template of TEMPLATES) {
    let score = 0; let included = new Set(template.intervals.map((interval) => (root + interval) % 12));
    for (const pitch of included) score += chroma[pitch];
    for (let pitch = 0; pitch < 12; pitch += 1) if (!included.has(pitch)) score -= chroma[pitch] * 0.42;
    if (!best || score > best.score) { second = best?.score ?? second; best = { chord: ROOTS[root] + template.suffix, score }; }
    else if (score > second) second = score;
  }
  if (!best) return undefined;
  const confidence = Math.max(0, Math.min(1, (best.score - second) / (Math.abs(best.score) + 0.5)));
  return { chord: best.chord, confidence };
}

export function sameChordQuality(left: string, right: string): boolean {
  const normalize = (chord: string) => {
    const text = chord.trim().replace(/♯/g, "#").replace(/♭/g, "b").toLowerCase();
    const match = text.match(/^([a-g](?:#|b)?)(.*)$/); if (!match) return text;
    const roots: Record<string, number> = { c: 0, "b#": 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, fb: 4, "e#": 5, f: 5, "f#": 6, gb: 6, g: 7, "g#": 8, ab: 8, a: 9, "a#": 10, bb: 10, b: 11, cb: 11 };
    const suffix = match[2].replace(/^major/, "").replace(/^minor/, "m").replace(/^maj/, "maj");
    return String(roots[match[1]] ?? match[1]) + ":" + suffix;
  };
  return normalize(left) === normalize(right);
}
