export type ChartPartInstrument = "guitar" | "ukulele" | "baritone-guitar" | "seven-string";

export type SavedInstrumentPart = {
  id: string;
  name: string;
  instrument: ChartPartInstrument;
  tuning: string[];
  capo: number;
  section: string;
  chords: string;
  voicings?: SavedPartVoicing[];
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
