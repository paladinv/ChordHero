import type { ChordLibraryItem } from "./chords";
import { completenessAudit, type ChordLabTuning } from "./chordLab";
import { parseChordIdentity, validateSoundingHarmony } from "./chordLibraryWorkflow";
import { chordSpellingContext, spellPitchClass, type KeySpellingContext, type NoteSpelling } from "./noteSpelling";

const OPEN_MIDI = [40, 45, 50, 55, 59, 64] as const;
const SEVEN_STRING_OPEN_MIDI = [35, 40, 45, 50, 55, 59, 64] as const;
const PITCH_CLASS: Record<string, number> = { C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11 };
const INTERVAL_ROLE = new Map<number, string>([[0,"Root"],[1,"b2 / b9"],[2,"2 / 9"],[3,"Minor 3rd"],[4,"Major 3rd"],[5,"4 / 11"],[6,"b5 / #11"],[7,"5th"],[8,"#5 / b13"],[9,"6 / 13"],[10,"Minor 7th"],[11,"Major 7th"]]);

export type ShapeConstraints = { noBarre: boolean; maxFrettedSpan: number | null };
export type ChartFeedbackCategory = "hardToFret" | "unclearChart" | "soundsWrong";
export type ChartFeedbackCounts = Record<ChartFeedbackCategory, number>;
export type ChartFeedback = Record<string, ChartFeedbackCounts>;
export type ChartIssueReport = {
  id: string;
  chordId: string;
  category: ChartFeedbackCategory;
  note: string;
  tuning: string;
  capo: number;
  createdAt: string;
};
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

export function voicingCoverage(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0, spelling: NoteSpelling = "current", keyContext?: KeySpellingContext) {
  const audit = completenessAudit(entry, tuning, capo, [], spelling, keyContext);
  const validation = validateSoundingHarmony(entry, tuning, capo);
  if (!audit.supported || validation.status === "unverified") return { state: "unavailable" as const, label: "Coverage unavailable", missing: [] as string[], optionalMissing: [] as string[], extra: [] as string[], validation };
  const context = keyContext ? chordSpellingContext(entry.root, entry.quality, keyContext, capo, spelling) : undefined;
  const extra = [...new Set(validation.stringIssues?.flatMap((issue) => PITCH_CLASS[issue.note] === undefined ? [] : [spellPitchClass(PITCH_CLASS[issue.note], spelling, context)]) ?? [])];
  const state = validation.status === "invalid"
    ? extra.length || audit.missing.length === 0 ? "mismatch" as const : "incomplete" as const
    : audit.optionalMissing.length || entry.difficultyTags.includes("partial") ? "partial" as const : "full" as const;
  const label = state === "full" ? "Full essential-tone coverage"
    : state === "partial" ? "Playable partial / shell voicing"
      : state === "incomplete" ? "Missing essential chord tones"
        : "Pitch mismatch detected";
  return { state, label, missing: audit.missing, optionalMissing: audit.optionalMissing, extra, validation };
}

export function perStringPitchRows(entry: ChordLibraryItem, tuning: ChordLabTuning, capo = 0, spelling: NoteSpelling = "current", keyContext?: KeySpellingContext) {
  const stringCount = entry.chord.frets.length;
  const offsets = tuning.semitoneOffsets.slice(-stringCount);
  const opens = tuning.openMidi?.slice(-stringCount) ?? (stringCount === 7 ? [...SEVEN_STRING_OPEN_MIDI] : OPEN_MIDI.slice(-stringCount));
  if (stringCount < 4 || stringCount > 7 || tuning.strings.length < stringCount || offsets.length !== stringCount || opens.length !== stringCount || !Number.isInteger(capo) || capo < 0 || capo > 24 || offsets.some((offset) => !Number.isInteger(offset) || Math.abs(offset) > 24)) {
    return { supported: false as const, reason: "Per-string pitch inspection supports four-to-seven-string charts with validated tuning offsets.", rows: [] };
  }
  const root = PITCH_CLASS[entry.root];
  if (root === undefined) return { supported: false as const, reason: "The selected chord root cannot be interpreted safely.", rows: [] };
  const soundedRoot = (root + capo) % 12;
  const context = keyContext ? chordSpellingContext(entry.root, entry.quality, keyContext, capo, spelling) : undefined;
  const rows = entry.chord.frets.map((fret, index) => {
    const string = stringCount - index;
    if (fret < 0) return { string, fret, state: "Muted" as const, midi: null, note: null, role: "Not sounding" };
    const midi = opens[index] + offsets[index] + capo + fret;
    const interval = ((midi % 12) - soundedRoot + 12) % 12;
    return { string, fret, state: fret === 0 ? "Open" as const : "Fretted" as const, midi, note: `${spellPitchClass(midi, spelling, context)}${Math.floor(midi / 12) - 1}`, role: INTERVAL_ROLE.get(interval) ?? `+${interval} semitones` };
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

export type LibraryCoverageRequest = {
  symbol: string;
  key?: string;
  tuning?: ChordLabTuning;
  capo?: number;
  instrument?: string;
};

export type LibraryCoverageGap = {
  symbol: string;
  key: string;
  instrument: string;
  tuning: string;
  status: "covered" | "missing-identity" | "no-compatible-shape" | "partial-compatible" | "unverified";
  matchingIds: string[];
  compatibleIds: string[];
  action: string;
};

/** Explain chart-library gaps in the context in which a player will use them.
 * A root/quality can exist in the canonical catalog while still having no
 * verified shape for the requested tuning and capo; those cases are kept
 * distinct so a user gets an actionable next step instead of a generic
 * "missing" count. */
export function buildLibraryCoverageGapReport(requests: readonly LibraryCoverageRequest[], entries: readonly ChordLibraryItem[], limit = 80): LibraryCoverageGap[] {
  const boundedEntries = entries.slice(0, 2000);
  return requests.slice(0, Math.max(1, Math.min(200, Math.floor(limit)))).flatMap((request): LibraryCoverageGap[] => {
    const identity = parseChordIdentity(typeof request.symbol === "string" ? request.symbol : "");
    const symbol = typeof request.symbol === "string" ? request.symbol.trim().slice(0, 64) : "";
    const instrument = String(request.instrument ?? "guitar").trim().slice(0, 40) || "guitar";
    const key = String(request.key ?? "").slice(0, 16);
    const canonicalSixStringGuitar = ["guitar", "six-string guitar"].includes(instrument.toLocaleLowerCase());
    if (!symbol || !identity) return [{ symbol, key, instrument, tuning: request.tuning?.label ?? "unspecified", status: "missing-identity" as const, matchingIds: [], compatibleIds: [], action: "Use a supported root/quality symbol or add a local shape; canonical library identity was not recognized." }];
    const matching = boundedEntries.filter((entry) => entry.root === identity.root && entry.quality === identity.quality && (!identity.bass || entry.inversion === "inverted" || entry.chord.name.includes("/")));
    if (!matching.length) return [{ symbol, key, instrument, tuning: request.tuning?.label ?? "unspecified", status: "missing-identity" as const, matchingIds: [], compatibleIds: [], action: "No canonical voicing identity is in the local library; add a reviewed local shape or choose a nearby substitution." }];
    if (!canonicalSixStringGuitar) return [{ symbol, key, instrument, tuning: request.tuning?.label ?? "unspecified", status: "unverified" as const, matchingIds: matching.slice(0, 24).map((entry) => entry.id), compatibleIds: [], action: `Only canonical six-string guitar shapes were checked; no verified ${instrument} shape source is connected. Generate or review an instrument-specific voicing before rehearsal.` }];
    if (!request.tuning) return [{ symbol, key, instrument, tuning: "unspecified", status: "covered" as const, matchingIds: matching.slice(0, 24).map((entry) => entry.id), compatibleIds: matching.slice(0, 24).map((entry) => entry.id), action: "Canonical identity is covered; choose a tuning to verify playable shapes." }];
    const checks = matching.map((entry) => ({ entry, status: validateSoundingHarmony(entry, request.tuning!, request.capo ?? 0).status }));
    const compatible = checks.filter((item) => item.status === "pass").map((item) => item.entry.id).slice(0, 24);
    const hasUnverified = checks.some((item) => item.status === "unverified");
    const status: LibraryCoverageGap["status"] = compatible.length ? compatible.length < matching.length ? "partial-compatible" : "covered" : hasUnverified ? "unverified" : "no-compatible-shape";
    const action = status === "covered" ? "At least one verified local shape matches this key/tuning context."
      : status === "partial-compatible" ? `${compatible.length} verified shape${compatible.length === 1 ? "" : "s"} found; prefer those when building the chart.`
        : status === "unverified" ? "The identity exists, but the selected tuning lacks a supported formula check; review manually before rehearsal."
          : "Identity exists but no shape passes this tuning/capo check; try another voicing, capo, or an alternate instrument shape.";
    return [{ symbol, key, instrument, tuning: request.tuning.label.slice(0, 80), status, matchingIds: matching.slice(0, 24).map((entry) => entry.id), compatibleIds: compatible, action }];
  });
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

const CHART_ISSUE_CATEGORIES = new Set<ChartFeedbackCategory>(["hardToFret", "unclearChart", "soundsWrong"]);
const cleanIssueText = (value: unknown, max: number) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "";

export function normalizeChartIssueReports(value: unknown, knownIds: ReadonlySet<string>): ChartIssueReport[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(-250).flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = cleanIssueText(item.id, 100), chordId = cleanIssueText(item.chordId, 180);
    const category = item.category as ChartFeedbackCategory;
    const note = cleanIssueText(item.note, 500), tuning = cleanIssueText(item.tuning, 80);
    const capo = item.capo, time = typeof item.createdAt === "string" ? Date.parse(item.createdAt) : NaN;
    if (!id || seen.has(id) || !knownIds.has(chordId) || !CHART_ISSUE_CATEGORIES.has(category) || note.length < 8 || !tuning || !Number.isInteger(capo) || (capo as number) < 0 || (capo as number) > 24 || !Number.isFinite(time)) return [];
    seen.add(id);
    return [{ id, chordId, category, note, tuning, capo: capo as number, createdAt: new Date(time).toISOString() }];
  });
}

export function addChartIssueReport(value: unknown, report: ChartIssueReport, knownIds: ReadonlySet<string>) {
  const current = normalizeChartIssueReports(value, knownIds);
  if (current.some((item) => item.id === report.id)) return current;
  return normalizeChartIssueReports([...current, report], knownIds);
}
