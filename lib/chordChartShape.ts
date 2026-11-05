import type { ChordLibraryItem } from "./chords";

const NOTE_CLASSES: Readonly<Record<string, number>> = {
  C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
  "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11
};
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const QUALITY_INTERVALS: Readonly<Record<string, readonly number[]>> = {
  major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11], minor7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7]
};
const STANDARD_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const CHORD_INTERVALS: Readonly<Record<string, readonly number[]>> = {
  major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], dominant7: [0, 4, 7, 10],
  major7: [0, 4, 7, 11], minor7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7],
  major6: [0, 4, 7, 9], minor6: [0, 3, 7, 9], dominant9: [0, 2, 4, 7, 10], major9: [0, 2, 4, 7, 11], minor9: [0, 2, 3, 7, 10]
};

const pitchClass = (note: string) => NOTE_CLASSES[note] ?? null;
const normalize = (value: number) => ((value % 12) + 12) % 12;
const signedDelta = (value: number) => {
  const normalized = normalize(value);
  return normalized > 6 ? normalized - 12 : normalized;
};
const noteName = (value: number) => NOTE_NAMES[normalize(value)];

/** Parse compact low-to-high string frets (for example x32010) without guessing malformed input. */
export function parseCompactFretPattern(value: string, stringCount = 6, maxFret = 9) {
  const tokens = value.trim().split(/[\s,|:/-]+/).filter(Boolean);
  const frets: number[] = [];
  const invalid: string[] = [];
  for (const token of tokens) {
    if (!/^[xX0-9]+$/.test(token)) { invalid.push(token); continue; }
    for (const char of token) {
      if (char === "x" || char === "X") frets.push(-1);
      else {
        const fret = Number(char);
        if (fret > maxFret) invalid.push(char);
        else frets.push(fret);
      }
    }
  }
  if (invalid.length) return { valid: false, frets: [], message: `Unrecognized fret token${invalid.length === 1 ? "" : "s"}: ${invalid.join(", ")}. Use x/X or fret digits 0–${maxFret}.` };
  if (frets.length !== stringCount) return { valid: false, frets: [], message: `Enter exactly ${stringCount} string positions; found ${frets.length}. Use x for muted strings and digits for frets.` };
  return { valid: true, frets, message: `Parsed ${frets.length}-string shape: ${frets.map((fret) => fret < 0 ? "x" : fret).join("")}.` };
}

export type ChordSpellingPreference = "key-aware" | "sharp" | "flat" | "both";

const noteSpelling = (value: number, preference: Exclude<ChordSpellingPreference, "key-aware" | "both"> | "key-aware", key: string) => {
  const preferFlat = preference === "flat" || (preference === "key-aware" && /b|F$|Bb$|Eb$|Ab$|Db$|Gb$/.test(key));
  return (preferFlat ? ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"] : NOTE_NAMES)[normalize(value)];
};

/** Display a chord using an explicit spelling preference without changing its pitch. */
export function spellChordName(name: string, key: string, preference: ChordSpellingPreference = "key-aware") {
  const parts = name.split("/");
  const spellPart = (part: string, mode: "sharp" | "flat" | "key-aware") => {
    const match = part.match(/^([A-G](?:#|b)?)(.*)$/);
    if (!match) return part;
    const root = pitchClass(match[1]);
    return root === null ? part : `${noteSpelling(root, mode, key)}${match[2]}`;
  };
  if (preference === "both") {
    const sharp = parts.map((part) => spellPart(part, "sharp")).join("/");
    const flat = parts.map((part) => spellPart(part, "flat")).join("/");
    return sharp === flat ? sharp : `${sharp} (${flat})`;
  }
  return parts.map((part) => spellPart(part, preference)).join("/");
}

export type ShapeIdentityMatch = {
  entry: ChordLibraryItem;
  score: number;
  missing: string[];
  extras: string[];
  bass: string;
  bassRole: "root" | "third" | "fifth" | "color" | "unknown";
};

export type ShapeIdentityReport = {
  actualPitchClasses: number[];
  actualNotes: string[];
  bass: string | null;
  matches: ShapeIdentityMatch[];
  uncertain: boolean;
  message: string;
};

/**
 * Identify a six-string shape against the local chord library. The candidates
 * are intentionally supplied by the caller so this remains bounded to the
 * currently loaded library and does not invent a remote chord dictionary.
 */
export function identifyChordShape(
  frets: readonly number[],
  tuning: readonly string[],
  capo: number,
  candidates: readonly ChordLibraryItem[],
): ShapeIdentityReport {
  if (frets.length !== tuning.length || !frets.length) {
    return { actualPitchClasses: [], actualNotes: [], bass: null, matches: [], uncertain: true, message: "Enter one fret value for every tuned string." };
  }
  const midi: Array<{ midi: number; pitch: number }> = [];
  frets.forEach((fret, index) => {
    const open = pitchClass(tuning[index] ?? "");
    if (!Number.isInteger(fret) || fret < 0 || open === null) return;
    midi.push({ midi: STANDARD_OPEN_MIDI[index] + signedDelta(open - ([4, 9, 2, 7, 11, 4][index] ?? 0)) + fret + Math.max(0, Math.round(capo)), pitch: normalize(open + fret + capo) });
  });
  if (!midi.length) return { actualPitchClasses: [], actualNotes: [], bass: null, matches: [], uncertain: true, message: "The shape has no sounding strings to identify." };
  const bassPoint = midi.reduce((lowest, current) => current.midi < lowest.midi ? current : lowest, midi[0]);
  const actual = Array.from(new Set(midi.map((note) => note.pitch)));
  const matches = candidates.flatMap((entry) => {
    const root = pitchClass(entry.root);
    const intervals = QUALITY_INTERVALS[entry.quality];
    if (root === null || !intervals) return [];
    const expected = new Set(intervals.map((interval) => normalize(root + interval + capo)));
    const missingClasses = Array.from(expected).filter((pitch) => !actual.includes(pitch));
    const extras = actual.filter((pitch) => !expected.has(pitch));
    const matched = actual.filter((pitch) => expected.has(pitch));
    const identityCoverage = matched.length / expected.size;
    const score = Math.round(identityCoverage * 70 + (extras.length ? 0 : 20) + (missingClasses.length === 0 ? 10 : 0));
    if (score < 55) return [];
    const bassOffset = normalize(bassPoint.pitch - normalize(root + capo));
    const bassRole: ShapeIdentityMatch["bassRole"] = bassOffset === 0 ? "root" : bassOffset === 3 || bassOffset === 4 ? "third" : bassOffset === 7 ? "fifth" : intervals.includes(bassOffset) ? "color" : "unknown";
    return [{ entry, score, missing: missingClasses.map(noteName), extras: extras.map(noteName), bass: noteName(bassPoint.pitch), bassRole }];
  }).sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id)).slice(0, 3);
  const uncertain = !matches.length || (matches.length > 1 && matches[0].score === matches[1].score);
  const top = matches[0];
  const message = top
    ? `${uncertain ? "Possible match" : "Likely"}: ${top.entry.chord.name}${top.bassRole === "root" ? " (root position)" : `/${top.bass} bass (${top.bassRole})`}${top.missing.length ? ` · missing ${top.missing.join(", ")}` : ""}${top.extras.length ? ` · extra ${top.extras.join(", ")}` : ""}.`
    : "No confident local chord identity matched this shape. Check tuning, capo, or muted strings.";
  return { actualPitchClasses: actual, actualNotes: actual.map(noteName), bass: noteName(bassPoint.pitch), matches, uncertain, message };
}

/** A small, pure helper used by the fretboard-note quiz and melody filter. */
export function soundingShapePitchClasses(frets: readonly number[], tuning: readonly string[], capo = 0) {
  return Array.from(new Set(frets.flatMap((fret, index) => {
    if (!Number.isInteger(fret) || fret < 0) return [];
    const open = pitchClass(tuning[index] ?? "");
    return open === null ? [] : [normalize(open + fret + capo)];
  })));
}

/** Return the lowest sounding pitch class, respecting alternate tuning/capo. */
export function soundingShapeBassPitchClass(frets: readonly number[], tuning: readonly string[], capo = 0) {
  const points = frets.flatMap((fret, index) => {
    if (!Number.isInteger(fret) || fret < 0) return [];
    const open = pitchClass(tuning[index] ?? "");
    if (open === null) return [];
    return [{ midi: STANDARD_OPEN_MIDI[index] + signedDelta(open - ([4, 9, 2, 7, 11, 4][index] ?? 0)) + fret + Math.max(0, Math.round(capo)), pitch: normalize(open + fret + capo) }];
  });
  return points.length ? points.reduce((lowest, current) => current.midi < lowest.midi ? current : lowest, points[0]).pitch : null;
}

/** Return the highest sounding pitch class, respecting string order, tuning, and capo. */
export function soundingShapeTopPitchClass(frets: readonly number[], tuning: readonly string[], capo = 0) {
  const points = frets.flatMap((fret, index) => {
    if (!Number.isInteger(fret) || fret < 0) return [];
    const open = pitchClass(tuning[index] ?? "");
    if (open === null) return [];
    return [{ midi: STANDARD_OPEN_MIDI[index] + signedDelta(open - ([4, 9, 2, 7, 11, 4][index] ?? 0)) + fret + Math.max(0, Math.round(capo)), pitch: normalize(open + fret + capo) }];
  });
  return points.length ? points.reduce((highest, current) => current.midi > highest.midi ? current : highest, points[0]).pitch : null;
}

/** Match a note set against distinct chord identities in the supplied local library. */
export function identifyChordNotes(notes: readonly string[], candidates: readonly ChordLibraryItem[], bassNote?: string) {
  const normalizeToken = (note: string) => note.trim().replace(/♯/g, "#").replace(/♭/g, "b").replace(/^([a-g])/, (letter) => letter.toUpperCase());
  const noteTokens = notes.map(normalizeToken).filter(Boolean);
  const invalidTokens = noteTokens.filter((note) => pitchClass(note) === null);
  if (invalidTokens.length) return { valid: false, invalidTokens, notes: [], matches: [], ambiguous: false, message: `Unrecognized note${invalidTokens.length === 1 ? "" : "s"}: ${invalidTokens.join(", ")}. Use note names such as C, F#, or Bb.` };
  const pitches = noteTokens.map((note) => pitchClass(note) as number);
  const actual = new Set(pitches);
  const bassToken = bassNote ? normalizeToken(bassNote) : "";
  const bass = bassToken ? pitchClass(bassToken) : null;
  if (bassToken && bass === null) return { valid: false, invalidTokens: [bassToken], notes: [...actual].map(noteName), matches: [], ambiguous: false, message: `Unrecognized bass note: ${bassToken}. Use a note name such as C, F#, or Bb.` };
  if (actual.size < 2) return { valid: false, invalidTokens: [], notes: [...actual].map(noteName), matches: [], ambiguous: false, message: "Enter at least two recognized note names, separated by commas." };
  if (bass !== null && !actual.has(bass)) return { valid: false, invalidTokens: [], notes: [...actual].map(noteName), matches: [], ambiguous: false, message: `Bass note ${bassToken} is not included in the entered pitch set.` };
  const identities = new Map<string, { root: string; quality: string; names: string[]; shapeCount: number; bassMatches: boolean; bassRole: string }>();
  for (const entry of candidates) {
    const root = pitchClass(entry.root);
    const intervals = CHORD_INTERVALS[entry.quality];
    if (root === null || !intervals) continue;
    const expected = new Set(intervals.map((interval) => normalize(root + interval)));
    if (expected.size !== actual.size || [...expected].some((pitch) => !actual.has(pitch))) continue;
    const key = `${root}:${[...expected].sort((a, b) => a - b).join(",")}`;
    const prior = identities.get(key);
    const bassInterval = bass === null ? null : normalize(bass - root);
    const bassRole = bassInterval === null ? "unspecified" : bassInterval === 0 ? "root" : bassInterval === 3 || bassInterval === 4 ? "third" : bassInterval === 7 ? "fifth" : bassInterval === 9 ? "sixth" : bassInterval === 10 || bassInterval === 11 ? "seventh" : bassInterval === 2 ? "ninth" : bassInterval === 5 ? "eleventh" : expected.has(bass as number) ? "chord color" : "non-chord tone";
    const bassMatches = bass === null || bassRole !== "non-chord tone";
    if (prior) { prior.shapeCount += 1; prior.bassMatches ||= bassMatches; if (bassRole === "root") prior.bassRole = bassRole; }
    else identities.set(key, { root: entry.root, quality: entry.quality, names: [], shapeCount: 1, bassMatches, bassRole });
    const identity = identities.get(key)!;
    if (!identity.names.includes(entry.chord.name)) identity.names.push(entry.chord.name);
  }
  const bassRank = (role: string) => role === "root" ? 0 : role === "third" ? 1 : role === "fifth" ? 2 : ["sixth", "seventh", "ninth", "eleventh", "chord color"].includes(role) ? 3 : 4;
  const matches = [...identities.values()].sort((a, b) => (bass === null ? 0 : bassRank(a.bassRole) - bassRank(b.bassRole)) || Number(b.bassMatches) - Number(a.bassMatches) || a.root.localeCompare(b.root) || a.quality.localeCompare(b.quality)).slice(0, 8);
  const ambiguous = matches.length > 1;
  return { valid: true, notes: [...actual].map(noteName), matches, ambiguous, message: matches.length ? `${matches.length} distinct local chord ${matches.length === 1 ? "identity" : "identities"} match this pitch set${bassNote ? `; bass context: ${bassNote}.` : "."}` : "No exact pitch-set match exists in the local chord library." };
}

export function filterVoicingsByBass<T extends { chord: { frets: readonly number[] } }>(entries: readonly T[], bass: string, tuning: readonly string[], capo = 0) {
  const wanted = pitchClass(bass);
  if (wanted === null) return [];
  return entries.filter((entry) => soundingShapeBassPitchClass(entry.chord.frets, tuning, capo) === wanted);
}

export function filterVoicingsByTopNote<T extends { chord: { frets: readonly number[] } }>(entries: readonly T[], topNote: string, tuning: readonly string[], capo = 0) {
  const wanted = pitchClass(topNote);
  if (wanted === null) return [];
  return entries.filter((entry) => soundingShapeTopPitchClass(entry.chord.frets, tuning, capo) === wanted);
}

export const chordQualityPitchClasses = (root: string, quality: string, capo = 0) => {
  const rootClass = pitchClass(root);
  const intervals = QUALITY_INTERVALS[quality];
  return rootClass === null || !intervals ? [] : intervals.map((interval) => normalize(rootClass + interval + capo));
};

