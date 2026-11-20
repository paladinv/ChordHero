import { CHORD_QUALITIES } from "./chordQualities.ts";

const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const INTERVAL_NAMES = ["Root", "b2", "2 / 9", "b3", "3", "4 / 11", "b5", "5", "b6", "6 / 13", "b7", "7"];
const MAX_PACK_BYTES = 256_000;
const cleanText = (value: unknown, limit: number) => typeof value === "string" ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, limit) : "";
const PACK_INSTRUMENTS = new Set(["guitar", "ukulele", "baritone-guitar", "seven-string", "mandolin", "banjo", "bass", "five-string-bass"]);

export type ChordCatalogPackEntry = {
  name: string;
  root: string;
  quality: string;
  qualityLabel: string;
  frets: number[];
  fingers: Array<number | null>;
  tuning: string[];
  capo: number;
  instrument?: string;
  contributor?: string;
  source?: string;
  sourceUrl?: string;
  license?: string;
};
export type ChordCatalogPack = { format: "chord-hero-chord-pack"; schemaVersion: 1; exportedAt: string; entries: ChordCatalogPackEntry[] };

export function normalizeFormulaIntervals(value: readonly number[]): number[] | null {
  if (!Array.isArray(value) || value.length < 3 || value.length > 8 || value.some((n) => !Number.isInteger(n) || n < 0 || n > 24)) return null;
  const intervals = [...new Set(value.map((n) => n % 12))].sort((a, b) => a - b);
  return intervals.length >= 3 && intervals.includes(0) ? intervals : null;
}

export function formulaNoteNames(root: string, intervals: readonly number[]) {
  const pitch = NOTE_PITCH[root];
  if (pitch === undefined) return [];
  return intervals.map((interval) => SHARP_NOTES[(pitch + interval) % 12]);
}

export function matchingChordQuality(intervals: readonly number[]) {
  const normalized = normalizeFormulaIntervals(intervals);
  if (!normalized) return null;
  return CHORD_QUALITIES.find((quality) => {
    const candidate = [...new Set(quality.intervals.map((interval) => interval % 12))].sort((a, b) => a - b);
    return candidate.length === normalized.length && candidate.every((interval, index) => interval === normalized[index]);
  }) ?? null;
}

export function formulaIntervalLabels(intervals: readonly number[]) {
  return intervals.map((interval) => INTERVAL_NAMES[interval % 12] ?? `+${interval}`);
}

export function exportChordCatalogPack(entries: readonly ChordCatalogPackEntry[], now = new Date().toISOString()): ChordCatalogPack {
  return {
    format: "chord-hero-chord-pack", schemaVersion: 1, exportedAt: now,
    entries: entries.slice(0, 200).map((entry) => ({
      name: cleanText(entry.name, 80), root: cleanText(entry.root, 4), quality: cleanText(entry.quality, 48), qualityLabel: cleanText(entry.qualityLabel, 48),
      frets: entry.frets.slice(0, 7).map((fret) => Math.max(-1, Math.min(24, Math.round(fret)))),
      fingers: entry.fingers.slice(0, 7).map((finger) => finger === null ? null : Math.max(1, Math.min(4, Math.round(finger)))),
      tuning: entry.tuning.slice(0, 7).map((note) => cleanText(note, 4)), capo: Math.max(0, Math.min(24, Math.round(entry.capo))),
      instrument: PACK_INSTRUMENTS.has(entry.instrument ?? "") ? entry.instrument : undefined,
      contributor: cleanText(entry.contributor, 80) || undefined, source: cleanText(entry.source, 200) || undefined, sourceUrl: /^https?:\/\//i.test(entry.sourceUrl ?? "") ? cleanText(entry.sourceUrl, 200) : undefined, license: cleanText(entry.license, 80) || undefined
    }))
  };
}

export function importChordCatalogPack(value: unknown): { pack: ChordCatalogPack | null; error?: string; rejectedEntries: number } {
  let json = "";
  try { json = JSON.stringify(value) ?? ""; } catch { return { pack: null, error: "Chord pack is not valid JSON data.", rejectedEntries: 0 }; }
  if (!json || json.length > MAX_PACK_BYTES) return { pack: null, error: "Chord pack is empty or exceeds the 256 KB limit.", rejectedEntries: 0 };
  if (!value || typeof value !== "object" || Array.isArray(value)) return { pack: null, error: "Invalid chord pack.", rejectedEntries: 0 };
  const raw = value as Record<string, unknown>;
  if (raw.format !== "chord-hero-chord-pack" || raw.schemaVersion !== 1 || !Array.isArray(raw.entries) || raw.entries.length > 200) return { pack: null, error: "Unsupported chord-pack format or version.", rejectedEntries: 0 };
  const entries: ChordCatalogPackEntry[] = [];
  for (const item of raw.entries) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const row = item as Record<string, unknown>;
    const frets = row.frets, fingers = row.fingers, tuning = row.tuning;
    const quality = CHORD_QUALITIES.find((candidate) => candidate.id === row.quality);
    const valid = typeof row.name === "string" && row.name.length <= 80 && typeof row.root === "string" && NOTE_PITCH[row.root] !== undefined && quality &&
      Array.isArray(frets) && frets.length >= 4 && frets.length <= 7 && frets.every((fret) => Number.isInteger(fret) && (fret as number) >= -1 && (fret as number) <= 24) &&
      Array.isArray(fingers) && fingers.length === frets.length && fingers.every((finger) => finger === null || [1, 2, 3, 4].includes(finger as number)) &&
      Array.isArray(tuning) && tuning.length === frets.length && tuning.every((note) => typeof note === "string" && NOTE_PITCH[note] !== undefined) &&
      Number.isInteger(row.capo) && (row.capo as number) >= 0 && (row.capo as number) <= 24;
    if (!valid || (row.instrument !== undefined && !PACK_INSTRUMENTS.has(String(row.instrument)))) continue;
    entries.push({ name: cleanText(row.name, 80), root: row.root as string, quality: quality!.id, qualityLabel: cleanText(row.qualityLabel, 48) || quality!.label, frets: [...frets as number[]], fingers: [...fingers as Array<number | null>], tuning: [...tuning as string[]], capo: row.capo as number, instrument: typeof row.instrument === "string" ? row.instrument : undefined, contributor: cleanText(row.contributor, 80) || undefined, source: cleanText(row.source, 200) || undefined, sourceUrl: typeof row.sourceUrl === "string" && /^https?:\/\//i.test(row.sourceUrl) ? cleanText(row.sourceUrl, 200) : undefined, license: cleanText(row.license, 80) || undefined });
  }
  if (!entries.length) return { pack: null, error: "No valid chart entries were found in the chord pack.", rejectedEntries: Array.isArray(raw.entries) ? raw.entries.length : 0 };
  return { pack: { format: "chord-hero-chord-pack", schemaVersion: 1, exportedAt: typeof raw.exportedAt === "string" && Number.isFinite(Date.parse(raw.exportedAt)) ? new Date(raw.exportedAt).toISOString() : new Date(0).toISOString(), entries }, rejectedEntries: raw.entries.length - entries.length };
}

export function chordCatalogPackToChordPro(entries: readonly ChordCatalogPackEntry[], title = "Chord Hero practice pack") {
  const definitions = entries.slice(0, 200).map((entry) => {
    const frets = entry.frets.map((fret) => fret < 0 ? "x" : String(fret)).join("");
    const fingers = entry.fingers.map((finger) => finger ?? "x").join("");
    return `{define: ${entry.name} base-fret 1 frets ${frets} fingers ${fingers}}`;
  });
  const symbols = entries.slice(0, 200).map((entry) => `[${entry.name}]`).join(" ");
  return [`{title: ${cleanText(title, 80) || "Chord Hero practice pack"}}`, "{comment: Tuning, capo, source, and license details are in the accompanying Chord Hero JSON pack.}", ...definitions, "", symbols].join("\n");
}

export function parseChordProSymbols(text: string) {
  if (typeof text !== "string" || text.length > MAX_PACK_BYTES) return [];
  return [...new Set([...text.matchAll(/\[([A-G](?:#|b)?(?:[^\]\r\n]{0,24}))\]/g)].map((match) => match[1].trim()))].slice(0, 200);
}

