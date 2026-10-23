import type { ChordLibraryItem } from "./chords";
import { chordQuality, chordQualityFromAlias } from "./chordQualities";

const NOTE_PITCH: Record<string, number> = { C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"E#":5,Fb:4,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11,"B#":0 };
const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
const STRUCTURED_FIELDS = new Set(["root", "quality", "bass", "capo", "tuning"]);
const normalizeNote = (note: string) => NOTE_PITCH[note.replace(/♯/g, "#").replace(/♭/g, "b")] ?? null;
const normalizeQualityText = (value: string) => value.toLowerCase().replace(/[\s_-]/g, "").replace(/♭/g, "b").replace(/♯/g, "#");

export type LibrarySearchContext = {
  capo: number;
  tuning: { label: string; semitoneOffsets: readonly number[] };
};

export type StructuredLibraryQuery = {
  mode: "plain" | "structured";
  plainText: string;
  root?: number;
  quality?: string;
  bass?: number;
  capo?: number;
  tuning?: string;
  errors: string[];
};

function searchIdentity(value: string) {
  if (typeof value !== "string" || value.length > 64) return null;
  const normalized = value.trim().replace(/♯/g, "#").replace(/♭/g, "b");
  const match = /^([A-G](?:#|b)?)([^/]*?)(?:\/([A-G](?:#|b)?))?$/i.exec(normalized);
  if (!match) return null;
  const root = normalizeNote(match[1].charAt(0).toUpperCase() + match[1].slice(1));
  const bass = match[3] ? normalizeNote(match[3].charAt(0).toUpperCase() + match[3].slice(1)) : null;
  const qualityText = normalizeQualityText(match[2]);
  const textualQualityAliases: Record<string, string> = {
    majorchord: "major", minorchord: "minor",
    majorseventh: "major7", majorseventhchord: "major7", minorseventh: "minor7", minorseventhchord: "minor7",
    dominantseventh: "dominant7", dominantseventhchord: "dominant7", diminishedseventh: "diminished7",
    halfdiminishedseventh: "halfdiminished7", halfdiminished: "halfdim", suspendedfourth: "sus4", suspendedsecond: "sus2",
    augmentedtriad: "augmented", diminishedtriad: "diminished", majortriad: "major", minortriad: "minor"
  };
  const quality = chordQuality(qualityText) ?? chordQualityFromAlias(textualQualityAliases[qualityText] ?? qualityText);
  if (root === null || (match[3] && bass === null) || !quality) return null;
  return { root, quality: quality.id, bass, hasBass: Boolean(match[3]) };
}

const normalizeTuning = (value: string) => value.trim().toLowerCase().replace(/[\s_-]+/g, " ");

/** Parses a small, bounded query language while leaving ordinary chord-name searches unchanged. */
export function parseStructuredLibraryQuery(query: string): StructuredLibraryQuery {
  if (typeof query !== "string") return { mode: "plain", plainText: "", errors: [] };
  const source = query.trim();
  if (!source || source.length > 256) return { mode: "plain", plainText: source.slice(0, 256), errors: source.length > 256 ? ["Search is limited to 256 characters."] : [] };
  const tokenPattern = /(?:^|\s)([A-Za-z]+):(?:"([^"]*)"|'([^']*)'|([^\s]+))/g;
  const tokens: Array<{ key: string; value: string; start: number; end: number }> = [];
  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(source)) !== null && tokens.length < 12) {
    const key = match[1].toLowerCase();
    let value = match[2] ?? match[3] ?? match[4] ?? "";
    let end = tokenPattern.lastIndex;
    if (key === "tuning" && match[4] !== undefined) {
      const remainder = source.slice(end);
      const nextField = /\s+[A-Za-z]+:/.exec(remainder);
      end = nextField ? end + nextField.index : source.length;
      value = source.slice(tokenPattern.lastIndex - match[4].length, end).trim();
    }
    tokens.push({ key, value, start: match.index, end });
  }
  if (!tokens.length) {
    const fieldLike = /\b([A-Za-z]+):/.exec(source);
    return fieldLike ? { mode: "structured", plainText: "", errors: [`“${fieldLike[1]}” needs a value. Use field:value syntax.`] } : { mode: "plain", plainText: source, errors: [] };
  }

  const errors: string[] = [];
  const seen = new Set<string>();
  const parsed: StructuredLibraryQuery = { mode: "structured", plainText: "", errors };
  for (const token of tokens) {
    if (!STRUCTURED_FIELDS.has(token.key)) { errors.push(`Unknown search field “${token.key}”.`); continue; }
    if (seen.has(token.key)) { errors.push(`Use “${token.key}” only once.`); continue; }
    seen.add(token.key);
    if (!token.value) { errors.push(`“${token.key}” needs a value.`); continue; }
    if (token.key === "root" || token.key === "bass") {
      const value = normalizeNote(token.value.charAt(0).toUpperCase() + token.value.slice(1));
      if (value === null) errors.push(`“${token.value}” is not a supported ${token.key} note.`);
      else parsed[token.key] = value;
    } else if (token.key === "quality") {
      const normalized = normalizeQualityText(token.value);
      const aliases: Record<string, string> = { maj: "major", min: "minor", m: "minor", maj7: "major7", m7: "minor7", min7: "minor7", "7": "dominant7", dom7: "dominant7", dim: "diminished", dim7: "diminished7", aug: "augmented" };
      const quality = chordQuality(normalized) ?? chordQualityFromAlias(aliases[normalized] ?? normalized);
      if (!quality) errors.push(`“${token.value}” is not a supported chord quality.`);
      else parsed.quality = quality.id;
    } else if (token.key === "capo") {
      const value = Number(token.value);
      if (!Number.isInteger(value) || value < 0 || value > 24) errors.push("Capo must be a whole fret from 0 to 24.");
      else parsed.capo = value;
    } else {
      parsed.tuning = normalizeTuning(token.value);
    }
  }

  let plainText = source;
  for (const token of [...tokens].reverse()) plainText = `${plainText.slice(0, token.start)} ${plainText.slice(token.end)}`;
  parsed.plainText = plainText.trim().replace(/\s+/g, " ");
  if (/\b[A-Za-z]+:/.test(parsed.plainText)) errors.push("Use field:value syntax; quote values that contain spaces.");
  if ((source.match(/"/g)?.length ?? 0) % 2 !== 0 || (source.match(/'/g)?.length ?? 0) % 2 !== 0) errors.push("Close quoted search values before searching.");
  return parsed;
}

export function librarySearchFeedback(query: string) {
  const parsed = parseStructuredLibraryQuery(query);
  return {
    structured: parsed.mode === "structured",
    errors: parsed.errors,
    hint: "Structured search: root:C quality:maj7 bass:E capo:2 tuning:Drop D (quotes also work). Fields may be combined."
  };
}

function matchesStructuredSearch(entry: ChordLibraryItem, parsed: StructuredLibraryQuery, context?: LibrarySearchContext) {
  if (parsed.errors.length) return false;
  if (parsed.root !== undefined && normalizeNote(entry.root) !== parsed.root) return false;
  if (parsed.quality !== undefined && chordQuality(entry.quality)?.id !== parsed.quality) return false;
  if (parsed.plainText && !matchesLibrarySearch(entry, parsed.plainText, context)) return false;
  if (parsed.capo !== undefined && context?.capo !== parsed.capo) return false;
  if (parsed.tuning !== undefined && (!context || normalizeTuning(context.tuning.label) !== parsed.tuning)) return false;
  if (parsed.bass !== undefined) {
    if (!context || entry.chord.frets.length !== 6 || context.tuning.semitoneOffsets.length < 6) return false;
    const midi = entry.chord.frets.flatMap((fret, string) => fret < 0 ? [] : [OPEN_MIDI[string] + (context.tuning.semitoneOffsets[string] ?? 0) + context.capo + fret]);
    if (!midi.length || ((Math.min(...midi) % 12) + 12) % 12 !== parsed.bass) return false;
  }
  return true;
}

export function normalizeLibraryQuery(query: string): string {
  if (typeof query !== "string") return "";
  return query.trim().toLowerCase().replace(/♯/g, "#").replace(/♭/g, "b");
}

export function matchesLibrarySearch(entry: ChordLibraryItem, query: string, context?: LibrarySearchContext): boolean {
  if (typeof query !== "string") return false;
  const normalized = normalizeLibraryQuery(query);
  if (!normalized) return true;
  const structured = parseStructuredLibraryQuery(query);
  if (normalized.length > (structured.mode === "structured" ? 256 : 128)) return false;
  if (structured.mode === "structured") return matchesStructuredSearch(entry, structured, context);
  const textMatch = [
    entry.chord.name,
    entry.root,
    entry.qualityLabel,
    entry.position,
    entry.summary,
    entry.practiceFocus
  ].join(" ").toLowerCase().replace(/♯/g, "#").replace(/♭/g, "b").includes(normalized);
  if (textMatch) return true;

  const requested = searchIdentity(query);
  if (!requested) return false;
  const candidateRoot = normalizeNote(entry.root);
  const candidateQuality = chordQuality(entry.quality);
  if (candidateRoot !== requested.root || candidateQuality?.id !== requested.quality) return false;
  if (!requested.hasBass) return true;
  const display = /^\s*[A-G](?:#|b)?[^/]*\/([A-G](?:#|b)?)\s*$/i.exec(entry.chord.name.replace(/♯/g, "#").replace(/♭/g, "b"));
  return display ? normalizeNote(display[1].charAt(0).toUpperCase() + display[1].slice(1)) === requested.bass : false;
}

export function searchLibraryEntries(entries: ChordLibraryItem[], query: string, context?: LibrarySearchContext): ChordLibraryItem[] {
  if (typeof query !== "string") return [];
  const normalized = normalizeLibraryQuery(query);
  return normalized ? entries.filter((entry) => matchesLibrarySearch(entry, query, context)) : entries;
}

export function resolveSelectedLibraryEntry(
  entries: ChordLibraryItem[],
  selectedId: string
): ChordLibraryItem | null {
  return entries.find((entry) => entry.id === selectedId) ?? entries[0] ?? null;
}
