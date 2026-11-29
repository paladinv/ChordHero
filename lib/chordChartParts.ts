export type ChartPartInstrument = "guitar" | "ukulele" | "baritone-guitar" | "seven-string";
export type PartRhythmAction = "down" | "up" | "accented-down" | "accented-up" | "rest";

export type SavedInstrumentPart = {
  id: string;
  name: string;
  instrument: ChartPartInstrument;
  tuning: string[];
  capo: number;
  section: string;
  chords: string;
  voicings?: SavedPartVoicing[];
  meter?: string;
  barCount?: number;
  entryBeat?: number;
  rhythmActions?: PartRhythmAction[];
  volume?: number;
  muted?: boolean;
  solo?: boolean;
};

/** A locally generated shape that has been pitch-checked for the part tuning/capo. */
export type SavedPartVoicing = {
  chord: string;
  frets: number[];
  notes: string[];
  intervals: string[];
  baseFret: number;
  score: number;
  likelyBarre: boolean;
};

export type PartPracticeRecord = {
  partId: string;
  instrument: ChartPartInstrument;
  chord: string;
  outcome: "clean" | "missed";
  at: string;
};

/** Converts a saved low-to-high voicing into bounded MIDI notes for local audition. */
export function savedPartVoicingMidiNotes(part: SavedInstrumentPart, voicing: SavedPartVoicing) {
  return voicing.frets.map((fret, string) => {
    if (fret < 0) return null;
    const tuningPitch = PITCH_CLASS[part.tuning[string]];
    const standardPitch = PITCH_CLASS[STANDARD_OPEN_NAMES[part.instrument][string]];
    const standardMidi = STANDARD_OPEN_MIDI[part.instrument][string];
    if (tuningPitch === undefined || standardPitch === undefined || standardMidi === undefined) return null;
    const shift = ((tuningPitch - standardPitch + 6 + 12) % 12) - 6;
    return Math.max(24, Math.min(108, standardMidi + shift + fret + part.capo));
  });
}

export const MAX_SAVED_INSTRUMENT_PARTS = 8;
export const MAX_PART_PRACTICE_RECORDS = 240;
const NOTE_NAME = /^[A-G](?:#|b)?$/;
const STRING_COUNTS: Record<ChartPartInstrument, number> = {
  guitar: 6,
  ukulele: 4,
  "baritone-guitar": 6,
  "seven-string": 7,
};
const VALID_INSTRUMENTS = new Set<ChartPartInstrument>(Object.keys(STRING_COUNTS) as ChartPartInstrument[]);

/** Normalizes bounded, chart-owned part maps without inferring playable shapes. */
export function normalizeSavedInstrumentParts(value: unknown): SavedInstrumentPart[] {
  if (!Array.isArray(value)) return [];
  const usedIds = new Set<string>();
  return value.slice(0, MAX_SAVED_INSTRUMENT_PARTS).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const part = raw as Partial<SavedInstrumentPart>;
    const instrument = VALID_INSTRUMENTS.has(part.instrument as ChartPartInstrument) ? part.instrument as ChartPartInstrument : null;
    if (!instrument || !Array.isArray(part.tuning) || part.tuning.length !== STRING_COUNTS[instrument]) return [];
    const tuning = part.tuning.flatMap((note) => {
      if (typeof note !== "string") return [];
      const raw = note.trim().replace(/♯/g, "#").replace(/♭/g, "b");
      const normalized = `${raw.slice(0, 1).toUpperCase()}${raw.slice(1)}`;
      return NOTE_NAME.test(normalized) ? [normalized] : [];
    });
    if (tuning.length !== STRING_COUNTS[instrument]) return [];
    const chords = typeof part.chords === "string" ? part.chords.slice(0, 4000) : "";
    const voicings = normalizeSavedPartVoicings(part.voicings, tuning.length);
    const rhythmActions = Array.isArray(part.rhythmActions) ? part.rhythmActions.filter((action): action is PartRhythmAction => ["down", "up", "accented-down", "accented-up", "rest"].includes(String(action))).slice(0, 32) : [];
    const meterMatch = typeof part.meter === "string" ? part.meter.match(/^(\d{1,2})\/(2|4|8|16)$/) : null;
    const baseId = typeof part.id === "string" ? part.id.trim().slice(0, 80) : "";
    let id = baseId || `part-${index + 1}`;
    let suffix = 1;
    while (usedIds.has(id)) {
      const suffixText = `-${suffix++}`;
      id = `${(baseId || `part-${index + 1}`).slice(0, 80 - suffixText.length)}${suffixText}`;
    }
    usedIds.add(id);
    return [{
      id: id || `part-${index + 1}`,
      name: typeof part.name === "string" ? part.name.trim().slice(0, 60) || "Instrument part" : "Instrument part",
      instrument,
      tuning,
      capo: Math.max(0, Math.min(24, Math.round(Number(part.capo) || 0))),
      section: typeof part.section === "string" ? part.section.trim().slice(0, 80) : "",
      chords,
      ...(voicings.length ? { voicings } : {}),
      ...(meterMatch ? { meter: `${Math.max(1, Math.min(16, Number(meterMatch[1])))}/${meterMatch[2]}` } : {}),
      ...(Number.isFinite(Number(part.barCount)) ? { barCount: Math.max(1, Math.min(1000, Math.round(Number(part.barCount)))) } : {}),
      ...(Number.isFinite(Number(part.entryBeat)) ? { entryBeat: Math.max(0, Math.min(64, Number(part.entryBeat))) } : {}),
      ...(rhythmActions.length ? { rhythmActions } : {}),
      ...(Number.isFinite(Number(part.volume)) ? { volume: Math.max(0, Math.min(1, Number(part.volume))) } : {}),
      ...(typeof part.muted === "boolean" ? { muted: part.muted } : {}),
      ...(typeof part.solo === "boolean" ? { solo: part.solo } : {}),
    }];
  });
}

export function normalizeSavedPartVoicings(value: unknown, stringCount: number): SavedPartVoicing[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 64).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<SavedPartVoicing>;
    const chord = typeof item.chord === "string" ? item.chord.trim().slice(0, 40) : "";
    if (!chord || !Array.isArray(item.frets) || item.frets.length !== stringCount) return [];
    const frets = item.frets.map((fret) => Number.isInteger(fret) && Number(fret) >= -1 && Number(fret) <= 24 ? Number(fret) : -99);
    if (frets.some((fret) => fret === -99)) return [];
    const notes = Array.isArray(item.notes) ? item.notes.slice(0, stringCount).map((note) => typeof note === "string" ? note.slice(0, 8) : "") : [];
    const intervals = Array.isArray(item.intervals) ? item.intervals.slice(0, stringCount).map((interval) => typeof interval === "string" ? interval.slice(0, 8) : "") : [];
    if (notes.length !== stringCount || intervals.length !== stringCount) return [];
    return [{ chord, frets, notes, intervals, baseFret: Math.max(1, Math.min(24, Math.round(Number(item.baseFret) || 1))), score: Math.max(0, Math.min(1000, Number(item.score) || 0)), likelyBarre: Boolean(item.likelyBarre) }];
  });
}

/** Parse common compact symbols from a saved part without treating prose as chords. */
export function parseSavedPartChordSymbols(value: unknown, limit = 32) {
  if (typeof value !== "string") return [];
  const pattern = /(?:^|[\s|,;])([A-G](?:#|b)?(?:maj7|m7|maj|min|m|dim7|dim|ø|7|sus2|sus4|sus|add9)?(?:\/[A-G](?:#|b)?)?)(?=$|[\s|,;])/g;
  const symbols = new Set<string>();
  for (const match of value.matchAll(pattern)) {
    const symbol = match[1];
    if (symbol) symbols.add(symbol);
    if (symbols.size >= Math.max(1, Math.min(32, limit))) break;
  }
  return [...symbols];
}

export function parseSavedPartChord(symbol: string) {
  const match = symbol.trim().match(/^([A-G](?:#|b)?)(.*?)(?:\/[A-G](?:#|b)?)?$/);
  if (!match) return null;
  const suffix = match[2].toLowerCase();
  const quality = suffix.startsWith("maj7") ? "major7"
    : suffix.startsWith("m7") || suffix === "min7" ? "minor7"
      : suffix.startsWith("dim7") ? "diminished7"
        : suffix.startsWith("dim") || suffix === "ø" ? "diminished"
          : suffix.startsWith("sus2") ? "sus2"
            : suffix.startsWith("sus4") || suffix === "sus" ? "sus4"
              : suffix.startsWith("add9") ? "add9"
                : suffix === "7" ? "dominant7"
                  : suffix.startsWith("m") || suffix.startsWith("min") ? "minor"
                    : "major";
  return { root: match[1], quality };
}

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const PART_INTERVALS: Record<string, number[]> = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], diminished7: [0, 3, 6, 9], dominant7: [0, 4, 7, 10], major7: [0, 4, 7, 11], minor7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 2, 4, 7] };
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const STANDARD_OPEN_MIDI: Record<ChartPartInstrument, number[]> = {
  guitar: [40, 45, 50, 55, 59, 64],
  ukulele: [67, 60, 64, 69],
  "baritone-guitar": [35, 40, 45, 50, 54, 59],
  "seven-string": [35, 40, 45, 50, 55, 59, 64],
};
const STANDARD_OPEN_NAMES: Record<ChartPartInstrument, string[]> = {
  guitar: ["E", "A", "D", "G", "B", "E"],
  ukulele: ["G", "C", "E", "A"],
  "baritone-guitar": ["B", "E", "A", "D", "F#", "B"],
  "seven-string": ["B", "E", "A", "D", "G", "B", "E"],
};

/** Recheck generated sounding pitches against the symbol before a shape is persisted. */
export function validateSavedPartVoicing(symbol: string, frets: readonly number[], tuning: readonly string[], capo: number) {
  const chord = parseSavedPartChord(symbol);
  if (!chord || frets.length !== tuning.length || !frets.length) return { valid: false, notes: [] as string[], reason: "Chord, fret, or tuning data is incomplete." };
  const intervals = PART_INTERVALS[chord.quality];
  const root = PITCH_CLASS[chord.root];
  if (!intervals || root === undefined) return { valid: false, notes: [] as string[], reason: "This chord quality is not supported for generated part voicings." };
  const notes = frets.flatMap((fret, index) => {
    const open = PITCH_CLASS[tuning[index]];
    if (!Number.isInteger(fret) || fret < 0 || open === undefined) return [];
    return [((open + fret + Math.max(0, Math.round(capo))) % 12 + 12) % 12];
  });
  const expected = new Set(intervals.map((interval) => (root + interval) % 12));
  const actual = new Set(notes);
  const valid = [...expected].every((note) => actual.has(note)) && [...actual].every((note) => expected.has(note));
  return { valid, notes: [...actual], reason: valid ? "All generated sounding strings match the chord formula." : "Generated sounding strings do not exactly match the requested chord formula." };
}

export function normalizePartPracticeHistory(value: unknown): PartPracticeRecord[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_PART_PRACTICE_RECORDS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<PartPracticeRecord>;
    if (typeof item.partId !== "string" || !item.partId.trim() || typeof item.chord !== "string" || !item.chord.trim()) return [];
    if (!VALID_INSTRUMENTS.has(item.instrument as ChartPartInstrument) || !["clean", "missed"].includes(String(item.outcome))) return [];
    const at = typeof item.at === "string" && Number.isFinite(Date.parse(item.at)) ? new Date(item.at).toISOString() : "";
    if (!at) return [];
    return [{ partId: item.partId.trim().slice(0, 80), instrument: item.instrument as ChartPartInstrument, chord: item.chord.trim().slice(0, 40), outcome: item.outcome as PartPracticeRecord["outcome"], at }];
  });
}

export function recordPartPracticeOutcome(history: unknown, record: PartPracticeRecord) {
  return normalizePartPracticeHistory([...normalizePartPracticeHistory(history), record]);
}

export function summarizePartPractice(history: unknown, partId: string, chord?: string) {
  const records = normalizePartPracticeHistory(history).filter((item) => item.partId === partId && (!chord || item.chord === chord));
  const clean = records.filter((item) => item.outcome === "clean").length;
  return { checks: records.length, clean, missed: records.length - clean, hitRatePercent: records.length ? Math.round(clean / records.length * 100) : null, latestAt: records.at(-1)?.at ?? null };
}

export type InstrumentPartFitIssue = { kind: "unvoiced" | "missing-tone" | "doubling" | "low-overlap" | "timing-conflict" | "rhythm-conflict"; chord: string; detail: string; parts: string[] };
export type InstrumentPartFitReport = { chordCount: number; checkedParts: number; issues: InstrumentPartFitIssue[]; state: "ready" | "needs-parts" | "needs-voicings" };

/** Conservative combined-part check; register estimates assume standard string octaves. */
export function analyzeInstrumentPartFit(value: unknown): InstrumentPartFitReport {
  const parts = normalizeSavedInstrumentParts(value);
  if (parts.length < 2) return { chordCount: 0, checkedParts: parts.length, issues: [], state: "needs-parts" };
  const symbols = [...new Set(parts.flatMap((part) => parseSavedPartChordSymbols(part.chords, 32)))].slice(0, 32);
  const issues: InstrumentPartFitIssue[] = [];
  const groupedSections = new Map<string, SavedInstrumentPart[]>();
  parts.filter((part) => part.section.trim()).forEach((part) => { const key = part.section.trim().toLowerCase(); groupedSections.set(key, [...(groupedSections.get(key) ?? []), part]); });
  groupedSections.forEach((group) => {
    if (group.length < 2) return;
    const compare = (field: "meter" | "barCount" | "entryBeat") => {
      const explicit = group.filter((part) => part[field] !== undefined);
      const values = [...new Set(explicit.map((part) => String(part[field])))];
      if (values.length > 1) issues.push({ kind: "timing-conflict", chord: explicit[0]?.section ?? "Section", detail: `Parts disagree on ${field === "entryBeat" ? "entry beat" : field === "barCount" ? "bar count" : "meter"} (${values.join(" vs ")}); confirm whether the difference is intentional.`, parts: explicit.map((part) => part.name) });
    };
    compare("meter"); compare("barCount"); compare("entryBeat");
    const rhythms = group.filter((part) => part.rhythmActions?.length);
    const cycleLengths = [...new Set(rhythms.map((part) => part.rhythmActions!.length))];
    if (cycleLengths.length > 1) {
      const largest = Math.max(...cycleLengths);
      const smallest = Math.min(...cycleLengths);
      if (largest % smallest !== 0) issues.push({ kind: "rhythm-conflict", chord: rhythms[0]?.section ?? "Section", detail: `Part rhythm cycles of ${cycleLengths.join(" and ")} actions do not align at a simple subdivision; review syncopation and bar boundaries.`, parts: rhythms.map((part) => part.name) });
    }
  });
  if (!symbols.length) {
    issues.push({ kind: "unvoiced", chord: "Progression", detail: "Add chord symbols to the saved parts before the combined check can compare their voicings.", parts: parts.map((part) => part.name) });
    return { chordCount: 0, checkedParts: parts.length, issues: issues.slice(0, 96), state: "needs-voicings" };
  }
  let checkedVoicings = 0;

  for (const symbol of symbols) {
    const identity = parseSavedPartChord(symbol);
    if (!identity) continue;
    const root = PITCH_CLASS[identity.root];
    const expectedIntervals = PART_INTERVALS[identity.quality];
    if (root === undefined || !expectedIntervals) continue;
    const expected = new Set(expectedIntervals.map((interval) => (root + interval) % 12));
    const sounding: Array<{ part: string; midi: number; pitch: number }> = [];
    const unresolved: string[] = [];
    const included: string[] = [];

    for (const part of parts) {
      const partSymbol = parseSavedPartChordSymbols(part.chords, 32).find((candidate) => {
        const parsed = parseSavedPartChord(candidate);
        return parsed && PITCH_CLASS[parsed.root] === root && parsed.quality === identity.quality;
      });
      if (!partSymbol) continue;
      included.push(part.name);
      const voicing = part.voicings?.find((candidate) => {
        const parsed = parseSavedPartChord(candidate.chord);
        return parsed && PITCH_CLASS[parsed.root] === root && parsed.quality === identity.quality;
      });
      if (!voicing) { unresolved.push(part.name); continue; }
      checkedVoicings += 1;
      for (let string = 0; string < voicing.frets.length; string += 1) {
        const fret = voicing.frets[string];
        if (fret < 0) continue;
        const tuningPitch = PITCH_CLASS[part.tuning[string]];
        const standardPitch = PITCH_CLASS[STANDARD_OPEN_NAMES[part.instrument][string]];
        const standardMidi = STANDARD_OPEN_MIDI[part.instrument][string];
        if (tuningPitch === undefined || standardPitch === undefined || standardMidi === undefined) continue;
        const shift = ((tuningPitch - standardPitch + 6 + 12) % 12) - 6;
        const midi = standardMidi + shift + fret + part.capo;
        sounding.push({ part: part.name, midi, pitch: ((midi % 12) + 12) % 12 });
      }
    }
    if (!included.length) continue;
    if (unresolved.length) issues.push({ kind: "unvoiced", chord: symbol, detail: "No verified saved voicing for this chord in " + unresolved.join(", ") + ".", parts: unresolved });
    const actual = new Set(sounding.map((item) => item.pitch));
    const missing = [...expected].filter((pitch) => !actual.has(pitch)).map((pitch) => SHARP_NAMES[pitch]);
    if (missing.length && sounding.length) issues.push({ kind: "missing-tone", chord: symbol, detail: "Combined saved shapes do not show " + missing.join(", ") + " from the chord formula.", parts: included });
    const counts = new Map<number, number>();
    sounding.forEach((item) => counts.set(item.pitch, (counts.get(item.pitch) ?? 0) + 1));
    const repeated = [...counts].filter(([, count]) => count >= 4).map(([pitch]) => SHARP_NAMES[pitch]);
    if (repeated.length) issues.push({ kind: "doubling", chord: symbol, detail: "Four or more strings double " + repeated.join(", ") + "; check whether that density is intentional.", parts: included });
    const low = sounding.filter((item) => item.midi < 55).sort((a, b) => a.midi - b.midi);
    const closeLowPairs: string[] = [];
    for (let index = 1; index < low.length; index += 1) {
      const previous = low[index - 1];
      const current = low[index];
      if (previous.part !== current.part && current.midi - previous.midi <= 2) closeLowPairs.push(previous.part + " / " + current.part);
    }
    if (closeLowPairs.length) issues.push({ kind: "low-overlap", chord: symbol, detail: "Close low-register notes across parts (" + [...new Set(closeLowPairs)].join(", ") + ") may sound dense; verify by ear.", parts: [...new Set(closeLowPairs.flatMap((pair) => pair.split(" / "))) ] });
  }
  return { chordCount: symbols.length, checkedParts: parts.length, issues: issues.slice(0, 96), state: checkedVoicings ? "ready" : "needs-voicings" };
}
