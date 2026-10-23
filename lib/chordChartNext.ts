const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export function midiToFrequency(midi: number) {
  const safeMidi = Math.max(0, Math.min(127, Number.isFinite(midi) ? midi : 60));
  return 440 * 2 ** ((safeMidi - 69) / 12);
}
const TOKEN_INTERVAL: Record<string, number> = { "1": 0, b2: 1, "2": 2, "#2": 3, b3: 3, "3": 4, "4": 5, "#4": 6, b5: 6, "5": 7, "#5": 8, b6: 8, "6": 9, bb7: 9, b7: 10, "7": 11, b9: 1, "9": 2, "#9": 3, "11": 5, "#11": 6, b13: 8, "13": 9 };
export type FormulaResult = { valid: boolean; root: string; tokens: string[]; intervals: number[]; notes: string[]; errors: string[] };
export function composeChordFormula(rootInput: string, formulaInput: string): FormulaResult {
  const root = rootInput.trim(); const rootPitch = NOTE_PITCH[root];
  const tokens = formulaInput.trim().split(/[\s,]+/).filter(Boolean).slice(0, 9);
  const errors: string[] = [];
  if (rootPitch === undefined) errors.push("Enter a supported root note (A–G with optional # or b).");
  if (!tokens.length || tokens.length > 8) errors.push("Enter 1–8 interval tokens.");
  const intervals = tokens.flatMap((token) => TOKEN_INTERVAL[token] === undefined ? [] : [TOKEN_INTERVAL[token]]);
  if (intervals.length !== tokens.length) errors.push(`Unsupported interval token${tokens.some((token) => TOKEN_INTERVAL[token] === undefined) ? `: ${tokens.filter((token) => TOKEN_INTERVAL[token] === undefined).join(", ")}` : ""}.`);
  if (new Set(intervals).size !== intervals.length) errors.push("Formula contains duplicate semitone pitches; choose one spelling for each pitch.");
  return { valid: !errors.length, root, tokens, intervals, notes: rootPitch === undefined ? [] : intervals.map((interval) => SHARP[(rootPitch + interval) % 12]), errors };
}

export type VocalShift = { semitones: number; low: number | null; high: number | null; fits: boolean; advice: string };
export function parseNoteMidi(input: string): number | null {
  const match = input.trim().match(/^([A-G](?:#|b)?)(-?\d{1,2})$/); if (!match) return null;
  const pitch = NOTE_PITCH[match[1]]; const octave = Number(match[2]); return pitch === undefined || octave < -1 || octave > 9 ? null : (octave + 1) * 12 + pitch;
}
export function rankVocalShifts(rangeLow: string, rangeHigh: string, melodyLow: string, melodyHigh: string, minShift = -6, maxShift = 6): VocalShift[] {
  const low = parseNoteMidi(rangeLow); const high = parseNoteMidi(rangeHigh); const songLow = parseNoteMidi(melodyLow); const songHigh = parseNoteMidi(melodyHigh);
  if ([low, high, songLow, songHigh].some((value) => value === null) || low! > high! || songLow! > songHigh!) return [];
  const start = Math.max(-12, Math.min(12, Math.round(minShift))); const end = Math.max(start, Math.min(12, Math.round(maxShift)));
  return Array.from({ length: Math.min(25, end - start + 1) }, (_, index) => start + index).map((semitones) => {
    const fits = songLow! + semitones >= low! && songHigh! + semitones <= high!;
    return { semitones, low: songLow! + semitones, high: songHigh! + semitones, fits, advice: fits ? "Entered melody range fits the entered vocal range." : songLow! + semitones < low! ? "Lowest melody note falls below the entered range." : "Highest melody note exceeds the entered range." };
  }).sort((a, b) => Number(b.fits) - Number(a.fits) || Math.abs(a.semitones) - Math.abs(b.semitones) || a.semitones - b.semitones);
}

export type ChordOccurrence = { symbol: string; line: number; column: number; beat: number; bar: number; confidence: "estimated" | "ambiguous" | "out-of-bar"; occurrence: number; lyricBefore: string; lyricAfter: string };
export function parseChordProOccurrences(text: string, meter = "4/4"): ChordOccurrence[] {
  const match = meter.match(/^(\d{1,2})\/(\d{1,2})$/); const beatsPerBar = match ? Math.max(1, Math.min(16, Number(match[1]))) : 4;
  const out: ChordOccurrence[] = []; let occurrence = 0;
  text.slice(0, 200_000).split(/\r?\n/).slice(0, 2_000).forEach((lineText, lineIndex) => {
    const tags = [...lineText.matchAll(/\[([^\]]{1,32})\]/g)].flatMap((found) => { const symbol = found[1].trim(); return /^[A-G](?:#|b)?(?:m|min|maj7|dim|sus|add|7)?(?:\/[A-G](?:#|b)?)?$/.test(symbol) ? [{ symbol, index: found.index ?? 0 }] : []; });
    tags.forEach((tag, index) => { if (out.length >= 500) return; const prior = lineText.slice(0, tag.index).replace(/\[[^\]]*\]/g, "").trim(); const next = tags[index + 1]?.index ?? lineText.length; const after = lineText.slice(tag.index + tag.symbol.length + 2, next).replace(/\[[^\]]*\]/g, "").trim(); const beatNumber = index + 1; occurrence += 1; out.push({ symbol: tag.symbol, line: lineIndex + 1, column: tag.index + 1, beat: ((beatNumber - 1) % beatsPerBar) + 1, bar: Math.floor((beatNumber - 1) / beatsPerBar) + 1, confidence: beatNumber > beatsPerBar ? "out-of-bar" : tags.length === 1 ? "estimated" : "ambiguous", occurrence, lyricBefore: prior.slice(0, 240), lyricAfter: after.slice(0, 240) }); });
  });
  return out;
}

export type ReviewQueueItem = { entryId: string; source: string; libraryVersion: string; note: string; updatedAt: string };
export function updateLocalReviewQueue(queue: readonly ReviewQueueItem[], item: ReviewQueueItem): ReviewQueueItem[] {
  const normalized = { entryId: item.entryId.slice(0, 120), source: item.source.slice(0, 80), libraryVersion: item.libraryVersion.slice(0, 40), note: item.note.slice(0, 500), updatedAt: item.updatedAt.slice(0, 40) };
  return [...queue.filter((entry) => entry.entryId !== normalized.entryId), normalized].slice(-40);
}
export function normalizeLocalReviewQueue(value: unknown): ReviewQueueItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-40).flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object") return [];
    const item = candidate as Partial<ReviewQueueItem>;
    if (typeof item.entryId !== "string") return [];
    return [{ entryId: item.entryId.slice(0, 120), source: typeof item.source === "string" ? item.source.slice(0, 80) : "unknown", libraryVersion: typeof item.libraryVersion === "string" ? item.libraryVersion.slice(0, 40) : "unknown", note: typeof item.note === "string" ? item.note.slice(0, 500) : "", updatedAt: typeof item.updatedAt === "string" ? item.updatedAt.slice(0, 40) : "" }];
  });
}
export function formatLocalReviewQueue(queue: readonly ReviewQueueItem[]) {
  return JSON.stringify({ format: "chord-hero-local-review-v1", localOnly: true, items: queue.slice(-40).map((item) => ({ ...item })) }, null, 2);
}

export type LocalCardStatus = "learning" | "comfortable" | "needs-correction";
export function normalizeLocalCardStatuses(value: unknown, allowedIds: ReadonlySet<string>, limit = 120): Record<string, LocalCardStatus> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result: Record<string, LocalCardStatus> = {};
  Object.entries(value as Record<string, unknown>).slice(-Math.max(1, Math.min(120, limit))).forEach(([id, status]) => {
    if (allowedIds.has(id.slice(0, 120)) && (status === "learning" || status === "comfortable" || status === "needs-correction")) result[id.slice(0, 120)] = status;
  });
  return result;
}

export function buildFingerPlacementSteps(frets: readonly number[], fingers: readonly (number | null | undefined)[], strings: readonly string[]) {
  return strings.slice(0, 7).flatMap((string, index) => {
    const fret = frets[index];
    if (fret === undefined) return [];
    const finger = fingers[index];
    const instruction = fret < 0 ? `Mute ${string}` : fret === 0 ? `Play ${string} open` : `Place finger ${finger ?? "as marked"} on ${string}, fret ${fret}`;
    return [{ string, stringIndex: index, fret, finger: finger ?? null, instruction }];
  });
}

export function explainVoicingTradeoff(easier: { fretSpan: number; bass: string; tones: readonly string[] }, alternative: { fretSpan: number; bass: string; tones: readonly string[] }) {
  const differences: string[] = [];
  if (easier.fretSpan < alternative.fretSpan) differences.push(`easier shape uses ${easier.fretSpan} fret${easier.fretSpan === 1 ? "" : "s"} of span vs ${alternative.fretSpan}`);
  else if (easier.fretSpan > alternative.fretSpan) differences.push(`wider hand span (${easier.fretSpan} vs ${alternative.fretSpan} frets)`);
  if (easier.bass !== alternative.bass) differences.push(`bass changes from ${alternative.bass} to ${easier.bass}`);
  const omitted = alternative.tones.filter((tone) => !easier.tones.includes(tone));
  if (omitted.length) differences.push(`omits chord tone${omitted.length === 1 ? "" : "s"} ${omitted.join(", ")}`);
  const added = easier.tones.filter((tone) => !alternative.tones.includes(tone));
  if (added.length) differences.push(`adds chord tone${added.length === 1 ? "" : "s"} ${added.join(", ")}`);
  return differences.length ? differences.join("; ") + "." : "Same fret span, bass, and chord-tone coverage.";
}

export type CoverageStatus = "exact" | "fallback" | "unavailable";
export function summarizeChartCoverage(items: readonly { symbol: string; status: CoverageStatus }[]) {
  const exact = items.filter((item) => item.status === "exact").length;
  const fallback = items.filter((item) => item.status === "fallback").length;
  const unavailable = items.filter((item) => item.status === "unavailable").length;
  return { total: Math.min(500, items.length), exact, fallback, unavailable, details: items.slice(0, 500).map((item) => ({ symbol: item.symbol.slice(0, 40), status: item.status })) };
}

export function confidenceEvidence(reps: number, hits: number, misses: number, source: "MIDI" | "manual" | "mixed" | "none" = "none") {
  const safeReps = Math.max(0, Math.min(9999, Math.floor(reps))); const safeHits = Math.max(0, Math.min(safeReps, Math.floor(hits))); const safeMisses = Math.max(0, Math.min(safeReps, Math.floor(misses)));
  return { reps: safeReps, hits: safeHits, misses: safeMisses, source, sparse: safeReps < 5 };
}

export function buildChordQualityChoices(quality: string, inversion: number, count = 4) {
  const choices = ["major", "minor", "dominant7", "major7", "minor7", "sus2", "sus4", "diminished"];
  const correct = choices.includes(quality) ? quality : "major";
  const boundedCount = Math.max(2, Math.min(5, Math.floor(count)));
  const pool = choices.filter((item) => item !== correct).sort((a, b) => (hash(`${a}:${inversion}`) - hash(`${b}:${inversion}`)));
  return [correct, ...pool.slice(0, boundedCount - 1)].sort((a, b) => hash(`${a}:${inversion}:order`) - hash(`${b}:${inversion}:order`));
}
const QUALITY_DRILL_SET = ["major", "minor", "dominant7", "major7", "minor7", "sus2", "sus4", "diminished"] as const;
const DRILL_ROOTS = ["C", "D", "E", "F", "G", "A", "B"] as const;
export function chooseChordQualityDrill(random = Math.random) {
  const quality = QUALITY_DRILL_SET[Math.min(QUALITY_DRILL_SET.length - 1, Math.floor(Math.max(0, Math.min(0.999999, random())) * QUALITY_DRILL_SET.length))];
  const root = DRILL_ROOTS[Math.min(DRILL_ROOTS.length - 1, Math.floor(Math.max(0, Math.min(0.999999, random())) * DRILL_ROOTS.length))];
  return { root, quality, choices: buildChordQualityChoices(quality, Math.floor(random() * 1000), 4) };
}
const hash = (value: string) => { let result = 0; for (const char of value) result = (result * 31 + char.charCodeAt(0)) >>> 0; return result; };
