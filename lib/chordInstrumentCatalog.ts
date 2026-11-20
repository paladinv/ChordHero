import { exportChordCatalogPack, importChordCatalogPack, type ChordCatalogPackEntry } from "./chordLibraryNewTools.ts";

export const LOCAL_INSTRUMENT_CHARTS_KEY = "chord-hero-instrument-charts-v1";
export const CATALOG_INSTRUMENTS = ["guitar", "ukulele", "baritone-guitar", "seven-string", "mandolin", "banjo", "bass", "five-string-bass"] as const;
export type CatalogInstrument = (typeof CATALOG_INSTRUMENTS)[number];
export type LocalInstrumentChart = { id: string; instrument: CatalogInstrument; entry: ChordCatalogPackEntry; reviewStatus: "unreviewed"; savedAt: string };

const validInstrument = (value: unknown): value is CatalogInstrument => CATALOG_INSTRUMENTS.includes(value as CatalogInstrument);

export function normalizeLocalInstrumentCharts(value: unknown): LocalInstrumentChart[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(-500).flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id.slice(0, 180) : "";
    const instrument = item.instrument;
    const entry = item.entry && typeof item.entry === "object" ? item.entry as ChordCatalogPackEntry : null;
    if (!id || seen.has(id) || !validInstrument(instrument) || !entry || entry.instrument !== instrument) return [];
    const normalized = importChordCatalogPack(exportChordCatalogPack([entry]));
    const safeEntry = normalized.pack?.entries[0];
    if (!safeEntry || safeEntry.frets.length !== safeEntry.tuning.length || safeEntry.frets.length < 4 || safeEntry.frets.length > 7) return [];
    seen.add(id);
    const parsedDate = typeof item.savedAt === "string" && Number.isFinite(Date.parse(item.savedAt)) ? new Date(item.savedAt).toISOString() : new Date(0).toISOString();
    return [{ id, instrument, entry: safeEntry, reviewStatus: "unreviewed" as const, savedAt: parsedDate }];
  });
}

export function saveLocalInstrumentChart(value: unknown, instrument: CatalogInstrument, entry: ChordCatalogPackEntry, savedAt = new Date().toISOString()): LocalInstrumentChart[] {
  const safeEntry = importChordCatalogPack(exportChordCatalogPack([{ ...entry, instrument }])).pack?.entries[0];
  if (!safeEntry || safeEntry.frets.length !== INSTRUMENT_LENGTHS[instrument]) return normalizeLocalInstrumentCharts(value);
  const signature = `${instrument}-${safeEntry.root}-${safeEntry.quality}-${safeEntry.tuning.join(",")}-${safeEntry.capo}-${safeEntry.frets.join(",")}-${safeEntry.fingers.map((finger) => finger ?? "-").join(",")}`;
  const timestamp = Date.parse(savedAt);
  const record = { id: `instrument-${signature.replace(/[^A-Za-z0-9#_-]/g, "-")}`.slice(0, 180), instrument, entry: safeEntry, reviewStatus: "unreviewed" as const, savedAt: new Date(Number.isFinite(timestamp) ? timestamp : Date.now()).toISOString() };
  const previous = normalizeLocalInstrumentCharts(value).filter((item) => item.id !== record.id);
  return [...previous, record].slice(-500);
}

export function removeLocalInstrumentChart(value: unknown, id: string) {
  return normalizeLocalInstrumentCharts(value).filter((item) => item.id !== id);
}

const INSTRUMENT_LENGTHS: Record<CatalogInstrument, number> = { guitar: 6, ukulele: 4, "baritone-guitar": 6, "seven-string": 7, mandolin: 4, banjo: 5, bass: 4, "five-string-bass": 5 };
