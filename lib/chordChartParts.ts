export type ChartPartInstrument = "guitar" | "ukulele" | "baritone-guitar" | "seven-string";

export type SavedInstrumentPart = {
  id: string;
  name: string;
  instrument: ChartPartInstrument;
  tuning: string[];
  capo: number;
  section: string;
  chords: string;
};

export const MAX_SAVED_INSTRUMENT_PARTS = 8;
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
    }];
  });
}
