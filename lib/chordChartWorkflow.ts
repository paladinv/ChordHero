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
};

export type ChordProDocument = {
  title?: string;
  key?: string;
  meter: string;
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
  let occurrenceNumber = 0;
  source.split(/\r?\n/).slice(0, MAX_CHORDPRO_LINES).forEach((raw, lineOffset) => {
    const line = lineOffset + 1;
    const directive = raw.match(/^\s*\{(title|t|key|k)\s*:\s*([^}]*)\}\s*$/i);
    if (directive) {
      const value = cleanText(directive[2], 120).trim();
      if (/^t(?:itle)?$/i.test(directive[1])) title = value || undefined;
      if (/^k(?:ey)?$/i.test(directive[1])) key = value || undefined;
    }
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
      const confidence: ChordProOccurrence["confidence"] = beatNumber > beatsPerBar
        ? "out-of-bar"
        : validTags.length > 1 ? "ambiguous" : "estimated";
      occurrenceNumber += 1;
      const result: ChordProOccurrence = {
        symbol: tag.symbol,
        line,
        column: tag.index + 1,
        occurrence: occurrenceNumber,
        bar: Math.floor((beatNumber - 1) / beatsPerBar) + 1,
        beat: ((beatNumber - 1) % beatsPerBar) + 1,
        confidence,
        lyricBefore: cleanText(prior).trim(),
        lyricAfter: cleanText(after).trim(),
      };
      occurrences.push(result);
      return [result];
    });
    const lyrics = cleanText(raw.replace(/\[[^\]]*\]/g, "")).trim();
    lines.push({ line, raw: cleanText(raw, 1000), lyrics, occurrences: lineOccurrences });
  });
  return { title, key, meter: safeMeter, lines, occurrences };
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
export type LocalChartProfile = { id: string; name: string; instrument: string; tuning: string; capo: number; handedness: "right" | "left"; comfort: LocalChartComfort; display: { textScale: "normal" | "large" | "xlarge"; highContrast: boolean; layout: "compact" | "full" } };
export const MAX_LOCAL_CHART_PROFILES = 8;

export function normalizeChartProfiles(value: unknown): LocalChartProfile[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_LOCAL_CHART_PROFILES).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<LocalChartProfile> & { display?: Partial<LocalChartProfile["display"]> };
    const id = cleanText(item.id, 80) || `profile-${index + 1}`;
    const name = cleanText(item.name, 60) || `Profile ${index + 1}`;
    const textScale = ["normal", "large", "xlarge"].includes(String(item.display?.textScale)) ? item.display?.textScale as LocalChartProfile["display"]["textScale"] : "normal";
    const handedness = item.handedness === "left" ? "left" : "right";
    const rawComfort = item.comfort && typeof item.comfort === "object" ? item.comfort as Partial<LocalChartComfort> : {};
    const legacyComfort = Number(item.comfort);
    const comfort = { maxFretSpan: Math.max(1, Math.min(7, Math.round(Number(rawComfort.maxFretSpan) || (Number.isFinite(legacyComfort) ? legacyComfort : 7)))), maxFretPosition: Math.max(1, Math.min(24, Math.round(Number(rawComfort.maxFretPosition) || 12))), avoidBarre: rawComfort.avoidBarre === true, avoidPinky: rawComfort.avoidPinky === true };
    return [{ id, name, instrument: cleanText(item.instrument, 60) || "guitar", tuning: cleanText(item.tuning, 80) || "standard", capo: Math.max(0, Math.min(24, Math.round(Number(item.capo) || 0))), handedness, comfort, display: { textScale, highContrast: item.display?.highContrast === true, layout: item.display?.layout === "compact" ? "compact" : "full" } }];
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

