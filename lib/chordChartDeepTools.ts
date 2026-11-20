import type { ChordLibraryItem } from "./chords";

const NOTE_INDEX: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const QUALITY_INTERVALS: Record<string, number[]> = {
  major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11], minor7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 2],
  major6: [0, 4, 7, 9], minor6: [0, 3, 7, 9], major9: [0, 4, 7, 11, 14], minor9: [0, 3, 7, 10, 14],
  dominant9: [0, 4, 7, 10, 14], add11: [0, 4, 7, 17], dominant7sus4: [0, 5, 7, 10],
  diminished7: [0, 3, 6, 9], halfDiminished7: [0, 3, 6, 10],
};
const INTERVAL_LABELS: Record<number, string> = { 0: "R", 1: "♭2", 2: "2/9", 3: "♭3", 4: "3", 5: "4/11", 6: "♭5", 7: "5", 8: "♭6", 9: "6/13", 10: "♭7", 11: "7" };
const STANDARD_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const STANDARD_OPEN_PITCH = [4, 9, 2, 7, 11, 4];

export type SupportedInstrument = "guitar" | "ukulele" | "baritone-guitar" | "seven-string" | "mandolin" | "banjo" | "bass" | "five-string-bass";
export type PersonalComfortProfile = { maxFretSpan: number; maxFretPosition: number; avoidBarre: boolean; avoidPinky: boolean };
export const DEFAULT_PERSONAL_COMFORT: PersonalComfortProfile = { maxFretSpan: 7, maxFretPosition: 12, avoidBarre: false, avoidPinky: false };
export function matchesPersonalComfort(entry: Pick<ChordLibraryItem, "chord">, profile: PersonalComfortProfile) {
  const fretted = entry.chord.frets.filter((fret) => fret > 0);
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
  if (profile.avoidBarre && entry.chord.barre) return false;
  if (profile.avoidPinky && entry.chord.fingers?.includes(4)) return false;
  if (fretted.length && Math.max(...fretted) > Math.max(1, Math.min(24, profile.maxFretPosition ?? 24))) return false;
  return span <= Math.max(1, Math.min(7, profile.maxFretSpan));
}

export type FrettingEffort = { score: number; label: "easier" | "moderate" | "demanding"; fretSpan: number; highestFret: number; likelyBarre: boolean; hints: string[] };

/** Observable-shape estimate only; it does not infer hand size, pain, or exact finger assignment. */
export function estimateFrettingEffort(frets: readonly number[]): FrettingEffort {
  const fretted = frets.map((fret, string) => ({ fret, string })).filter((item) => Number.isInteger(item.fret) && item.fret > 0);
  const fretValues = fretted.map((item) => item.fret);
  const fretSpan = fretValues.length ? Math.max(...fretValues) - Math.min(...fretValues) : 0;
  const highestFret = fretValues.length ? Math.max(...fretValues) : 0;
  let longestSameFretRun = 1;
  let currentRun = 1;
  for (let index = 1; index < fretted.length; index += 1) {
    currentRun = fretted[index].string === fretted[index - 1].string + 1 && fretted[index].fret === fretted[index - 1].fret ? currentRun + 1 : 1;
    longestSameFretRun = Math.max(longestSameFretRun, currentRun);
  }
  const likelyBarre = longestSameFretRun >= 3;
  const hints = [
    ...(fretSpan >= 4 ? [`Fretted positions span ${fretSpan} frets.`] : []),
    ...(highestFret >= 9 ? [`Shape reaches fret ${highestFret}.`] : []),
    ...(likelyBarre ? ["Three or more adjacent strings share a fret; a barre may be involved."] : []),
  ];
  const score = Math.max(0, Math.min(100, Math.round(fretSpan * 13 + Math.max(0, highestFret - 4) * 2 + Math.max(0, fretted.length - 3) * 2 + (likelyBarre ? 12 : 0))));
  return { score, label: score < 25 ? "easier" : score < 55 ? "moderate" : "demanding", fretSpan, highestFret, likelyBarre, hints };
}
/** Conservative fingering flags. Results are prompts for human review, never validation verdicts. */
export function fingeringReviewHints(entry: Pick<ChordLibraryItem, "chord">) {
  const fretted = entry.chord.frets.map((fret, string) => ({ fret, finger: entry.chord.fingers?.[string] ?? null })).filter((item) => item.fret > 0);
  const soundingCount = entry.chord.frets.filter((fret) => fret >= 0).length;
  const hints: string[] = [];
  const assigned = new Map<number, Set<number>>();
  fretted.forEach(({ finger, fret }) => { if (finger) assigned.set(finger, new Set([...(assigned.get(finger) ?? []), fret])); });
  if ([...assigned.values()].some((positions) => positions.size > 1) && !entry.chord.barre) hints.push("One finger is assigned to multiple frets without a marked barre; confirm the fingering.");
  if (fretted.length && Math.max(...fretted.map((item) => item.fret)) - Math.min(...fretted.map((item) => item.fret)) >= 5) hints.push("The marked frets span five or more frets; check that the stretch is intentional.");
  if (soundingCount < 3) hints.push("Fewer than three strings sound; confirm this partial voicing is intentional.");
  hints.push(...estimateFrettingEffort(entry.chord.frets).hints);
  return hints;
}
export type StrumDirection = "down" | "up" | "alternate";
export type PreviewArticulation = "ring" | "short" | "muted";
export type SyntheticTone = "triangle" | "sine" | "sawtooth" | "pluck";
/** Approximate amplitude normalization so denser voicings do not gain energy just from more oscillators. */
export function matchedVoicingNoteGain(noteCount: number, basePeakGain = 0.055) {
  const count = Math.max(0, Math.min(12, Math.floor(Number.isFinite(noteCount) ? noteCount : 0)));
  if (!count) return 0;
  const base = Math.max(0.001, Math.min(0.08, Number.isFinite(basePeakGain) ? basePeakGain : 0.055));
  return Math.max(base * 0.25, Math.min(base, base / Math.sqrt(count)));
}
export type AudioPreviewSettings = { direction: StrumDirection; articulation: PreviewArticulation; tone: SyntheticTone };
export const DEFAULT_AUDIO_PREVIEW_SETTINGS: AudioPreviewSettings = { direction: "down", articulation: "ring", tone: "triangle" };
export const INSTRUMENT_TUNINGS: Record<SupportedInstrument, { label: string; notes: string[]; midi: number[] }> = {
  guitar: { label: "Guitar · standard E A D G B E", notes: ["E", "A", "D", "G", "B", "E"], midi: [40, 45, 50, 55, 59, 64] },
  ukulele: { label: "Ukulele · re-entrant G C E A", notes: ["G", "C", "E", "A"], midi: [67, 60, 64, 69] },
  "baritone-guitar": { label: "Baritone guitar · B E A D F# B", notes: ["B", "E", "A", "D", "F#", "B"], midi: [35, 40, 45, 50, 54, 59] },
  "seven-string": { label: "Seven-string guitar · B E A D G B E", notes: ["B", "E", "A", "D", "G", "B", "E"], midi: [35, 40, 45, 50, 55, 59, 64] },
  mandolin: { label: "Mandolin · G D A E", notes: ["G", "D", "A", "E"], midi: [55, 62, 69, 76] },
  banjo: { label: "Five-string banjo · G D G B D", notes: ["G", "D", "G", "B", "D"], midi: [67, 50, 55, 59, 62] },
  bass: { label: "Four-string bass · E A D G", notes: ["E", "A", "D", "G"], midi: [28, 33, 38, 43] },
  "five-string-bass": { label: "Five-string bass · B E A D G", notes: ["B", "E", "A", "D", "G"], midi: [23, 28, 33, 38, 43] },
};

export type VoicingStringMode = "mute" | "open" | "fretted" | "any";
export type VoicingRegister = "any" | "low" | "middle" | "high";
export type VoicingGenerationConstraints = {
  tuningNotes?: readonly string[];
  globalCapo?: number;
  capoByString?: readonly number[];
  bassPitchClass?: number | null;
  register?: VoicingRegister;
  maxFretSpan?: number;
  maxFretPosition?: number;
  maxSearchLeaves?: number;
  targetTopPitchClass?: number | null;
  avoidLikelyBarre?: boolean;
  stringModes?: readonly VoicingStringMode[];
  /** Optional validated interval formula for user-defined chord qualities. */
  formulaIntervals?: readonly number[];
};

export type GeneratedVoicing = {
  frets: number[];
  midi: Array<number | null>;
  notes: string[];
  intervals: string[];
  baseFret: number;
  score: number;
  bass: string;
  topNote: string;
  effort: number;
  likelyBarre: boolean;
  coverage: string[];
};

export const CHORD_FAMILY_QUALITIES = Object.keys(QUALITY_INTERVALS);

const normalizedPitch = (value: number) => ((value % 12) + 12) % 12;
/** Generate a short, bounded Karplus–Strong-style buffer; this is procedural audio, not a recording. */
export function generateSyntheticPluckSamples(sampleRate: number, midi: number, durationSeconds = 0.42) {
  const rate = Math.max(8000, Math.min(96000, Math.floor(Number.isFinite(sampleRate) ? sampleRate : 44100)));
  const duration = Math.max(0.05, Math.min(0.5, Number.isFinite(durationSeconds) ? durationSeconds : 0.42));
  const length = Math.max(128, Math.min(22_050, Math.floor(rate * duration)));
  const samples = new Float32Array(length);
  const frequency = 440 * 2 ** ((Math.max(24, Math.min(96, midi)) - 69) / 12);
  const delay = Math.max(2, Math.min(length - 1, Math.floor(rate / frequency)));
  let seed = ((Math.floor(midi) * 2654435761) >>> 0) || 1;
  for (let index = 0; index < delay; index += 1) { seed = (1664525 * seed + 1013904223) >>> 0; samples[index] = (seed / 0xffffffff - 0.5) * 0.8; }
  for (let index = delay; index < length; index += 1) samples[index] = ((samples[index - delay] + samples[index - delay + 1]) * 0.5) * 0.996;
  return samples;
}
export const intervalsForQuality = (quality: string) => QUALITY_INTERVALS[quality] ?? [0, 4, 7];

const signedPitchDelta = (value: number) => {
  const normalized = normalizedPitch(value);
  return normalized > 6 ? normalized - 12 : normalized;
};

/** Objective shape facts for a compact, optional "why this voicing" explanation. */
export function explainVoicingChoice(entry: Pick<ChordLibraryItem, "position" | "difficultyTags" | "chord">, pitchStatus: "match" | "partial" | "mismatch") {
  const frets = entry.chord.frets;
  const sounding = frets.filter((fret) => fret >= 0);
  const fretted = frets.filter((fret) => fret > 0);
  const open = frets.filter((fret) => fret === 0).length;
  const muted = frets.length - sounding.length;
  const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
  const reasons = [entry.position.toLowerCase().includes("open") ? `Open-position shape with ${open} open string${open === 1 ? "" : "s"}.` : `Position: ${entry.position}.`];
  if (entry.chord.barre) reasons.push(`Barre at fret ${entry.chord.barre.fret}.`);
  else reasons.push("No barre is marked in the library fingering.");
  if (fretted.length) reasons.push(`Fretted notes span ${span + 1} fret${span === 0 ? "" : "s"} (${Math.min(...fretted)}–${Math.max(...fretted)}).`);
  if (muted) reasons.push(`${muted} string${muted === 1 ? " is" : "s are"} muted.`);
  const tags = entry.difficultyTags.slice(0, 3);
  if (tags.length) reasons.push(`Library tags: ${tags.join(", ")}.`);
  reasons.push(pitchStatus === "match" ? "All required chord tones match the selected tuning and capo." : pitchStatus === "partial" ? "The current tuning/capo check found a partial pitch match." : "Review the pitch warning for the selected tuning/capo.");
  return reasons;
}

export type BassAnalysis = { midi: number; note: string; degree: string; isChordTone: boolean } | null;

/** Analyze the actual lowest sounding string, including alternate tuning and capo. */
export function analyzeVoicingBass(frets: readonly number[], tuning: readonly string[], root: string, quality: string, capo = 0, capoByString: readonly number[] = []): BassAnalysis {
  if (frets.length !== tuning.length || !frets.length || NOTE_INDEX[root] === undefined) return null;
  const notes = frets.flatMap((fret, index) => {
    const pitch = NOTE_INDEX[tuning[index] ?? ""];
    if (!Number.isInteger(fret) || fret < 0 || pitch === undefined) return [];
    const extraCapo = Math.max(0, Math.round(Number(capoByString[index]) || 0));
    const midi = (STANDARD_OPEN_MIDI[index] ?? 40 + index * 5) + signedPitchDelta(pitch - (STANDARD_OPEN_PITCH[index] ?? 0)) + fret + Math.max(0, Math.round(capo)) + extraCapo;
    return [{ midi, pitch: ((midi % 12) + 12) % 12 }];
  });
  if (!notes.length) return null;
  const lowest = notes.reduce((left, right) => right.midi < left.midi ? right : left);
  const interval = (lowest.pitch - ((NOTE_INDEX[root] + Math.max(0, Math.round(capo))) % 12) + 12) % 12;
  const formula = intervalsForQuality(quality).map(normalizedPitch);
  const degree = interval === 0 ? "root position" : interval === 3 || interval === 4 ? "3rd in bass" : interval === 6 || interval === 7 || interval === 8 ? "5th in bass" : interval === 9 ? "6th in bass" : interval === 10 || interval === 11 ? "7th in bass" : formula.includes(interval) ? "chord color in bass" : "non-chord bass tone";
  return { midi: lowest.midi, note: `${SHARP_NAMES[lowest.pitch]}${Math.floor(lowest.midi / 12) - 1}`, degree, isChordTone: formula.includes(interval) };
}

/** Sounding contacts from one concrete shape, bounded to the requested neck window. */
export function mapShapeContacts(frets: readonly number[], tuning: readonly string[], root: string, capo = 0, maxFret = 12) {
  if (frets.length !== tuning.length || NOTE_INDEX[root] === undefined) return [];
  const capoFret = Math.max(0, Math.round(capo));
  const rootPitch = (NOTE_INDEX[root] + capoFret) % 12;
  return frets.flatMap((fret, string) => {
    const openPitch = NOTE_INDEX[tuning[string] ?? ""];
    const physicalFret = capoFret + fret;
    if (!Number.isInteger(fret) || fret < 0 || physicalFret > Math.max(0, Math.min(12, maxFret)) || openPitch === undefined) return [];
    const pitch = normalizedPitch(openPitch + physicalFret);
    const interval = normalizedPitch(pitch - rootPitch);
    return [{ string, fret: physicalFret, note: SHARP_NAMES[pitch], interval: INTERVAL_LABELS[interval] ?? `+${interval}`, root: interval === 0 }];
  });
}

export function chartShapeEvidence(matches: boolean, partial = false) {
  return matches ? "Library · pitch match" : partial ? "Library · partial" : "Library · check notes";
}

/** Deterministic scheduling data shared by card and progression Web Audio previews. */
export function buildSyntheticStrumPlan(notes: readonly number[], settings: AudioPreviewSettings, strokeIndex = 0, spreadSeconds = 0.025) {
  const upward = settings.direction === "up" || (settings.direction === "alternate" && strokeIndex % 2 === 1);
  const ordered = upward ? [...notes].reverse() : [...notes];
  const duration = settings.tone === "pluck" ? 0.42 : settings.articulation === "ring" ? 1.35 : settings.articulation === "short" ? 0.62 : 0.28;
  const peakGain = settings.articulation === "muted" ? 0.03 : settings.tone === "pluck" ? 0.038 : 0.045;
  const filterHz = settings.tone === "sawtooth" ? 1450 : settings.tone === "sine" ? 1100 : settings.tone === "pluck" ? 2400 : 1800;
  return ordered.map((midi, index) => ({ midi, offset: index * Math.max(0, Math.min(0.12, spreadSeconds)), duration, peakGain, filterHz, oscillator: settings.tone === "pluck" ? "triangle" : settings.tone, syntheticPluck: settings.tone === "pluck" }));
}

/** Generate a small set of verified pitch-correct shapes. Work is capped by fret windows and result count. */
export function generateInstrumentVoicings(root: string, quality: string, instrument: SupportedInstrument, maxResults = 5, constraints: VoicingGenerationConstraints = {}): GeneratedVoicing[] {
  const preset = INSTRUMENT_TUNINGS[instrument];
  const rootPitch = NOTE_INDEX[root];
  if (!preset || rootPitch === undefined) return [];
  const tuningNotes = (constraints.tuningNotes?.length ? constraints.tuningNotes : preset.notes).map((note) => {
    const normalized = typeof note === "string" ? note.trim().replace("♯", "#").replace("♭", "b") : "";
    return NOTE_INDEX[normalized] === undefined ? "" : normalized;
  });
  if (tuningNotes.some((note) => !note) || tuningNotes.length < 4 || tuningNotes.length > 7) return [];
  const globalCapo = Math.max(0, Math.min(24, Math.round(Number(constraints.globalCapo) || 0)));
  const capoByString = Array.from({ length: tuningNotes.length }, (_, index) => Math.max(0, Math.min(24, Math.round(Number(constraints.capoByString?.[index]) || 0))));
  if (constraints.capoByString && constraints.capoByString.length !== tuningNotes.length) return [];
  const requestedMaxPosition = Number(constraints.maxFretPosition);
  const requestedMaxSpan = Number(constraints.maxFretSpan);
  const requestedResultLimit = Number(maxResults);
  const resultLimit = Math.max(1, Math.min(8, Math.round(Number.isFinite(requestedResultLimit) ? requestedResultLimit : 5)));
  const maxFretPosition = Math.max(1, Math.min(24, Math.round(Number.isFinite(requestedMaxPosition) ? requestedMaxPosition : 15)));
  const maxFretSpan = Math.max(0, Math.min(12, Math.round(Number.isFinite(requestedMaxSpan) ? requestedMaxSpan : 4)));
  const stringModes = Array.from({ length: tuningNotes.length }, (_, index) => ["mute", "open", "fretted", "any"].includes(String(constraints.stringModes?.[index])) ? constraints.stringModes![index] : "any") as VoicingStringMode[];
  if (constraints.stringModes && constraints.stringModes.length !== tuningNotes.length) return [];
  const bassPitchClass = constraints.bassPitchClass === null || constraints.bassPitchClass === undefined ? null : normalizedPitch(Number(constraints.bassPitchClass));
  const targetTopPitchClass = constraints.targetTopPitchClass === null || constraints.targetTopPitchClass === undefined ? null : normalizedPitch(Number(constraints.targetTopPitchClass));
  const register: VoicingRegister = ["any", "low", "middle", "high"].includes(String(constraints.register)) ? constraints.register as VoicingRegister : "any";
  const customIntervals = constraints.formulaIntervals;
  const intervals = customIntervals?.length
    ? [...new Set(customIntervals.filter((interval) => Number.isInteger(interval) && interval >= 0 && interval <= 24).map(normalizedPitch))]
    : intervalsForQuality(quality).map(normalizedPitch);
  if (intervals.length < 3 || intervals.length > 8 || !intervals.includes(0)) return [];
  const targets = new Set(intervals.map((interval) => normalizedPitch(rootPitch + interval)));
  const baseMidi = tuningNotes.map((note, index) => {
    const pitch = NOTE_INDEX[note];
    const presetMidi = tuningNotes.length === preset.notes.length ? preset.midi[index] : undefined;
    return (presetMidi ?? STANDARD_OPEN_MIDI[index] ?? 40 + index * 5) + signedPitchDelta(pitch - (presetMidi === undefined ? STANDARD_OPEN_PITCH[index] ?? 0 : NOTE_INDEX[preset.notes[index]] ?? 0));
  });
  const results: GeneratedVoicing[] = [];
  const signatures = new Set<string>();
  const windows = Array.from(new Set([0, 1, 3, 5, 7, 9, 11, 13].filter((start) => start <= maxFretPosition)));
  let leaves = 0;
  const maxLeaves = Math.max(1_000, Math.min(100_000, Math.round(Number(constraints.maxSearchLeaves) || 100_000)));
  const candidateLimit = Math.min(80, resultLimit * 8);
  for (const start of windows) {
    if (leaves >= maxLeaves) break;
    const candidates = tuningNotes.map((open, index) => {
      const pitch = NOTE_INDEX[open];
      const mode = stringModes[index];
      if (mode === "mute") return [-1];
      if (mode === "open") return [0];
      const upper = Math.min(maxFretPosition - globalCapo - capoByString[index], start === 0 ? 4 : start + 3);
      const frets = upper < Math.max(1, start) ? [] : Array.from({ length: upper - Math.max(1, start) + 1 }, (_, offset) => Math.max(1, start) + offset)
        .filter((fret) => targets.has(normalizedPitch(pitch + globalCapo + capoByString[index] + fret)));
      return mode === "fretted" ? frets.slice(0, 5) : [-1, ...frets].slice(0, 6);
    });
    if (candidates.some((items) => !items.length)) continue;
    const current = new Array<number>(tuningNotes.length).fill(-1);
    const visit = (string: number) => {
      if (leaves >= maxLeaves || results.length >= candidateLimit) return;
      if (string < current.length) {
        candidates[string].forEach((fret) => { current[string] = fret; visit(string + 1); });
        return;
      }
      leaves += 1;
      const sounding = current.flatMap((fret, index) => fret < 0 ? [] : [{ fret, index, midi: baseMidi[index] + globalCapo + capoByString[index] + fret, pitch: normalizedPitch(NOTE_INDEX[tuningNotes[index]] + globalCapo + capoByString[index] + fret), physicalFret: globalCapo + capoByString[index] + fret }]);
      if (sounding.length < Math.min(3, tuningNotes.length)) return;
      const actual = new Set(sounding.map((item) => item.pitch));
      if ([...targets].some((pitch) => !actual.has(pitch)) || [...actual].some((pitch) => !targets.has(pitch))) return;
      const fretted = sounding.filter((item) => item.fret > 0).map((item) => item.physicalFret);
      const span = fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
      if (span > maxFretSpan || sounding.some((item) => item.physicalFret > maxFretPosition)) return;
      const ordered = [...sounding].sort((a, b) => a.midi - b.midi);
      const lowest = ordered[0];
      const highest = ordered.at(-1)!;
      if (bassPitchClass !== null && lowest.pitch !== bassPitchClass) return;
      if (targetTopPitchClass !== null && highest.pitch !== targetTopPitchClass) return;
      if ((register === "low" && lowest.midi >= 60) || (register === "middle" && (lowest.midi < 60 || lowest.midi >= 72)) || (register === "high" && lowest.midi < 72)) return;
      const effort = estimateFrettingEffort(current.map((fret, index) => fret < 0 ? fret : globalCapo + capoByString[index] + fret));
      if (constraints.avoidLikelyBarre && effort.likelyBarre) return;
      const signature = current.join(",");
      if (signatures.has(signature)) return;
      signatures.add(signature);
      const bassPitch = lowest.pitch;
      const openCount = sounding.filter((item) => item.fret === 0).length;
      const mutedCount = current.filter((fret) => fret < 0).length;
      const baseFret = fretted.length ? Math.min(...fretted) : 1;
      const score = span * 5 + baseFret + mutedCount * 2 - openCount * 2 + (bassPitch === rootPitch ? -5 : 4) + Math.max(0, lowest.midi - 60) / 24 + effort.score * 0.08;
      results.push({ frets: [...current], midi: current.map((fret, index) => fret < 0 ? null : baseMidi[index] + globalCapo + capoByString[index] + fret), notes: current.map((fret, index) => fret < 0 ? "×" : SHARP_NAMES[normalizedPitch(NOTE_INDEX[tuningNotes[index]] + globalCapo + capoByString[index] + fret)]), intervals: current.map((fret, index) => fret < 0 ? "×" : INTERVAL_LABELS[normalizedPitch(NOTE_INDEX[tuningNotes[index]] + globalCapo + capoByString[index] + fret - rootPitch)]), baseFret, score, bass: SHARP_NAMES[bassPitch], topNote: SHARP_NAMES[highest.pitch], effort: effort.score, likelyBarre: effort.likelyBarre, coverage: intervals.map((interval) => INTERVAL_LABELS[interval]) });
    };
    visit(0);
  }
  return results.sort((a, b) => a.score - b.score || a.frets.join(",").localeCompare(b.frets.join(","))).slice(0, resultLimit);
}

export type VoicingCoverage = { contacts: Array<{ string: number; fret: number; label: string; emphasis: "root" | "third" | "fifth" | "seventh" | "color" }>; present: string[]; missing: string[]; summary: string };

export function analyzeVoicingCoverage(frets: readonly number[], tuning: readonly string[], root: string, quality: string, capo = 0): VoicingCoverage {
  const rootPitch = NOTE_INDEX[root];
  if (rootPitch === undefined) return { contacts: [], present: [], missing: [], summary: "Chord root is not recognized." };
  const expected = intervalsForQuality(quality).map(normalizedPitch);
  const contacts = frets.flatMap((fret, string) => {
    const open = NOTE_INDEX[tuning[string]];
    if (fret < 0 || open === undefined) return [];
    const interval = normalizedPitch(open + fret + capo - (rootPitch + capo));
    const emphasis = interval === 0 ? "root" : [3, 4].includes(interval) ? "third" : interval === 7 ? "fifth" : [10, 11].includes(interval) ? "seventh" : "color";
    return [{ string, fret, label: INTERVAL_LABELS[interval], emphasis } as const];
  });
  const presentIntervals = new Set(contacts.map((contact) => contact.label));
  const present = expected.map((interval) => INTERVAL_LABELS[interval]).filter((label) => presentIntervals.has(label));
  const missing = expected.map((interval) => INTERVAL_LABELS[interval]).filter((label) => !presentIntervals.has(label));
  const counts = contacts.reduce<Record<string, number>>((result, contact) => ({ ...result, [contact.label]: (result[contact.label] ?? 0) + 1 }), {});
  const summary = `${present.map((label) => `${label}×${counts[label]}`).join(" · ") || "No chord tones"}${missing.length ? ` · missing ${missing.join(", ")}` : " · complete formula"}`;
  return { contacts, present, missing, summary };
}

/** A concise, explicitly local diagnostic suitable for a user-initiated clipboard copy. */
export function formatLocalVoicingReviewReport(entry: ChordLibraryItem, tuning: readonly string[], capo = 0) {
  const coverage = analyzeVoicingCoverage(entry.chord.frets, tuning, entry.root, entry.quality, capo);
  const intervalNotes = new Map(intervalsForQuality(entry.quality).map((interval) => { const normalized = normalizedPitch(interval); return [INTERVAL_LABELS[normalized], SHARP_NAMES[normalizedPitch((NOTE_INDEX[entry.root] ?? 0) + capo + interval)]] as const; }));
  const counts = coverage.contacts.reduce<Record<string, { count: number; note: string }>>((result, contact) => {
    const notePitch = NOTE_INDEX[tuning[contact.string] ?? ""];
    const note = notePitch === undefined ? "?" : SHARP_NAMES[normalizedPitch(notePitch + contact.fret + capo)];
    const prior = result[contact.label];
    result[contact.label] = { count: (prior?.count ?? 0) + 1, note };
    return result;
  }, {});
  const doubled = Object.entries(counts).filter(([, value]) => value.count > 1).map(([label, value]) => `${label} (${value.note}×${value.count})`);
  const missing = coverage.missing.length ? coverage.missing.map((label) => `${label} (${intervalNotes.get(label) ?? "note unknown"})`).join(", ") : "none";
  const hints = fingeringReviewHints(entry);
  return [
    "Local chord-voicing review report — copied by user; not sent anywhere.",
    `Chord: ${entry.chord.name} (${entry.root} ${entry.quality})`,
    `Entry ID: ${entry.id}`,
    `Tuning (low to high): ${tuning.join(" ")} · capo: ${Math.max(0, Math.round(capo))}`,
    `Frets (low to high): ${entry.chord.frets.map((fret) => fret < 0 ? "x" : fret).join(" ")}`,
    `Fingers (low to high): ${(entry.chord.fingers ?? []).map((finger) => finger ?? "—").join(" ") || "not supplied"}`,
    `Pitch check missing tones: ${missing}`,
    `Pitch check doubled tones: ${doubled.join(", ") || "none"}`,
    `Heuristic fingering hints: ${hints.join(" ") || "none"}`,
    "This is a local review aid, not an authoritative error judgment."
  ].join("\n");
}

export function neckChordTones(root: string, quality: string, tuning: readonly string[], maxFret = 12, capo = 0) {
  const capoFret = Math.max(0, Math.round(capo));
  const rootPitch = NOTE_INDEX[root] === undefined ? undefined : normalizedPitch(NOTE_INDEX[root] + capoFret);
  if (rootPitch === undefined) return [];
  const expected = new Set(intervalsForQuality(quality).map(normalizedPitch));
  return tuning.flatMap((open, string) => {
    const openPitch = NOTE_INDEX[open];
    if (openPitch === undefined) return [];
    return Array.from({ length: Math.max(1, Math.min(16, maxFret)) + 1 }, (_, fret) => {
      const interval = normalizedPitch(openPitch + fret - rootPitch);
      return expected.has(interval) && fret >= capoFret ? { string, fret, note: SHARP_NAMES[normalizedPitch(openPitch + fret)], interval: INTERVAL_LABELS[interval], root: interval === 0 } : null;
    }).filter((item): item is NonNullable<typeof item> => Boolean(item));
  });
}

export function mapIdentityVoicings(entries: readonly ChordLibraryItem[], selected: ChordLibraryItem) {
  const rootPitch = NOTE_INDEX[selected.root];
  return entries.filter((entry) => NOTE_INDEX[entry.root] === rootPitch && entry.quality === selected.quality).map((entry) => {
    const fretted = entry.chord.frets.filter((fret) => fret > 0);
    const baseFret = fretted.length ? Math.min(...fretted) : 1;
    const region = entry.position.toLowerCase().includes("open") ? "Open region" : `Frets ${baseFret}–${Math.max(baseFret, ...fretted)}`;
    const form = /(?:^|\s)([CAGED])(?:-|\s?shape)/i.exec(entry.position)?.[1]?.toUpperCase();
    return { id: entry.id, name: entry.chord.name, position: entry.position, region, baseFret, form: form ? `${form}-form` : "Library voicing", selected: entry.id === selected.id };
  }).sort((a, b) => a.baseFret - b.baseFret || a.id.localeCompare(b.id)).slice(0, 12);
}

export function chordFamilyDifferential(root: string, qualities: readonly string[], baselineQuality = qualities[0] ?? "major") {
  const rootPitch = NOTE_INDEX[root];
  if (rootPitch === undefined) return [];
  const distinct = Array.from(new Set(qualities)).filter((quality) => QUALITY_INTERVALS[quality]).slice(0, 16);
  const baselineQualitySafe = distinct.includes(baselineQuality) ? baselineQuality : distinct[0] ?? "major";
  const baseline = intervalsForQuality(baselineQualitySafe).map(normalizedPitch);
  return distinct.map((quality) => {
    const intervals = intervalsForQuality(quality).map(normalizedPitch);
    const added = intervals.filter((interval) => !baseline.includes(interval)).map((interval) => INTERVAL_LABELS[interval]);
    const removed = baseline.filter((interval) => !intervals.includes(interval)).map((interval) => INTERVAL_LABELS[interval]);
    return { quality, baseline: baselineQualitySafe, formula: intervals.map((interval) => INTERVAL_LABELS[interval]), notes: intervals.map((interval) => SHARP_NAMES[normalizedPitch(rootPitch + interval)]), added, removed };
  });
}

export function explainOpenStringResonance(frets: readonly number[], tuning: readonly string[], root: string, quality: string, capo = 0) {
  const rootPitch = NOTE_INDEX[root];
  if (rootPitch === undefined) return [];
  const allowed = new Set(intervalsForQuality(quality).map((interval) => normalizedPitch(rootPitch + interval + capo)));
  return frets.flatMap((fret, string) => {
    if (fret !== 0) return [];
    const open = NOTE_INDEX[tuning[string]];
    if (open === undefined) return [];
    const sounded = normalizedPitch(open + capo);
    if (allowed.has(sounded)) return [];
    return [{ string, note: SHARP_NAMES[sounded], reason: `Open string ${string + 1} sounds ${SHARP_NAMES[sounded]}, outside the ${root} ${quality} formula. Mute it or intentionally treat it as an extension.` }];
  });
}

export type VersionSnapshot = { selectedIds: readonly string[]; practiceBpm?: number; rhythmPattern?: string; flashcards?: string; annotations?: { notes?: string }; tags?: readonly string[]; settings?: Record<string, unknown> };
export function compareChartVersions(before: VersionSnapshot, after: VersionSnapshot) {
  const beforeIds = new Set(before.selectedIds); const afterIds = new Set(after.selectedIds);
  const added = after.selectedIds.filter((id) => !beforeIds.has(id));
  const removed = before.selectedIds.filter((id) => !afterIds.has(id));
  const moved = after.selectedIds.flatMap((id, index) => beforeIds.has(id) && before.selectedIds.indexOf(id) !== index ? [{ id, from: before.selectedIds.indexOf(id) + 1, to: index + 1 }] : []).slice(0, 24);
  const settingKeys = new Set(["practiceBpm", "rhythmPattern", "flashcards", ...Object.keys(before.settings ?? {}), ...Object.keys(after.settings ?? {})]);
  const settingValue = (snapshot: VersionSnapshot, key: string) => snapshot.settings && Object.prototype.hasOwnProperty.call(snapshot.settings, key) ? snapshot.settings[key] : snapshot[key as "practiceBpm" | "rhythmPattern" | "flashcards"];
  const changedSettings = [...settingKeys].flatMap((key) => {
    const oldValue = settingValue(before, key); const newValue = settingValue(after, key);
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) return [];
    const format = (value: unknown) => value === undefined || value === null || value === "" ? "—" : typeof value === "object" ? JSON.stringify(value) : String(value);
    return [{ key, before: format(oldValue), after: format(newValue) }];
  });
  const tagAdded = (after.tags ?? []).filter((tag) => !(before.tags ?? []).includes(tag));
  const tagRemoved = (before.tags ?? []).filter((tag) => !(after.tags ?? []).includes(tag));
  const notesChanged = (before.annotations?.notes ?? "") !== (after.annotations?.notes ?? "");
  return { added, removed, moved, changedSettings, tagAdded, tagRemoved, notesChanged, unchanged: !added.length && !removed.length && !moved.length && !changedSettings.length && !tagAdded.length && !tagRemoved.length && !notesChanged };
}

type HistorySectionSnapshot = { id?: string; title?: string; chords?: readonly string[]; meter?: string; bpm?: number; repeats?: number };
export type ChartHistoryChangeSummary = ReturnType<typeof compareChartVersions> & {
  sectionsAdded: string[];
  sectionsRemoved: string[];
  sectionsChanged: string[];
  occurrenceDelta: number;
  summary: string[];
};

/** Extend the compact chart comparison with arrangement-level information so
 * history restore can show what will change before the user loads a snapshot. */
export function summarizeChartHistoryChange(before: VersionSnapshot & { arrangement?: { sections?: readonly HistorySectionSnapshot[] } }, after: VersionSnapshot & { arrangement?: { sections?: readonly HistorySectionSnapshot[] } }): ChartHistoryChangeSummary {
  const base = compareChartVersions(before, after);
  const beforeSections = (before.arrangement?.sections ?? []).slice(0, 40);
  const afterSections = (after.arrangement?.sections ?? []).slice(0, 40);
  const key = (section: HistorySectionSnapshot) => String(section.id ?? section.title ?? "section").slice(0, 80);
  const beforeByKey = new Map(beforeSections.map((section) => [key(section), section]));
  const afterByKey = new Map(afterSections.map((section) => [key(section), section]));
  const sectionsAdded = afterSections.filter((section) => !beforeByKey.has(key(section))).map((section) => key(section));
  const sectionsRemoved = beforeSections.filter((section) => !afterByKey.has(key(section))).map((section) => key(section));
  const sectionsChanged = afterSections.flatMap((section) => {
    const previous = beforeByKey.get(key(section));
    if (!previous || JSON.stringify({ chords: previous.chords ?? [], meter: previous.meter, bpm: previous.bpm, repeats: previous.repeats }) === JSON.stringify({ chords: section.chords ?? [], meter: section.meter, bpm: section.bpm, repeats: section.repeats })) return [];
    return [key(section)];
  });
  const count = (sections: readonly HistorySectionSnapshot[]) => sections.reduce((total, section) => total + (section.chords?.length ?? 0), 0);
  const occurrenceDelta = count(afterSections) - count(beforeSections);
  const summary = [
    sectionsAdded.length ? `Added sections: ${sectionsAdded.join(", ")}.` : "",
    sectionsRemoved.length ? `Removed sections: ${sectionsRemoved.join(", ")}.` : "",
    sectionsChanged.length ? `Changed sections: ${sectionsChanged.join(", ")}.` : "",
    occurrenceDelta ? `${occurrenceDelta > 0 ? "Added" : "Removed"} ${Math.abs(occurrenceDelta)} chord occurrence${Math.abs(occurrenceDelta) === 1 ? "" : "s"}.` : "",
    base.added.length ? `Added ${base.added.length} selected voicing${base.added.length === 1 ? "" : "s"}.` : "",
    base.removed.length ? `Removed ${base.removed.length} selected voicing${base.removed.length === 1 ? "" : "s"}.` : "",
    base.changedSettings.length ? `Changed ${base.changedSettings.length} setting${base.changedSettings.length === 1 ? "" : "s"}.` : "",
    base.notesChanged ? "Changed chart notes." : "",
  ].filter(Boolean);
  return { ...base, sectionsAdded, sectionsRemoved, sectionsChanged, occurrenceDelta, summary };
}

export const compareChartHistory = summarizeChartHistoryChange;

export function chordLearningNote(entry: Pick<ChordLibraryItem, "root" | "quality" | "position" | "inversion" | "practiceFocus">) {
  const intervals = intervalsForQuality(entry.quality).map((interval) => INTERVAL_LABELS[normalizedPitch(interval)]).join("–");
  const inversion = entry.inversion === "inverted" ? "Listen for the non-root bass before naming the chord." : "Confirm the root against the lowest clear chord tone.";
  return `${entry.root} ${entry.quality} uses ${intervals}. ${entry.position}. ${inversion} ${entry.practiceFocus}`;
}
