/**
 * Pure, bounded helpers for the chart workflow.
 *
 * These types deliberately contain no File, Blob, AudioBuffer, React, or
 * storage references. A chart can therefore persist notation and timing
 * metadata without ever persisting raw audio.
 */

export type ChordProPosition = {
  line: number;
  column: number;
  occurrence: number;
  bar: number;
  beat: number;
  confidence: "estimated" | "ambiguous" | "out-of-bar";
};

export type ChordProOccurrence = ChordProPosition & {
  symbol: string;
  lyricBefore: string;
  lyricAfter: string;
};

export type ChordProLine = {
  line: number;
  raw: string;
  lyrics: string;
  occurrences: ChordProOccurrence[];
  section?: string;
  comment?: string;
  lyricLanes?: { lead?: string; harmony?: string; backing?: string };
  repeats?: number;
};

export type ChordProDocument = {
  title?: string;
  key?: string;
  meter: string;
  tempo?: number;
  capo?: number;
  lines: ChordProLine[];
  occurrences: ChordProOccurrence[];
};

const MAX_CHORDPRO_TEXT = 200_000;
const MAX_CHORDPRO_LINES = 2_000;
const MAX_CHORDPRO_OCCURRENCES = 500;
const MAX_TEXT = 240;

const cleanText = (value: unknown, max = MAX_TEXT) => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "";

export const normalizeWorkflowMeter = (value: unknown, fallback = "4/4") => {
  const match = cleanText(value, 20).match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
  if (!match) return fallback;
  const numerator = Math.max(1, Math.min(16, Number(match[1])));
  const denominator = [1, 2, 4, 8, 16].includes(Number(match[2])) ? Number(match[2]) : 4;
  return `${numerator}/${denominator}`;
};

const validSymbol = (value: string) => /^[A-G](?:#|b)?(?:m|min|maj7|dim|sus|add|7)?(?:\/[A-G](?:#|b)?)?$/.test(value);

/** Parse ChordPro while retaining lyric text and each source position. */
export function parseChordProDocument(input: string, meter = "4/4"): ChordProDocument {
  const source = typeof input === "string" ? input.slice(0, MAX_CHORDPRO_TEXT) : "";
  const safeMeter = normalizeWorkflowMeter(meter);
  const beatsPerBar = Math.max(1, Math.min(16, Number(safeMeter.split("/")[0]) || 4));
  const lines: ChordProLine[] = [];
  const occurrences: ChordProOccurrence[] = [];
  let title: string | undefined;
  let key: string | undefined;
  let tempo: number | undefined;
  let capo: number | undefined;
  let activeSection = "";
  let activeRepeats = 1;
  let safeMeterValue = safeMeter;
  let occurrenceNumber = 0;
  source.split(/\r?\n/).slice(0, MAX_CHORDPRO_LINES).forEach((raw, lineOffset) => {
    const line = lineOffset + 1;
    const directive = raw.match(/^\s*\{([a-z_]+)\s*(?::\s*([^}]*))?\}\s*$/i);
    let comment: string | undefined;
    let commentLane: { lane: "lead" | "harmony" | "backing"; text: string } | undefined;
    if (directive) {
      const name = directive[1].toLowerCase();
      const value = cleanText(directive[2] ?? "", 240).trim();
      if (name === "t" || name === "title") title = value || undefined;
      else if (name === "k" || name === "key") key = value || undefined;
      else if (name === "time" || name === "timesig" || name === "time_signature") safeMeterValue = normalizeWorkflowMeter(value, safeMeterValue);
      else if (name === "tempo") { const parsed = Number(value.match(/\d+(?:\.\d+)?/)?.[0]); if (Number.isFinite(parsed)) tempo = Math.max(30, Math.min(300, Math.round(parsed))); }
      else if (name === "capo") { const parsed = Number(value.match(/\d+/)?.[0]); if (Number.isFinite(parsed)) capo = Math.max(0, Math.min(24, Math.round(parsed))); }
      else if (["repeat", "repeats", "repeat_count", "start_of_repeat"].includes(name)) { const parsed = Number(value.match(/\d+/)?.[0] ?? 2); if (Number.isFinite(parsed)) activeRepeats = Math.max(1, Math.min(8, Math.round(parsed))); }
      else if (["start_of_verse", "begin_of_verse", "sov"].includes(name)) activeSection = value || "Verse";
      else if (["start_of_chorus", "begin_of_chorus", "soc"].includes(name)) activeSection = value || "Chorus";
      else if (["start_of_bridge", "begin_of_bridge", "sob"].includes(name)) activeSection = value || "Bridge";
      else if (["start_of_pre_chorus", "begin_of_pre_chorus"].includes(name)) activeSection = value || "Pre-Chorus";
      else if (["end_of_verse", "end_of_chorus", "end_of_bridge", "end_of_pre_chorus", "eov", "eoc", "eob", "end_of_tab"].includes(name)) { activeSection = ""; activeRepeats = 1; }
      else if (name === "end_of_repeat") activeRepeats = 1;
      else if (name === "comment" || name === "comment_italic" || name === "comment_box") {
        const lane = value.match(/^(lead|harmony|backing)\s*:\s*(.*)$/i);
        if (lane) commentLane = { lane: lane[1].toLowerCase() as "lead" | "harmony" | "backing", text: cleanText(lane[2], 240).trim() };
        else comment = value;
      }
    }
    if (commentLane) {
      const previousLine = lines.at(-1);
      if (previousLine?.occurrences.length) previousLine.lyricLanes = { ...previousLine.lyricLanes, [commentLane.lane]: commentLane.text };
    }
    const lineMeter = safeMeterValue;
    const activeBeatsPerBar = Math.max(1, Math.min(16, Number(lineMeter.split("/")[0]) || beatsPerBar));
    const tags = [...raw.matchAll(/\[([^\]]{1,64})\]/g)];
    const validTags = tags.flatMap((tag) => {
      const symbol = cleanText(tag[1], 64).trim();
      return validSymbol(symbol) ? [{ symbol, index: tag.index ?? 0 }] : [];
    });
    const lineOccurrences = validTags.flatMap((tag, index) => {
      if (occurrences.length >= MAX_CHORDPRO_OCCURRENCES) return [];
      const prior = raw.slice(0, tag.index).replace(/\[[^\]]*\]/g, "");
      const nextTag = validTags[index + 1]?.index ?? raw.length;
      const after = raw.slice(tag.index + tag.symbol.length + 2, nextTag).replace(/\[[^\]]*\]/g, "");
      const beatNumber = index + 1;
      const confidence: ChordProOccurrence["confidence"] = beatNumber > activeBeatsPerBar
        ? "out-of-bar"
        : validTags.length > 1 ? "ambiguous" : "estimated";
      occurrenceNumber += 1;
      const result: ChordProOccurrence = {
        symbol: tag.symbol,
        line,
        column: tag.index + 1,
        occurrence: occurrenceNumber,
        bar: Math.floor((beatNumber - 1) / activeBeatsPerBar) + 1,
        beat: ((beatNumber - 1) % activeBeatsPerBar) + 1,
        confidence,
        lyricBefore: cleanText(prior).trim(),
        lyricAfter: cleanText(after).trim(),
      };
      occurrences.push(result);
      return [result];
    });
    const lyrics = cleanText(raw.replace(/\[[^\]]*\]/g, "")).trim();
    lines.push({ line, raw: cleanText(raw, 1000), lyrics, occurrences: lineOccurrences, ...(activeSection ? { section: activeSection } : {}), ...(activeRepeats > 1 ? { repeats: activeRepeats } : {}), ...(comment ? { comment } : {}) });
  });
  return { title, key, meter: safeMeterValue, ...(tempo === undefined ? {} : { tempo }), ...(capo === undefined ? {} : { capo }), lines, occurrences };
}

export type ChordProConcernSummary = { total: number; ambiguous: number; outOfBar: number; estimated: number; lines: number[] };

export function summarizeChordProConcerns(document: Pick<ChordProDocument, "occurrences">): ChordProConcernSummary {
  const occurrences = document.occurrences.slice(0, MAX_CHORDPRO_OCCURRENCES);
  return {
    total: occurrences.length,
    ambiguous: occurrences.filter((item) => item.confidence === "ambiguous").length,
    outOfBar: occurrences.filter((item) => item.confidence === "out-of-bar").length,
    estimated: occurrences.filter((item) => item.confidence === "estimated").length,
    lines: Array.from(new Set(occurrences.filter((item) => item.confidence !== "estimated").map((item) => item.line))).slice(0, 80),
  };
}

export type ChordProAlignmentIssue = {
  kind: "orphaned-lyric" | "invalid-position" | "out-of-order";
  line: number;
  occurrence?: number;
  message: string;
};

/**
 * Find source-position problems without changing the imported document. This
 * is intentionally a small, user-actionable diagnostic: callers can link to
 * `line` and `occurrence` in their own preview without doing work in render
 * loops or silently rewriting source text.
 */
export function summarizeChordProAlignment(document: Pick<ChordProDocument, "lines" | "occurrences">) {
  const issues: ChordProAlignmentIssue[] = [];
  document.lines.slice(0, MAX_CHORDPRO_LINES).forEach((line) => {
    if (!line.occurrences.length && line.lyrics.trim()) {
      issues.push({ kind: "orphaned-lyric", line: line.line, message: `Line ${line.line} has lyric text but no chord occurrence.` });
    }
    let previousColumn = 0;
    line.occurrences.slice(0, MAX_CHORDPRO_OCCURRENCES).forEach((occurrence) => {
      if (!Number.isInteger(occurrence.column) || occurrence.column < 1) {
        issues.push({ kind: "invalid-position", line: line.line, occurrence: occurrence.occurrence, message: `${occurrence.symbol} has no valid source column.` });
      } else if (occurrence.column <= previousColumn) {
        issues.push({ kind: "out-of-order", line: line.line, occurrence: occurrence.occurrence, message: `${occurrence.symbol} is out of source-column order on line ${line.line}.` });
      }
      previousColumn = Math.max(previousColumn, Number(occurrence.column) || 0);
    });
  });
  return {
    issues: issues.slice(0, 160),
    orphanedLyrics: issues.filter((issue) => issue.kind === "orphaned-lyric").length,
    invalidPositions: issues.filter((issue) => issue.kind === "invalid-position").length,
    outOfOrder: issues.filter((issue) => issue.kind === "out-of-order").length,
    lines: Array.from(new Set(issues.map((issue) => issue.line))).slice(0, 80),
  };
}

/**
 * Rebuild one ChordPro source line after explicit position corrections. Tags
 * are moved relative to the lyric-only stream, so `[C]hello` nudged later
 * becomes `h[C]ello`; lyric characters and tag order are never discarded.
 */
export function correctChordProSourceLine(raw: string, occurrences: readonly Pick<ChordProOccurrence, "symbol" | "column" | "occurrence">[], offsets: Record<number, number> = {}) {
  const source = typeof raw === "string" ? raw : "";
  const tags = occurrences.slice(0, MAX_CHORDPRO_OCCURRENCES).map((occurrence, index) => {
    const start = Math.max(0, Math.min(source.length, Math.round(Number(occurrence.column) || 1) - 1));
    const lyricIndex = source.slice(0, start).replace(/\[[^\]]*\]/g, "").length;
    const offset = Math.max(-MAX_TEXT, Math.min(MAX_TEXT, Math.round(Number(offsets[occurrence.occurrence]) || 0)));
    return { symbol: occurrence.symbol, occurrence: occurrence.occurrence, lyricIndex: Math.max(0, lyricIndex + offset), index };
  });
  if (!tags.length) return source;
  const lyrics = source.replace(/\[[^\]]*\]/g, "");
  const ordered = [...tags].sort((left, right) => left.lyricIndex - right.lyricIndex || left.index - right.index);
  let output = "";
  let lyricIndex = 0;
  ordered.forEach((tag) => {
    const target = Math.min(lyrics.length, Math.max(0, tag.lyricIndex));
    output += lyrics.slice(lyricIndex, target);
    output += `[${tag.symbol}]`;
    lyricIndex = target;
  });
  return output + lyrics.slice(lyricIndex);
}

export type ChartAnchorValidationIssue = {
  kind: "invalid" | "duplicate" | "out-of-order";
  index: number;
  sectionId?: string;
  message: string;
};

/** Validate raw anchors before normalizeChartAnchors sorts/deduplicates them. */
export function validateChartAnchors(value: unknown) {
  const source = Array.isArray(value) ? value.slice(0, MAX_CHART_ANCHORS) : [];
  const issues: ChartAnchorValidationIssue[] = [];
  const seen = new Set<string>();
  let previousAudio = -Infinity;
  let previousSection = "";
  let previousBar = 0;
  let previousOccurrence = 0;
  source.forEach((raw, index) => {
    if (!raw || typeof raw !== "object") {
      issues.push({ kind: "invalid", index, message: "Anchor is not an object." });
      return;
    }
    const item = raw as Partial<ChartTimeAnchor>;
    const sectionId = cleanText(item.sectionId, 80).trim();
    const bar = Number(item.bar);
    const occurrence = Number(item.occurrence);
    const audioSeconds = Number(item.audioSeconds);
    if (!sectionId || !Number.isFinite(bar) || !Number.isFinite(occurrence) || !Number.isFinite(audioSeconds) || bar < 1 || occurrence < 1 || audioSeconds < 0 || audioSeconds > 86_400) {
      issues.push({ kind: "invalid", index, sectionId: sectionId || undefined, message: `Anchor ${index + 1} needs a section, positive bar/occurrence, and time from 0 to 24 hours.` });
      return;
    }
    const key = `${sectionId}:${Math.round(bar)}:${Math.round(occurrence)}`;
    if (seen.has(key)) issues.push({ kind: "duplicate", index, sectionId, message: `Anchor ${key} is duplicated.` });
    seen.add(key);
    if (audioSeconds < previousAudio) issues.push({ kind: "out-of-order", index, sectionId, message: `Anchor ${key} moves backward in audio time.` });
    const roundedBar = Math.round(bar);
    const roundedOccurrence = Math.round(occurrence);
    if (previousSection === sectionId && (roundedBar < previousBar || (roundedBar === previousBar && roundedOccurrence < previousOccurrence))) issues.push({ kind: "out-of-order", index, sectionId, message: `Anchor ${key} is out of chart order within this section.` });
    previousAudio = audioSeconds;
    previousSection = sectionId;
    previousBar = roundedBar;
    previousOccurrence = roundedOccurrence;
  });
  return { valid: issues.length === 0, issues: issues.slice(0, 160), invalid: issues.filter((issue) => issue.kind === "invalid").length, duplicates: issues.filter((issue) => issue.kind === "duplicate").length, outOfOrder: issues.filter((issue) => issue.kind === "out-of-order").length };
}

export type ChartExportFormat = "json" | "chordpro" | "musicxml";
export type ChartExportFidelity = { format: ChartExportFormat; label: string; preserves: string[]; omits: string[] };

/** Keep export promises explicit and comparable in the UI. */
export function chartExportFidelity(format: ChartExportFormat, context: boolean | { hasArrangement?: boolean; hasLyrics?: boolean; hasSourcePositions?: boolean } = true): ChartExportFidelity {
  const details = typeof context === "boolean" ? { hasArrangement: context, hasLyrics: context, hasSourcePositions: context } : context;
  if (format === "chordpro") return { format, label: "ChordPro", preserves: ["chord symbols", ...(details.hasLyrics ? ["lyrics"] : []), ...(details.hasArrangement ? ["line spacing"] : []), ...(details.hasSourcePositions ? ["corrected source chord positions"] : []), "title and key metadata"], omits: [details.hasLyrics ? "" : "lyrics", details.hasSourcePositions ? "" : "source chord positions", "voicing diagrams", "practice history and comfort ratings", "audio anchors and session media", "per-occurrence durations outside ChordPro source"].filter(Boolean) };
  if (format === "musicxml") return { format, label: "MusicXML", preserves: ["timed harmony symbols", "key, meter, section marks, and tempo", ...(details.hasLyrics ? ["lyric text attached to chord occurrences"] : []), "full local chart data in a Chord Hero round-trip extension"], omits: ["voicing diagrams in standard MusicXML readers", "raw backing audio and session media", "device-only profiles and browser UI state"] };
  return { format, label: "Chart JSON", preserves: ["saved chart settings and selected shapes", "arrangement, lyrics, cues, durations, anchors, and bounded history"], omits: ["local player profiles", "session-only audio/video and raw backing audio", "browser-only UI state"] };
}

export type ChartFilterSnapshot = {
  root: string; difficulty: string; quality: string; position: string; characteristic: string;
  functionKey: string; functionRole: string; search: string; melodyFilter: string;
  melodyNote: string; bassFilter: string; comfortFilter: string; essentialOnly: boolean;
};
export type SavedChartFilterView = { id: string; name: string; updatedAt: string; filters: ChartFilterSnapshot };
export const MAX_SAVED_CHART_FILTER_VIEWS = 8;

/** Small, device-local library queries; intentionally separate from saved chart content. */
export function normalizeSavedChartFilterViews(value: unknown): SavedChartFilterView[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_SAVED_CHART_FILTER_VIEWS).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<SavedChartFilterView>;
    const filters = item.filters && typeof item.filters === "object" ? item.filters as Partial<ChartFilterSnapshot> : {};
    const updatedAt = typeof item.updatedAt === "string" && Number.isFinite(Date.parse(item.updatedAt)) ? new Date(item.updatedAt).toISOString() : "";
    const id = cleanText(item.id, 80).trim() || `chart-filter-view-${index + 1}`;
    const name = cleanText(item.name, 60).trim() || `Filter view ${index + 1}`;
    return [{ id, name, updatedAt, filters: {
      root: cleanText(filters.root, 40) || "all", difficulty: cleanText(filters.difficulty, 40) || "all",
      quality: cleanText(filters.quality, 80) || "all", position: cleanText(filters.position, 40) || "all",
      characteristic: cleanText(filters.characteristic, 40) || "all", functionKey: cleanText(filters.functionKey, 40) || "G",
      functionRole: cleanText(filters.functionRole, 40) || "all", search: cleanText(filters.search, 60).trim(),
      melodyFilter: cleanText(filters.melodyFilter, 24) || "all", melodyNote: cleanText(filters.melodyNote, 8),
      bassFilter: cleanText(filters.bassFilter, 8) || "all", comfortFilter: cleanText(filters.comfortFilter, 24) || "all",
      essentialOnly: filters.essentialOnly !== false,
    } }];
  });
}

export function upsertSavedChartFilterView(views: readonly SavedChartFilterView[], view: SavedChartFilterView) {
  const normalized = normalizeSavedChartFilterViews([view])[0];
  if (!normalized) return normalizeSavedChartFilterViews(views);
  return [normalized, ...normalizeSavedChartFilterViews(views).filter((item) => item.id !== normalized.id)].slice(0, MAX_SAVED_CHART_FILTER_VIEWS);
}

export type MergeableChartContent = {
  selectedIds: string[];
  annotations: Record<string, unknown>;
  cardAnnotations: Record<string, unknown>;
  sectionCues?: Record<string, unknown>;
  tags?: string[];
  recognitionMisses?: Record<string, number>;
  arrangement?: { sections?: Array<{ id?: string; title: string; chords: string[]; [key: string]: unknown }>; [key: string]: unknown } | null;
};

/**
 * Non-destructive import merge: existing values win on collisions, while new
 * card ids, tags, missing annotations, cues, and uniquely named sections are
 * added. Arrangement metadata/settings are retained from the existing chart.
 */
export function mergeImportedChartContent<T extends MergeableChartContent>(existing: T, incoming: T): T {
  const existingSections = existing.arrangement?.sections ?? [];
  const incomingSections = incoming.arrangement?.sections ?? [];
  const sectionKey = (section: { id?: string; title: string }) => (section.id || section.title).trim().toLocaleLowerCase();
  const existingKeys = new Set(existingSections.map(sectionKey));
  const addedSections = incomingSections.filter((section) => {
    const key = sectionKey(section);
    if (existingKeys.has(key)) return false;
    existingKeys.add(key);
    return true;
  });
  const arrangement = existing.arrangement
    ? { ...incoming.arrangement, ...existing.arrangement, sections: [...existingSections, ...addedSections].slice(0, 80) }
    : incoming.arrangement ?? null;
  const annotations = { ...incoming.annotations, ...existing.annotations };
  for (const [key, value] of Object.entries(incoming.annotations)) if (annotations[key] === "" || annotations[key] === null || annotations[key] === undefined) annotations[key] = value;
  const cardAnnotations = { ...(incoming.cardAnnotations ?? {}), ...(existing.cardAnnotations ?? {}) };
  const sectionCues = { ...(incoming.sectionCues ?? {}), ...(existing.sectionCues ?? {}) };
  const recognitionMisses = { ...(incoming.recognitionMisses ?? {}), ...(existing.recognitionMisses ?? {}) };
  for (const [key, count] of Object.entries(incoming.recognitionMisses ?? {})) recognitionMisses[key] = Math.max(Number(recognitionMisses[key]) || 0, Number(count) || 0);
  return {
    ...incoming,
    ...existing,
    selectedIds: Array.from(new Set([...existing.selectedIds, ...incoming.selectedIds])).slice(0, 240),
    annotations,
    cardAnnotations,
    sectionCues,
    tags: Array.from(new Set([...(existing.tags ?? []), ...(incoming.tags ?? [])])).slice(0, 80),
    recognitionMisses,
    arrangement,
  } as T;
}

export type ShapeRankingFactorInput = { preferred?: boolean; avoided?: boolean; transitionScore?: number | null; comfortRating?: number | null; comfortScore?: number | null; skillScore?: number | null };
export function explainShapeRankingFactors(input: ShapeRankingFactorInput) {
  const factors: Array<{ label: string; detail: string }> = [];
  if (input.preferred) factors.push({ label: "Preferred", detail: "−100 ranking bonus" });
  if (input.avoided) factors.push({ label: "Avoided", detail: "+100 penalty; shape remains visible" });
  if (input.transitionScore !== undefined && input.transitionScore !== null) factors.push({ label: "Transition", detail: `${Math.round(input.transitionScore)}/100 movement cost` });
  if (input.comfortRating !== undefined && input.comfortRating !== null) factors.push({ label: "Comfort", detail: `${Math.round(input.comfortRating)}/5 rating → ${Math.round(-input.comfortRating * 10)} ranking points` });
  else if (input.comfortScore !== undefined && input.comfortScore !== null) factors.push({ label: "Comfort", detail: `${Math.round(input.comfortScore)} ranking points` });
  if (input.skillScore !== undefined && input.skillScore !== null) factors.push({ label: "Skill", detail: `${Math.round(input.skillScore)} skill-fit score` });
  return factors;
}

export const CHART_BACKUP_SCHEMA = "chord-hero.chart-backup.v1";
export const MAX_CHART_BACKUP_CHARTS = 20;
export function buildChartBackup(charts: unknown, exportedAt = new Date().toISOString()) {
  const safeCharts = Array.isArray(charts) ? charts.slice(0, MAX_CHART_BACKUP_CHARTS) : [];
  return { schema: CHART_BACKUP_SCHEMA, exportedAt: cleanText(exportedAt, 40), scope: "charts-only" as const, charts: safeCharts, exclusions: ["local player profiles", "session-only audio/video", "raw backing audio"] as const };
}
export function inspectChartBackup(value: unknown) {
  const item = value && typeof value === "object" ? value as { schema?: unknown; charts?: unknown } : {};
  const charts = Array.isArray(item.charts) ? item.charts.slice(0, MAX_CHART_BACKUP_CHARTS) : [];
  const compatible = item.schema === CHART_BACKUP_SCHEMA || item.schema === "chord-hero.local-chart-package.v1";
  return { compatible, charts, chartCount: charts.length, invalidEnvelope: !compatible || !Array.isArray(item.charts), hasProfiles: false, hasAudio: false };
}

export type ChartAnchorKey = { sectionId: string; bar: number; occurrence: number };
export type ChartTimeAnchor = ChartAnchorKey & { audioSeconds: number; label?: string };

export const MAX_CHART_ANCHORS = 160;

export function normalizeChartAnchors(value: unknown): ChartTimeAnchor[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(0, MAX_CHART_ANCHORS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<ChartTimeAnchor>;
    const sectionId = cleanText(item.sectionId, 80).trim();
    const bar = Math.max(1, Math.min(10_000, Math.round(Number(item.bar))));
    const occurrence = Math.max(1, Math.min(10_000, Math.round(Number(item.occurrence))));
    const audioSeconds = Number(item.audioSeconds);
    if (!sectionId || !Number.isFinite(bar) || !Number.isFinite(occurrence) || !Number.isFinite(audioSeconds) || audioSeconds < 0 || audioSeconds > 86_400) return [];
    const key = `${sectionId}:${bar}:${occurrence}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const label = cleanText(item.label, 80);
    return [{ sectionId, bar, occurrence, audioSeconds: Math.round(audioSeconds * 1000) / 1000, ...(label ? { label } : {}) }];
  }).sort((a, b) => a.audioSeconds - b.audioSeconds || a.sectionId.localeCompare(b.sectionId) || a.bar - b.bar || a.occurrence - b.occurrence);
}

export function serializeChartAnchors(value: unknown) {
  return JSON.stringify(normalizeChartAnchors(value));
}

/** Map a chart occurrence to an audio offset using only session-provided anchors. */
export function audioOffsetForOccurrence(occurrence: ChartAnchorKey, anchors: readonly ChartTimeAnchor[]) {
  const normalized = normalizeChartAnchors(anchors);
  if (!normalized.length) return null;
  const exact = normalized.find((anchor) => anchor.sectionId === occurrence.sectionId && anchor.bar === occurrence.bar && anchor.occurrence === occurrence.occurrence);
  if (exact) return exact.audioSeconds;
  const sameSection = normalized.filter((anchor) => anchor.sectionId === occurrence.sectionId).sort((a, b) => a.bar - b.bar || a.occurrence - b.occurrence);
  if (!sameSection.length) return null;
  const before = [...sameSection].reverse().find((anchor) => anchor.bar < occurrence.bar || (anchor.bar === occurrence.bar && anchor.occurrence < occurrence.occurrence));
  const after = sameSection.find((anchor) => anchor.bar > occurrence.bar || (anchor.bar === occurrence.bar && anchor.occurrence > occurrence.occurrence));
  if (!before) return after?.audioSeconds ?? null;
  if (!after) return before.audioSeconds;
  const left = before.bar * 1000 + before.occurrence;
  const right = after.bar * 1000 + after.occurrence;
  const point = occurrence.bar * 1000 + occurrence.occurrence;
  const ratio = right === left ? 0 : Math.max(0, Math.min(1, (point - left) / (right - left)));
  return before.audioSeconds + (after.audioSeconds - before.audioSeconds) * ratio;
}

/** Build a bounded lookup once when the rehearsal timeline or anchors change. */
export function buildAudioEventOffsets(events: readonly ChartAnchorKey[], anchors: readonly ChartTimeAnchor[]) {
  const normalized = normalizeChartAnchors(anchors);
  return events.slice(0, 512).map((event) => audioOffsetForOccurrence(event, normalized));
}

/** Select the latest interpolated event at or before the current audio time. */
export function eventIndexForAudioTime(offsets: readonly (number | null)[], audioSeconds: number) {
  if (!Number.isFinite(audioSeconds)) return -1;
  let selected = -1;
  for (let index = 0; index < offsets.length; index += 1) {
    const offset = offsets[index];
    if (offset !== null && offset <= audioSeconds) selected = index;
  }
  return selected;
}

export type RhythmAction = "down" | "up" | "accented-down" | "accented-up" | "rest";
export type OccurrenceRhythm = { sectionId: string; bar: number; occurrence: number; actions: RhythmAction[] };

export const DEFAULT_RHYTHM_ACTIONS: RhythmAction[] = ["down", "up", "down", "up"];

export function normalizeRhythmActions(value: unknown, fallback: readonly RhythmAction[] = DEFAULT_RHYTHM_ACTIONS): RhythmAction[] {
  const valid: RhythmAction[] = ["down", "up", "accented-down", "accented-up", "rest"];
  const source = Array.isArray(value) ? value : fallback;
  const result = source.filter((item): item is RhythmAction => valid.includes(item as RhythmAction)).slice(0, 64);
  return result.length ? result : [...fallback];
}

/** Repeat an occurrence pattern over its written duration; global rhythm is fallback. */
export function rhythmActionsForOccurrence(occurrence: { sectionId: string; bar: number; occurrence: number; durationBeats: number }, overrides: readonly OccurrenceRhythm[], globalPattern: readonly RhythmAction[] = DEFAULT_RHYTHM_ACTIONS) {
  const override = overrides.find((item) => item.sectionId === occurrence.sectionId && item.bar === occurrence.bar && item.occurrence === occurrence.occurrence);
  const pattern = normalizeRhythmActions(override?.actions, globalPattern);
  const count = Math.max(1, Math.min(512, Math.ceil(Math.max(0.125, occurrence.durationBeats) * 2)));
  return Array.from({ length: count }, (_, index) => pattern[index % pattern.length]);
}

export type ShapePreference = { prefer: string[]; avoid: string[] };

export function normalizeShapePreference(value: unknown): ShapePreference {
  const source = value && typeof value === "object" ? value as Partial<ShapePreference> : {};
  const clean = (items: unknown) => Array.isArray(items) ? Array.from(new Set(items.flatMap((item) => typeof item === "string" ? [item.trim().slice(0, 120)] : []).filter(Boolean))).slice(0, 80) : [];
  return { prefer: clean(source.prefer), avoid: clean(source.avoid) };
}

/** Lower score ranks first. Avoid is a penalty (never a filter), prefer is a bonus. */
export function rankShapesWithPreference<T extends { id: string }>(entries: readonly T[], preference: ShapePreference, score: (entry: T) => number = () => 0) {
  const normalized = normalizeShapePreference(preference);
  return [...entries].sort((a, b) => (score(a) - (normalized.prefer.includes(a.id) ? 100 : 0) + (normalized.avoid.includes(a.id) ? 100 : 0)) - (score(b) - (normalized.prefer.includes(b.id) ? 100 : 0) + (normalized.avoid.includes(b.id) ? 100 : 0)) || a.id.localeCompare(b.id));
}

export type TransitionOutcome = "clean" | "needs-work" | "missed";
export type TransitionHistoryItem = { id: string; from: string; to: string; outcome: TransitionOutcome; tempo: number; durationMs?: number; at: string };
export const MAX_TRANSITION_HISTORY = 240;

export function normalizeTransitionHistory(value: unknown): TransitionHistoryItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_TRANSITION_HISTORY).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<TransitionHistoryItem>;
    if (typeof item.from !== "string" || typeof item.to !== "string" || !["clean", "needs-work", "missed"].includes(String(item.outcome))) return [];
    const at = typeof item.at === "string" && Number.isFinite(Date.parse(item.at)) ? new Date(item.at).toISOString() : "";
    if (!at) return [];
    const durationMs = Number(item.durationMs);
    return [{ id: cleanText(item.id, 80) || `transition-${at}`, from: cleanText(item.from, 80), to: cleanText(item.to, 80), outcome: item.outcome as TransitionOutcome, tempo: Math.max(30, Math.min(300, Math.round(Number(item.tempo) || 80))), ...(Number.isFinite(durationMs) ? { durationMs: Math.max(0, Math.min(120_000, Math.round(durationMs))) } : {}), at }];
  });
}

export function summarizeTransitionTrend(value: unknown) {
  const items = normalizeTransitionHistory(value);
  if (!items.length) return { state: "low-data" as const, count: 0, recent: null as number | null, trend: "none" as const };
  const recent = items.slice(-12);
  const success = (item: TransitionHistoryItem) => item.outcome === "clean" ? 1 : item.outcome === "needs-work" ? 0.5 : 0;
  const recentScore = recent.reduce((sum, item) => sum + success(item), 0) / recent.length;
  const older = items.slice(Math.max(0, items.length - 24), Math.max(0, items.length - 12));
  const olderScore = older.length ? older.reduce((sum, item) => sum + success(item), 0) / older.length : null;
  const timed = recent.filter((item) => item.durationMs !== undefined);
  const priorTimed = items.slice(Math.max(0, items.length - 24), Math.max(0, items.length - 12)).filter((item) => item.durationMs !== undefined);
  const recentTimingMs = timed.length ? Math.round(timed.reduce((sum, item) => sum + (item.durationMs ?? 0), 0) / timed.length) : null;
  const priorTimingMs = priorTimed.length ? priorTimed.reduce((sum, item) => sum + (item.durationMs ?? 0), 0) / priorTimed.length : null;
  return { state: items.length < 5 ? "low-data" as const : "tracked" as const, count: items.length, recent: Math.round(recentScore * 100), trend: olderScore === null ? "new" as const : recentScore > olderScore + 0.08 ? "improving" as const : recentScore < olderScore - 0.08 ? "declining" as const : "steady" as const, recentTimingMs, timingTrend: priorTimingMs === null || recentTimingMs === null ? "none" as const : recentTimingMs < priorTimingMs - 40 ? "faster" as const : recentTimingMs > priorTimingMs + 40 ? "slower" as const : "steady" as const };
}

export type LocalChartComfort = { maxFretSpan: number; maxFretPosition: number; avoidBarre: boolean; avoidPinky: boolean };
export type LocalChartProfile = { id: string; name: string; instrument: string; tuning: string; capo: number; handedness: "right" | "left"; comfort: LocalChartComfort; display: { textScale: "normal" | "large" | "xlarge"; highContrast: boolean; layout: "compact" | "full" }; presentation: { spellingPreference: "key-aware" | "sharp" | "flat" | "both"; paperSize: "letter" | "a4"; printMargin: "narrow" | "normal" | "wide"; columns: 2 | 3; nashville: boolean; printLayout: "compact" | "full"; exportFormat: "json" | "chordpro" | "musicxml" } };
export const MAX_LOCAL_CHART_PROFILES = 8;

export function normalizeChartProfiles(value: unknown): LocalChartProfile[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_LOCAL_CHART_PROFILES).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<LocalChartProfile> & { display?: Partial<LocalChartProfile["display"]>; presentation?: Partial<LocalChartProfile["presentation"]> };
    const id = cleanText(item.id, 80) || `profile-${index + 1}`;
    const name = cleanText(item.name, 60) || `Profile ${index + 1}`;
    const textScale = ["normal", "large", "xlarge"].includes(String(item.display?.textScale)) ? item.display?.textScale as LocalChartProfile["display"]["textScale"] : "normal";
    const handedness = item.handedness === "left" ? "left" : "right";
    const rawComfort = item.comfort && typeof item.comfort === "object" ? item.comfort as Partial<LocalChartComfort> : {};
    const legacyComfort = Number(item.comfort);
    const comfort = { maxFretSpan: Math.max(1, Math.min(7, Math.round(Number(rawComfort.maxFretSpan) || (Number.isFinite(legacyComfort) ? legacyComfort : 7)))), maxFretPosition: Math.max(1, Math.min(24, Math.round(Number(rawComfort.maxFretPosition) || 12))), avoidBarre: rawComfort.avoidBarre === true, avoidPinky: rawComfort.avoidPinky === true };
    const presentation: Partial<LocalChartProfile["presentation"]> = item.presentation ?? {};
    return [{ id, name, instrument: cleanText(item.instrument, 60) || "guitar", tuning: cleanText(item.tuning, 80) || "standard", capo: Math.max(0, Math.min(24, Math.round(Number(item.capo) || 0))), handedness, comfort, display: { textScale, highContrast: item.display?.highContrast === true, layout: item.display?.layout === "compact" ? "compact" : "full" }, presentation: { spellingPreference: ["key-aware", "sharp", "flat", "both"].includes(String(presentation.spellingPreference)) ? presentation.spellingPreference as LocalChartProfile["presentation"]["spellingPreference"] : "key-aware", paperSize: presentation.paperSize === "a4" ? "a4" : "letter", printMargin: ["narrow", "normal", "wide"].includes(String(presentation.printMargin)) ? presentation.printMargin as LocalChartProfile["presentation"]["printMargin"] : "normal", columns: Number(presentation.columns) === 2 ? 2 : 3, nashville: presentation.nashville === true, printLayout: presentation.printLayout === "compact" ? "compact" : (item.display?.layout === "compact" ? "compact" : "full"), exportFormat: ["json", "chordpro", "musicxml"].includes(String(presentation.exportFormat)) ? presentation.exportFormat as LocalChartProfile["presentation"]["exportFormat"] : "json" } }];
  });
}

export function upsertChartProfile(profiles: readonly LocalChartProfile[], profile: LocalChartProfile) {
  const next = normalizeChartProfiles(profiles);
  const normalized = normalizeChartProfiles([profile])[0];
  if (!normalized) return next;
  const without = next.filter((item) => item.id !== normalized.id);
  return [normalized, ...without].slice(0, MAX_LOCAL_CHART_PROFILES);
}

/** Normalize the fields introduced by SavedChart v6 without knowing UI state. */
export function migrateChartV6Fields(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  return {
    ...item,
    version: 6,
    timingAnchors: normalizeChartAnchors(item.timingAnchors),
    occurrenceRhythm: Array.isArray(item.occurrenceRhythm) ? item.occurrenceRhythm.slice(0, 160) : [],
    shapePreferences: normalizeShapePreference(item.shapePreferences),
    transitionHistory: normalizeTransitionHistory(item.transitionHistory),
  };
}

/** Normalize the optional, locally authored fields introduced in SavedChart v7. */
export function migrateChartV7Fields(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Record<string, unknown>;
  const intentionalHarmonyKeys = Array.isArray(item.intentionalHarmonyKeys)
    ? Array.from(new Set(item.intentionalHarmonyKeys.filter((key): key is string => typeof key === "string").map((key) => cleanText(key, 100).trim()).filter(Boolean))).slice(0, 256)
    : [];
  return { ...item, version: 7, intentionalHarmonyKeys };
}

