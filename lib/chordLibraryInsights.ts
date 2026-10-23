import type { ChordLibraryItem } from "./chords";
import { completenessAudit, type ChordLabTuning } from "./chordLab";
import { validateSoundingHarmony } from "./chordLibraryWorkflow";
import { spellPitchClass, type NoteSpelling } from "./noteSpelling";

const OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const;
const PITCH_CLASS: Record<string, number> = { C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11 };
const INTERVAL_ROLE = new Map<number, string>([[0,"Root"],[1,"b2 / b9"],[2,"2 / 9"],[3,"Minor 3rd"],[4,"Major 3rd"],[5,"4 / 11"],[6,"b5 / #11"],[7,"5th"],[8,"#5 / b13"],[9,"6 / 13"],[10,"Minor 7th"],[11,"Major 7th"]]);

export type ShapeConstraints = { noBarre: boolean; maxFrettedSpan: number | null };
export type ChartFeedbackCategory = "hardToFret" | "unclearChart" | "soundsWrong";
export type ChartFeedbackCounts = Record<ChartFeedbackCategory, number>;
export type ChartFeedback = Record<string, ChartFeedbackCounts>;
export type PersonalShapeRating = "comfortable" | "awkward" | "instrument-specific";
export type PersonalShapeRatings = Record<string, PersonalShapeRating>;

const PERSONAL_SHAPE_RATINGS = new Set<PersonalShapeRating>(["comfortable", "awkward", "instrument-specific"]);
const STRUCTURED_SEARCH_FIELD = /(?:^|\s)[A-Za-z]+:/;

export function normalizePersonalShapeRatings(value: unknown, knownIds: ReadonlySet<string>): PersonalShapeRatings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value as Record<string, unknown>)
    .filter(([id, rating]) => knownIds.has(id) && typeof rating === "string" && PERSONAL_SHAPE_RATINGS.has(rating as PersonalShapeRating))
    .slice(0, 500)
    .reduce<PersonalShapeRatings>((result, [id, rating]) => {
      result[id] = rating as PersonalShapeRating;
      return result;
    }, {});
}

export function chordSearchSuggestions(entries: readonly ChordLibraryItem[], query: string, limit = 10) {
  const normalized = typeof query === "string" ? query.trim().toLowerCase().replace(/♯/g, "#").replace(/♭/g, "b") : "";
  if (!normalized || normalized.length > 128 || STRUCTURED_SEARCH_FIELD.test(query)) return [];
  const cappedLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const prefix: string[] = [], contains: string[] = [], seen = new Set<string>();
  for (const entry of entries.slice(0, 2000)) {
    for (const candidate of [entry.chord.name, `${entry.root} ${entry.qualityLabel}`]) {
      const key = candidate.toLowerCase().replace(/♯/g, "#").replace(/♭/g, "b");
      if (seen.has(key) || !key.includes(normalized)) continue;
      seen.add(key);
      (key.startsWith(normalized) ? prefix : contains).push(candidate);
    }
  }
  return [...prefix, ...contains].slice(0, cappedLimit);
}

export function frettedFretSpan(entry: Pick<ChordLibraryItem, "chord">) {
  const fretted = entry.chord.frets.filter((fret) => Number.isInteger(fret) && fret > 0);
  return fretted.length < 2 ? 0 : Math.max(...fretted) - Math.min(...fretted);
}

export function matchesShapeConstraints(entry: ChordLibraryItem, constraints: ShapeConstraints) {
  if (constraints.noBarre && entry.difficultyTags.includes("barre")) return false;
  return constraints.maxFrettedSpan === null || frettedFretSpan(entry) <= constraints.maxFrettedSpan;
}

export function voicingCoverage(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0, spelling: NoteSpelling = "current") {
  const audit = completenessAudit(entry, tuning, capo, [], spelling);
  const validation = validateSoundingHarmony(entry, tuning, capo);
  if (!audit.supported || validation.status === "unverified") return { state: "unavailable" as const, label: "Coverage unavailable", missing: [] as string[], optionalMissing: [] as string[], extra: [] as string[], validation };
  const extra = [...new Set(validation.stringIssues?.flatMap((issue) => PITCH_CLASS[issue.note] === undefined ? [] : [spellPitchClass(PITCH_CLASS[issue.note], spelling)]) ?? [])];
  const state = validation.status === "invalid"
    ? extra.length || audit.missing.length === 0 ? "mismatch" as const : "incomplete" as const
    : audit.optionalMissing.length || entry.difficultyTags.includes("partial") ? "partial" as const : "full" as const;
  const label = state === "full" ? "Full essential-tone coverage"
    : state === "partial" ? "Playable partial / shell voicing"
      : state === "incomplete" ? "Missing essential chord tones"
        : "Pitch mismatch detected";
  return { state, label, missing: audit.missing, optionalMissing: audit.optionalMissing, extra, validation };
}

export function perStringPitchRows(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0, spelling: NoteSpelling = "current") {
  if (entry.chord.frets.length !== 6 || tuning.strings.length !== 6 || tuning.semitoneOffsets.length !== 6 || !Number.isInteger(capo) || capo < 0 || capo > 24 || tuning.semitoneOffsets.some((offset) => !Number.isInteger(offset) || Math.abs(offset) > 24)) {
    return { supported: false as const, reason: "Per-string pitch inspection supports six-string charts with six validated tuning offsets." , rows: [] };
  }
  const root = PITCH_CLASS[entry.root];
  if (root === undefined) return { supported: false as const, reason: "The selected chord root cannot be interpreted safely.", rows: [] };
  const soundedRoot = (root + capo) % 12;
  const rows = entry.chord.frets.map((fret, index) => {
    const string = 6 - index;
    if (fret < 0) return { string, fret, state: "Muted" as const, midi: null, note: null, role: "Not sounding" };
    const midi = OPEN_MIDI[index] + tuning.semitoneOffsets[index] + capo + fret;
    const interval = ((midi % 12) - soundedRoot + 12) % 12;
    return { string, fret, state: fret === 0 ? "Open" as const : "Fretted" as const, midi, note: `${spellPitchClass(midi, spelling)}${Math.floor(midi / 12) - 1}`, role: INTERVAL_ROLE.get(interval) ?? `+${interval} semitones` };
  });
  return { supported: true as const, reason: "", rows };
}

type CoverageCell = { root: string; quality: string; count: number };
export function coverageRoadmap(cells: readonly CoverageCell[], entries: readonly ChordLibraryItem[], favoriteIds: readonly string[], recentIds: readonly string[], limit = 12) {
  const byId = new Map(entries.slice(0, 2000).map((entry) => [entry.id, entry]));
  const interest = [...favoriteIds.slice(0, 100).map((id) => ({ id, weight: 3 })), ...recentIds.slice(0, 100).map((id) => ({ id, weight: 1 }))];
  const rootInterest = new Map<string, number>(), qualityInterest = new Map<string, number>();
  for (const item of interest) {
    const entry = byId.get(item.id); if (!entry) continue;
    rootInterest.set(entry.root, (rootInterest.get(entry.root) ?? 0) + item.weight);
    qualityInterest.set(entry.quality, (qualityInterest.get(entry.quality) ?? 0) + item.weight);
  }
  return cells
    .filter((cell) => cell.count === 0)
    .map((cell) => ({ ...cell, localInterest: (rootInterest.get(cell.root) ?? 0) + (qualityInterest.get(cell.quality) ?? 0) }))
    .sort((a, b) => b.localInterest - a.localInterest || a.root.localeCompare(b.root) || a.quality.localeCompare(b.quality))
    .slice(0, Math.max(1, Math.min(24, Math.floor(limit))));
}

const emptyFeedback = (): ChartFeedbackCounts => ({ hardToFret: 0, unclearChart: 0, soundsWrong: 0 });
export function normalizeChartFeedback(value: unknown, knownIds: ReadonlySet<string>): ChartFeedback {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.entries(value as Record<string, unknown>).filter(([id]) => knownIds.has(id)).slice(0, 500).reduce<ChartFeedback>((result, [id, raw]) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return result;
    const record = raw as Record<string, unknown>, counts = emptyFeedback();
    for (const category of Object.keys(counts) as ChartFeedbackCategory[]) {
      const count = record[category];
      counts[category] = Number.isFinite(count) ? Math.max(0, Math.min(9999, Math.floor(count as number))) : 0;
    }
    if (Object.values(counts).some(Boolean)) result[id] = counts;
    return result;
  }, {});
}

export function addChartFeedback(value: ChartFeedback, chordId: string, category: ChartFeedbackCategory, knownIds: ReadonlySet<string>) {
  if (!knownIds.has(chordId)) return normalizeChartFeedback(value, knownIds);
  const safe = normalizeChartFeedback(value, knownIds), current = safe[chordId] ?? emptyFeedback();
  return { ...safe, [chordId]: { ...current, [category]: Math.min(9999, current[category] + 1) } };
}
