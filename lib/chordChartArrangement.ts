/**
 * Pure, bounded helpers for chart arrangements.
 *
 * The chart UI intentionally keeps these operations free of React and browser
 * globals so imports, local recovery, and regression tests all agree on the
 * same expanded musical sequence.
 */

export type ArrangementEnding = "none" | "first" | "second";

export type ChordOccurrence = {
  id?: string;
  chord: string;
  beats: number;
  held?: boolean;
  cue?: string;
  ending?: ArrangementEnding;
  lyricBefore?: string;
  lyricAfter?: string;
  lyricSyllables?: string[];
  line?: number;
  column?: number;
  occurrence?: number;
  bar?: number;
  beat?: number;
  /** Optional occurrence-level tempo override used for bar-by-bar tempo maps. */
  tempoBpm?: number;
  /** Short player-authored picking pattern, e.g. 6 3 2 1. */
  pickingPattern?: string[];
  /** Optional player-entered melody pitch for a local chord-tone check. */
  melodyNote?: string;
  /** Additional fermata duration in quarter-note beats. */
  fermataQuarterBeats?: number;
  lyricLanes?: { lead?: string; harmony?: string; backing?: string };
};

export type TempoUnit = "quarter" | "eighth" | "dotted-quarter";
export type RoadmapDirective = "none" | "segno" | "dal-segno" | "to-coda" | "coda" | "fine";

export type ArrangementSection = {
  id?: string;
  title: string;
  /** Optional local key override for section-level modulation context. */
  key?: string;
  /** One bounded navigation marker used by the song-form roadmap. */
  roadmap?: RoadmapDirective;
  meter: string;
  bpm: number;
  repeats: number;
  occurrences: ChordOccurrence[];
  firstEnding?: ChordOccurrence[];
  secondEnding?: ChordOccurrence[];
  cue?: string;
  lyrics?: string;
  /** Bounded original ChordPro line, retained for spacing-preserving export. */
  chordProSource?: string;
  chordPositions?: Array<{ line: number; column: number; occurrence: number; bar: number; beat: number; symbol: string }>;
  tempoUnit?: TempoUnit;
  pickupBeats?: number;
  manualPageBreakBefore?: boolean;
};

export type ChordChartArrangement = {
  songId: string;
  songTitle: string;
  key: string;
  sections: ArrangementSection[];
};

/** A bounded target used by batch chart editing. Indices are zero-based within
 * the selected section (and within each ending when includeEndings is true).
 * Section ids are preferred, while title matching keeps imported legacy charts
 * addressable. */
export type ArrangementBatchTarget = {
  sectionId?: string;
  sectionTitle?: string;
  occurrenceIndices?: readonly number[];
  includeEndings?: boolean;
};

export type ArrangementBatchOperation =
  | { type: "replace-chord"; chord: string }
  | { type: "set-beats"; beats: number }
  | { type: "set-held"; held: boolean }
  | { type: "set-cue"; cue: string }
  | { type: "set-ending"; ending: ArrangementEnding }
  | { type: "set-section-timing"; meter?: string; bpm?: number; repeats?: number };

/** Move a bounded section by index without editing any of its musical fields. */
export function moveArrangementSection<T>(sections: readonly T[], fromIndex: number, toIndex: number): T[] {
  const bounded = sections.slice(0, MAX_SECTIONS);
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)
    || fromIndex < 0 || fromIndex >= bounded.length || toIndex < 0 || toIndex >= bounded.length
    || fromIndex === toIndex) return [...bounded];
  const next = [...bounded];
  const [section] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, section);
  return next;
}

export type ExpandedOccurrence = ChordOccurrence & {
  sectionId: string;
  sectionTitle: string;
  key?: string;
  repeat: number;
  occurrenceIndex: number;
  startBeat: number;
  endBeat: number;
  startMs: number;
  endMs: number;
  meter: string;
  bpm: number;
  durationQuarterBeats: number;
  tempoUnit: TempoUnit;
  bar: number;
  manualPageBreakBefore?: boolean;
  pickupBeats: number;
};

const MAX_SECTIONS = 40;
const MAX_OCCURRENCES = 240;
export const MAX_EXPANDED_OCCURRENCES = 512;
const MAX_REPEATS = 8;
const MAX_TEXT = 120;
const MAX_LYRIC_LANE = 240;

const text = (value: unknown, fallback = "", max = MAX_TEXT) => typeof value === "string" ? value.trim().slice(0, max) : fallback;
const finite = (value: unknown, fallback: number) => Number.isFinite(Number(value)) ? Number(value) : fallback;

export const normalizeMeter = (value: unknown, fallback = "4/4") => {
  const match = text(value).match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
  if (!match) return fallback;
  const numerator = Math.max(1, Math.min(16, Number(match[1])));
  const denominator = [1, 2, 4, 8, 16].includes(Number(match[2])) ? Number(match[2]) : 4;
  return `${numerator}/${denominator}`;
};

export const beatsPerBar = (meter: string) => {
  // `beats` is expressed in the written meter unit. In 6/8 this is six
  // eighth-note beats; timing conversion happens when BPM is applied.
  return Number(normalizeMeter(meter).split("/")[0]);
};

export const tempoPulseQuarterBeats = (unit: TempoUnit = "quarter") => unit === "eighth" ? 0.5 : unit === "dotted-quarter" ? 1.5 : 1;

export const tempoPulsesPerBar = (meter: string, unit: TempoUnit = "quarter") => Math.max(1, Math.min(32, Math.round(beatsPerBar(meter) * (4 / Number(normalizeMeter(meter).split("/")[1])) / tempoPulseQuarterBeats(unit))));

const normalizeOccurrence = (value: unknown, index: number, defaultBeats: number): ChordOccurrence | null => {
  if (typeof value === "string") return { id: `occ-${index + 1}`, chord: text(value, "—", 40), beats: defaultBeats, held: false, cue: "", ending: "none" };
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<ChordOccurrence> & { duration?: unknown; durationBeats?: unknown };
  const chord = text(candidate.chord, "", 40);
  if (!chord) return null;
  const beats = Math.max(0.125, Math.min(64, finite(candidate.beats ?? candidate.durationBeats ?? candidate.duration, defaultBeats)));
  const ending = candidate.ending === "first" || candidate.ending === "second" ? candidate.ending : "none";
  const result: ChordOccurrence = { id: text(candidate.id, `occ-${index + 1}`, 80), chord, beats, held: Boolean(candidate.held), cue: text(candidate.cue), ending };
  const tempoBpm = Number.isFinite(Number(candidate.tempoBpm)) ? Math.max(30, Math.min(300, Math.round(Number(candidate.tempoBpm)))) : null;
  if (tempoBpm !== null) result.tempoBpm = tempoBpm;
  const fermata = Number.isFinite(Number(candidate.fermataQuarterBeats)) ? Math.max(0, Math.min(64, Number(candidate.fermataQuarterBeats))) : 0;
  if (fermata > 0) result.fermataQuarterBeats = fermata;
  if (candidate.lyricLanes && typeof candidate.lyricLanes === "object") {
    const lanes = candidate.lyricLanes as Record<string, unknown>;
    const lyricLanes = { lead: text(lanes.lead, "", MAX_LYRIC_LANE), harmony: text(lanes.harmony, "", MAX_LYRIC_LANE), backing: text(lanes.backing, "", MAX_LYRIC_LANE) };
    if (Object.values(lyricLanes).some(Boolean)) result.lyricLanes = lyricLanes;
  }
  const lyricBefore = text(candidate.lyricBefore, "", 240), lyricAfter = text(candidate.lyricAfter, "", 240);
  if (lyricBefore) result.lyricBefore = lyricBefore;
  if (lyricAfter) result.lyricAfter = lyricAfter;
  if (Array.isArray(candidate.lyricSyllables)) {
    const lyricSyllables = candidate.lyricSyllables.filter((item): item is string => typeof item === "string").map((item) => item.trim().replace(/\s+/g, " ").slice(0, 48)).filter(Boolean).slice(0, 32);
    if (lyricSyllables.length) result.lyricSyllables = lyricSyllables;
  }
  if (Array.isArray(candidate.pickingPattern)) {
    const pickingPattern = candidate.pickingPattern.filter((item): item is string => typeof item === "string").map((item) => item.trim().slice(0, 8)).filter(Boolean).slice(0, 16);
    if (pickingPattern.length) result.pickingPattern = pickingPattern;
  }
  const melodyNote = text(candidate.melodyNote, "", 4);
  if (/^[A-G](?:#|b)?$/.test(melodyNote)) result.melodyNote = melodyNote;
  const boundedNumber = (value: unknown, minimum: number, maximum: number) => Number.isFinite(Number(value)) ? Math.max(minimum, Math.min(maximum, Number(value))) : null;
  for (const [key, minimum, maximum] of [["line", 1, 2000], ["column", 1, 2000], ["occurrence", 1, 10000], ["bar", 1, 10000], ["beat", 1, 64]] as const) {
    const number = boundedNumber(candidate[key], minimum, maximum);
    if (number !== null) result[key] = key === "beat" ? number : Math.round(number);
  }
  return result;
};

const normalizeSection = (value: unknown, index: number, defaultBpm = 80): ArrangementSection | null => {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<ArrangementSection> & { chords?: unknown; beatDurations?: unknown };
  const title = text(candidate.title, `Section ${index + 1}`, 80);
  const meter = normalizeMeter(candidate.meter);
  const defaultBeats = beatsPerBar(meter);
  const rawOccurrences = (Array.isArray(candidate.occurrences) ? candidate.occurrences : Array.isArray(candidate.chords) ? candidate.chords : []).slice(0, MAX_OCCURRENCES);
  const durations = Array.isArray(candidate.beatDurations) ? candidate.beatDurations : [];
  const occurrences = rawOccurrences.flatMap((entry, occurrenceIndex) => normalizeOccurrence(
    typeof entry === "string" && Number.isFinite(Number(durations[occurrenceIndex])) ? { chord: entry, beats: durations[occurrenceIndex] } : entry,
    occurrenceIndex,
    defaultBeats,
  ) ?? []).slice(0, MAX_OCCURRENCES);
  const ending = (key: "firstEnding" | "secondEnding") => Array.isArray(candidate[key]) ? candidate[key].flatMap((entry, endingIndex) => normalizeOccurrence(entry, endingIndex, defaultBeats) ?? []).slice(0, 32) : undefined;
  const chordPositions = Array.isArray(candidate.chordPositions) ? candidate.chordPositions.slice(0, 32).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<{ line: number; column: number; occurrence: number; bar: number; beat: number; symbol: string }>;
    if (typeof item.symbol !== "string" || !item.symbol.trim()) return [];
    return [{ line: Math.max(1, Math.min(2000, Math.round(Number(item.line) || 1))), column: Math.max(1, Math.min(2000, Math.round(Number(item.column) || 1))), occurrence: Math.max(1, Math.min(10000, Math.round(Number(item.occurrence) || 1))), bar: Math.max(1, Math.min(10000, Math.round(Number(item.bar) || 1))), beat: Math.max(1, Math.min(64, Number(item.beat) || 1)), symbol: text(item.symbol, "", 40) }];
  }) : undefined;
  const tempoUnit: TempoUnit = candidate.tempoUnit === "eighth" || candidate.tempoUnit === "dotted-quarter" ? candidate.tempoUnit : "quarter";
  return {
    id: text(candidate.id, `section-${index + 1}`, 80), title,
    key: text(candidate.key, "", 12) || undefined,
    roadmap: ["segno", "dal-segno", "to-coda", "coda", "fine"].includes(String(candidate.roadmap)) ? candidate.roadmap as RoadmapDirective : "none",
    meter,
    bpm: Math.max(30, Math.min(300, Math.round(finite(candidate.bpm, defaultBpm)))),
    repeats: Math.max(1, Math.min(MAX_REPEATS, Math.round(finite(candidate.repeats, 1)))), occurrences,
    firstEnding: ending("firstEnding"), secondEnding: ending("secondEnding"), cue: text(candidate.cue), lyrics: text(candidate.lyrics, "", 4_000) || undefined, chordProSource: text(candidate.chordProSource, "", 1_000) || undefined, chordPositions,
    tempoUnit, pickupBeats: Math.max(0, Math.min(16, finite(candidate.pickupBeats, 0))), manualPageBreakBefore: Boolean(candidate.manualPageBreakBefore),
  };
};

const batchText = (value: unknown, max = MAX_TEXT) => typeof value === "string" ? value.trim().slice(0, max) : "";

const updateBatchOccurrence = (occurrence: ChordOccurrence, operation: ArrangementBatchOperation): ChordOccurrence => {
  switch (operation.type) {
    case "replace-chord": {
      const chord = batchText(operation.chord, 40);
      return chord ? { ...occurrence, chord } : occurrence;
    }
    case "set-beats": return { ...occurrence, beats: Math.max(0.125, Math.min(64, finite(operation.beats, occurrence.beats))) };
    case "set-held": return { ...occurrence, held: Boolean(operation.held) };
    case "set-cue": return { ...occurrence, cue: batchText(operation.cue) };
    case "set-ending": return { ...occurrence, ending: operation.ending };
    default: return occurrence;
  }
};

/** Apply one local batch edit while leaving canonical chord identities intact.
 * This is intentionally pure so the editor, import/recovery, and tests share
 * the same occurrence-selection semantics. */
export function applyArrangementBatch(value: unknown, targets: readonly ArrangementBatchTarget[], operation: ArrangementBatchOperation): ChordChartArrangement {
  const arrangement = normalizeArrangement(value);
  const safeTargets = targets.slice(0, 80).map((target) => ({
    sectionId: batchText(target?.sectionId, 80),
    sectionTitle: batchText(target?.sectionTitle, 80),
    occurrenceIndices: Array.isArray(target?.occurrenceIndices) ? [...new Set(target.occurrenceIndices.filter((index) => Number.isInteger(index) && index >= 0 && index < MAX_OCCURRENCES).map((index) => Math.floor(index)))].slice(0, MAX_OCCURRENCES) : undefined,
    includeEndings: Boolean(target?.includeEndings),
  }));
  const matches = (section: ArrangementSection, target: ArrangementBatchTarget) => Boolean((target.sectionId && target.sectionId === section.id) || (!target.sectionId && target.sectionTitle && target.sectionTitle === section.title));
  const updateList = (list: ChordOccurrence[] | undefined, indices: readonly number[] | undefined) => {
    if (!list) return list;
    const selected = indices ? new Set(indices) : null;
    return list.map((occurrence, index) => selected && !selected.has(index) ? occurrence : updateBatchOccurrence(occurrence, operation));
  };
  return {
    ...arrangement,
    sections: arrangement.sections.map((section) => {
      const target = safeTargets.find((candidate) => matches(section, candidate));
      if (!target) return section;
      if (operation.type === "set-section-timing") {
        return {
          ...section,
          ...(operation.meter === undefined ? {} : { meter: normalizeMeter(operation.meter, section.meter) }),
          ...(operation.bpm === undefined ? {} : { bpm: Math.max(30, Math.min(300, Math.round(finite(operation.bpm, section.bpm))) ) }),
          ...(operation.repeats === undefined ? {} : { repeats: Math.max(1, Math.min(MAX_REPEATS, Math.round(finite(operation.repeats, section.repeats)))) }),
        };
      }
      const next = { ...section, occurrences: updateList(section.occurrences, target.occurrenceIndices) ?? [] };
      if (!target.includeEndings) return next;
      return { ...next, firstEnding: updateList(section.firstEnding, target.occurrenceIndices), secondEnding: updateList(section.secondEnding, target.occurrenceIndices) };
    }),
  };
}

export const normalizeArrangement = (value: unknown): ChordChartArrangement => {
  const candidate = value && typeof value === "object" ? value as Partial<ChordChartArrangement> & { bpm?: unknown } : {};
  const sections = Array.isArray(candidate.sections) ? candidate.sections.slice(0, MAX_SECTIONS).flatMap((entry, index) => normalizeSection(entry, index, finite(candidate.bpm, 80)) ?? []) : [];
  return { songId: text(candidate.songId, "local-chart", 120), songTitle: text(candidate.songTitle, "Untitled chart", 120), key: text(candidate.key, "C", 12), sections };
};

/** Expand repeats and endings into a deterministic, bounded occurrence list. */
export const expandArrangementSequence = (value: unknown): (ExpandedOccurrence[] & { truncated?: boolean }) => {
  const arrangement = normalizeArrangement(value);
  let beat = 0;
  let output: ExpandedOccurrence[] = [];
  let truncated = false;
  const sections = arrangement.sections;
  const segnoIndex = sections.findIndex((section) => section.roadmap === "segno");
  const codaIndex = sections.findIndex((section) => section.roadmap === "coda");
  let sectionIndex = 0;
  let visitedDalSegno = false;
  let jumpedToCoda = false;
  let sectionVisits = 0;
  while (sectionIndex < sections.length && output.length < MAX_EXPANDED_OCCURRENCES && sectionVisits < MAX_SECTIONS * 3) {
    const section = sections[sectionIndex];
    sectionVisits += 1;
    const sectionId = section.id ?? section.title;
    for (let repeat = 1; repeat <= section.repeats; repeat += 1) {
      if (output.length >= MAX_EXPANDED_OCCURRENCES) { truncated = true; break; }
      let sectionBeat = 0;
      const ending = repeat === 1 ? section.firstEnding : repeat === section.repeats && section.repeats > 1 ? section.secondEnding : undefined;
      const source = [...section.occurrences.filter((occurrence) => !occurrence.ending || occurrence.ending === "none" || (occurrence.ending === "first" && repeat === 1) || (occurrence.ending === "second" && repeat === section.repeats)), ...((ending ?? []).map((occurrence) => ({ ...occurrence, ending: repeat === 1 ? "first" as const : "second" as const })))];
      source.forEach((occurrence, occurrenceIndex) => {
        if (output.length >= MAX_EXPANDED_OCCURRENCES) { truncated = true; return; }
        const startBeat = beat;
        const denominator = Number(section.meter.split("/")[1]);
        const writtenDuration = occurrence.beats * (4 / denominator);
        const durationQuarterBeats = writtenDuration + (occurrence.fermataQuarterBeats ?? 0);
        const bpm = occurrence.tempoBpm ?? section.bpm;
        const pulseQuarterBeats = tempoPulseQuarterBeats(section.tempoUnit);
        const durationMs = durationQuarterBeats * 60000 / (bpm * pulseQuarterBeats);
        output.push({ ...occurrence, sectionId, sectionTitle: section.title, key: section.key, repeat, occurrenceIndex, startBeat, endBeat: startBeat + occurrence.beats, startMs: 0, endMs: durationMs, durationQuarterBeats, meter: section.meter, bpm, tempoUnit: section.tempoUnit ?? "quarter", bar: Math.floor(sectionBeat / beatsPerBar(section.meter)) + 1, pickupBeats: repeat === 1 && occurrenceIndex === 0 ? section.pickupBeats ?? 0 : 0, ...(repeat === 1 && occurrenceIndex === 0 ? { manualPageBreakBefore: section.manualPageBreakBefore } : {}) });
        beat += occurrence.beats;
        sectionBeat += occurrence.beats;
      });
    }
    if (section.roadmap === "dal-segno" && !visitedDalSegno) {
      visitedDalSegno = true;
      sectionIndex = segnoIndex >= 0 ? segnoIndex : 0;
      continue;
    }
    if (section.roadmap === "to-coda" && visitedDalSegno && !jumpedToCoda && codaIndex >= 0) {
      jumpedToCoda = true;
      sectionIndex = codaIndex;
      continue;
    }
    if (section.roadmap === "fine" && visitedDalSegno) break;
    sectionIndex += 1;
  }
  if (sectionIndex < sections.length && sectionVisits >= MAX_SECTIONS * 3) truncated = true;
  // Timings above are section-local; recompute a continuous timeline when BPM
  // changes between sections while preserving exact beat boundaries.
  let elapsedMs = 0;
  output = output.map((occurrence) => {
    const durationMs = occurrence.endMs;
    const next = { ...occurrence, startMs: elapsedMs, endMs: elapsedMs + durationMs };
    elapsedMs += durationMs;
    return next;
  });
  const result = output as ExpandedOccurrence[] & { truncated?: boolean };
  if (truncated) result.truncated = true;
  return result;
};

/** Filter expanded occurrences by inclusive section-local bar range. An end of 0 means the section end. */
export function filterArrangementByBarRange<T extends { bar?: number }>(sequence: readonly T[], startBar: number, endBar: number) {
  const start = Math.max(1, Math.min(10_000, Math.floor(Number(startBar) || 1)));
  const end = Number(endBar) === 0 ? Number.POSITIVE_INFINITY : Math.max(start, Math.min(10_000, Math.floor(Number(endBar) || start)));
  return sequence.filter((item) => Number(item.bar) >= start && Number(item.bar) <= end);
}

/** Split print items at manual section starts and a bounded automatic page size. */
export function paginateArrangementItems<T extends { manualPageBreakBefore?: boolean }>(items: readonly T[], pageSize = 8) {
  const limit = Math.max(1, Math.min(40, Math.floor(Number(pageSize) || 8)));
  const pages: T[][] = [];
  let current: T[] = [];
  for (const item of items.slice(0, MAX_EXPANDED_OCCURRENCES)) {
    if (item.manualPageBreakBefore && current.length) { pages.push(current); current = []; }
    if (current.length >= limit) { pages.push(current); current = []; }
    current.push(item);
  }
  if (current.length) pages.push(current);
  return pages;
}

export const serializeArrangement = (value: unknown) => JSON.stringify(normalizeArrangement(value));

export const deserializeArrangement = (value: unknown): ChordChartArrangement => {
  if (typeof value !== "string") return normalizeArrangement(value);
  try { return normalizeArrangement(JSON.parse(value)); } catch { return normalizeArrangement(undefined); }
};

