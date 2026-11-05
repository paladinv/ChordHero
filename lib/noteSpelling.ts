import { chordQuality } from "./chordQualities.ts";

export type NoteSpelling = "current" | "sharps" | "flats" | "german" | "fixed-do";
export type KeySpellingContext = { tonic: string; mode: "major" | "minor" };
export type ChordSpellingContext = KeySpellingContext & { chordRoot?: string; chordQuality?: string };

export const NOTE_SPELLING_OPTIONS: readonly NoteSpelling[] = ["current", "sharps", "flats", "german", "fixed-do"];

/** Keep persisted display preferences safe when older or hand-edited values are encountered. */
export function normalizeNoteSpelling(value: unknown): NoteSpelling {
  return typeof value === "string" && NOTE_SPELLING_OPTIONS.includes(value as NoteSpelling)
    ? value as NoteSpelling
    : "current";
}

const FLAT_KEY_ROOTS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Cb"]);
const LETTERS = ["C", "D", "E", "F", "G", "A", "B"] as const;
const NATURAL_PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const PITCH_CLASS: Record<string, number> = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
  "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9,
  "A#": 10, Bb: 10, B: 11, Cb: 11,
};
const CHORD_DIATONIC_STEPS: Record<number, number> = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6 };

function accidentalForPitch(letter: string, pitch: number) {
  const delta = ((pitch - NATURAL_PITCH[letter] + 12) % 12);
  return delta === 0 ? "" : delta === 1 ? "#" : delta === 2 ? "##" : delta === 10 ? "bb" : delta === 11 ? "b" : null;
}

function spellInKey(pitch: number, key: KeySpellingContext) {
  const tonic = /^([A-G](?:#|b)?)/.exec(key.tonic)?.[1];
  const root = tonic ? PITCH_CLASS[tonic] : undefined;
  if (!tonic || root === undefined) return null;
  const rootLetter = tonic![0];
  const start = LETTERS.indexOf(rootLetter as (typeof LETTERS)[number]);
  const intervals = key.mode === "minor" ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  for (let degree = 0; degree < intervals.length; degree += 1) {
    const scalePitch = (root + intervals[degree]) % 12;
    if (scalePitch !== ((pitch % 12) + 12) % 12) continue;
    const letter = LETTERS[(start + degree) % LETTERS.length];
    const accidental = accidentalForPitch(letter, scalePitch);
    if (accidental !== null) return `${letter}${accidental}`;
  }
  return null;
}

function spellInChord(pitch: number, chord: ChordSpellingContext) {
  const tonic = /^([A-G](?:#|b)?)/.exec(chord.chordRoot ?? "")?.[1];
  const root = tonic ? PITCH_CLASS[tonic] : undefined;
  if (!tonic || root === undefined) return null;
  const target = ((pitch % 12) + 12) % 12;
  const interval = (target - root + 12) % 12;
  if (interval === 0) return tonic;
  const definition = chordQuality(chord.chordQuality ?? "");
  if (!definition?.intervals.includes(interval)) return null;
  const step = chord.chordQuality === "diminished7" && interval === 9 ? 6 : CHORD_DIATONIC_STEPS[interval];
  const rootLetter = tonic[0];
  const start = LETTERS.indexOf(rootLetter as (typeof LETTERS)[number]);
  const letter = LETTERS[(start + step) % LETTERS.length];
  const accidental = accidentalForPitch(letter, target);
  return accidental === null ? null : `${letter}${accidental}`;
}

/** Keeps explicit preferences intact and resolves the default from key context. */
export function resolveNoteSpelling(preference: NoteSpelling, keyContext?: string): NoteSpelling {
  if (preference !== "current" || !keyContext) return preference;
  const root = /^([A-G](?:#|b)?)/.exec(keyContext)?.[1];
  if (!root) return "current";
  return FLAT_KEY_ROOTS.has(root) ? "flats" : "sharps";
}

export function spellPitchClass(pitch: number, preference: NoteSpelling = "current", context?: ChordSpellingContext) {
  if (preference === "current" && context) {
    const chordSpelling = spellInChord(pitch, context);
    if (chordSpelling) return chordSpelling;
    const keySpelling = spellInKey(pitch, context);
    if (keySpelling) return keySpelling;
    preference = resolveNoteSpelling("current", context.tonic);
  }
  const sharp = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const flat = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const current = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  // German notation uses H for B natural and B for B-flat; chromatic names
  // follow the common fixed-pitch sharp spellings (Cis, Dis, Fis, Gis).
  const german = ["C", "Cis", "D", "Dis", "E", "F", "Fis", "G", "Gis", "A", "B", "H"];
  // Fixed Do names are anchored to C rather than transposed to the active key.
  const fixedDo = ["Do", "Di", "Re", "Ri", "Mi", "Fa", "Fi", "Sol", "Si", "La", "Li", "Ti"];
  const names = preference === "sharps" ? sharp : preference === "flats" ? flat : preference === "german" ? german : preference === "fixed-do" ? fixedDo : current;
  return names[((pitch % 12) + 12) % 12];
}

export function spellPitchClassInKey(pitch: number, context: KeySpellingContext, preference: NoteSpelling = "current") {
  return spellPitchClass(pitch, preference, context);
}

export function transposeKeySpellingContext(context: KeySpellingContext, semitones: number, preference: NoteSpelling = "current"): KeySpellingContext {
  const tonic = /^([A-G](?:#|b)?)/.exec(context.tonic)?.[1];
  const root = tonic ? PITCH_CLASS[tonic] : undefined;
  if (root === undefined || !Number.isInteger(semitones)) return context;
  const fallback = preference === "current" ? resolveNoteSpelling("current", tonic) : preference;
  return { tonic: spellPitchClass(root + semitones, fallback), mode: context.mode };
}

export function chordSpellingContext(root: string, quality: string, key: KeySpellingContext, capo = 0, preference: NoteSpelling = "current"): ChordSpellingContext {
  const soundingKey = transposeKeySpellingContext(key, capo, preference);
  const rootName = /^([A-G](?:#|b)?)/.exec(root)?.[1];
  const rootPitch = rootName ? PITCH_CLASS[rootName] : undefined;
  const chordRoot = rootPitch === undefined ? rootName : capo === 0 ? rootName : spellPitchClass(rootPitch + capo, "current", soundingKey);
  return { ...soundingKey, chordRoot, chordQuality: quality };
}
