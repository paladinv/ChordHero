import { songChords, songText, type LibrarySong } from "./songLibrary";
export { findCanonicalTitleMatch } from "./songLibraryIdentity";

export type SongSearchEntry = {
  id: string;
  title: string;
  aliases: string[];
  artist: string;
  tags: string[];
  content: string;
  arrangements: string[];
  terms: string[];
  chords: string[];
  chordProgression: string[];
};

export type SongSearchIndex = Map<string, SongSearchEntry>;

const normalize = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
const tokens = (value: string) => normalize(value).match(/[a-z0-9#b]+(?:\/[a-z0-9#b]+)?/g) ?? [];
const chordToken = (value: string) => normalize(value).replace(/\s+/g, "");
const PITCH: Record<string, number> = { c: 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, f: 5, "f#": 6, gb: 6, g: 7, "g#": 8, ab: 8, a: 9, "a#": 10, bb: 10, b: 11 };

function chordShape(value: string): { root: number; quality: string; bassOffset?: number } | undefined {
  const match = value.trim().match(/^([A-Ga-g])([#b]?)([^/]*)(?:\/([A-Ga-g])([#b]?))?$/);
  if (!match) return undefined;
  const root = PITCH[`${match[1]}${match[2]}`.toLowerCase()];
  const bass = match[4] ? PITCH[`${match[4]}${match[5]}`.toLowerCase()] : undefined;
  if (root === undefined || (match[4] && bass === undefined)) return undefined;
  const quality = match[3].toLowerCase().replace(/\s+/g, "").replace(/^major/, "maj").replace(/^(?:minor|min)/, "m");
  if (quality && !/^(?:(?:m|maj|dim|aug|sus|add|no|omit)?[0-9+#b°()]*)$/.test(quality)) return undefined;
  return { root, quality: quality === "min" ? "m" : quality, bassOffset: bass === undefined ? undefined : (bass - root + 12) % 12 };
}

function parseProgression(query: string): string[] | undefined {
  const match = query.trim().match(/^(?:prog|progression|chords)\s*:\s*(.+)$/i);
  if (!match) return undefined;
  const chords = match[1].split(/[\s,|]+/).filter(Boolean);
  return chords.length >= 2 && chords.length <= 32 && chords.every((chord) => chordShape(chord)) ? chords : [];
}

function parseArrangementQuery(query: string): string[] | undefined {
  const match = query.trim().match(/^(?:groove|feel|arrangement)\s*:\s*(.+)$/i);
  if (!match) return undefined;
  return tokens(match[1]);
}

/** Compare ordered chord windows by interval and quality, ignoring the absolute key. */
export function matchesTransposedProgression(songChords: string[], requestedChords: string[]): boolean {
  const requested = requestedChords.map(chordShape);
  if (requested.length < 2 || requested.some((chord) => !chord)) return false;
  const target = requested as Array<NonNullable<ReturnType<typeof chordShape>>>;
  const candidate = songChords.map(chordShape);
  for (let start = 0; start <= candidate.length - target.length; start++) {
    const window = candidate.slice(start, start + target.length);
    if (window.some((chord) => !chord)) continue;
    const parsed = window as Array<NonNullable<ReturnType<typeof chordShape>>>;
    const offset = (parsed[0].root - target[0].root + 12) % 12;
    if (parsed.every((chord, index) => chord.quality === target[index].quality
      && chord.bassOffset === target[index].bassOffset
      && chord.root === (target[index].root + offset) % 12)) return true;
  }
  return false;
}

/** Build once per catalogue revision so keystrokes only score compact cached text. */
export function buildSongSearchIndex(songs: LibrarySong[], aliasesBySongId: Record<string, string[]> = {}): SongSearchIndex {
  return new Map(songs.map((song) => {
    const title = normalize(song.title);
    const artist = normalize(song.artist);
    const aliases = (aliasesBySongId[song.id] ?? []).map(normalize).filter(Boolean);
    const tags = song.tags.map(normalize);
    const content = normalize([song.source, song.license, song.key, song.timeSignature, ...song.tags, songText(song)].join(" "));
    const chordProgression = songChords(song).map((chord) => chord.trim()).filter(Boolean);
    const chordSet = [...new Set(chordProgression.map(chordToken).filter(Boolean))];
    const arrangements = song.variations.slice(0, 16).map((variation) => normalize([
      variation.name,
      variation.arrangementKind,
      variation.technique,
      variation.instrument,
      variation.tuningId,
      variation.tuningLabel,
      variation.key,
      variation.timeSignature,
      variation.pattern,
      variation.feel,
    ].filter(Boolean).join(" ")));
    return [song.id, { id: song.id, title, aliases, artist, tags, content, arrangements, terms: [...new Set(tokens(`${title} ${aliases.join(" ")} ${artist} ${tags.join(" ")} ${content} ${arrangements.join(" ")}`))], chords: chordSet, chordProgression }];
  }));
}

function editDistanceAtMostOne(left: string, right: string): boolean {
  if (Math.abs(left.length - right.length) > 1) return false;
  let i = 0; let j = 0; let edits = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (left.length > right.length) i++;
    else if (right.length > left.length) j++;
    else { i++; j++; }
  }
  return edits + Number(i < left.length || j < right.length) <= 1;
}

/** Rank one all-terms query. Chord symbols are exact-first; typo tolerance is bounded. */
function rankSingleSongSearch(index: SongSearchIndex, query: string): Map<string, number> {
  const normalized = normalize(query.replace(/["']/g, " "));
  if (!normalized) return new Map([...index.keys()].map((id) => [id, 0]));
  const progressionQuery = parseProgression(query);
  if (progressionQuery) {
    if (!progressionQuery.length) return new Map();
    return new Map([...index.values()].flatMap((entry) => matchesTransposedProgression(entry.chordProgression, progressionQuery) ? [[entry.id, 240 + progressionQuery.length] as const] : []));
  }
  const arrangementQuery = parseArrangementQuery(query);
  if (arrangementQuery) {
    if (!arrangementQuery.length) return new Map();
    return new Map([...index.values()].flatMap((entry) => entry.arrangements.some((arrangement) => arrangementQuery.every((term) => arrangement.includes(term))) ? [[entry.id, 180 + arrangementQuery.length] as const] : []));
  }
  const queryTerms = [...new Set(tokens(normalized))];
  if (!queryTerms.length) return new Map();
  const queryChords = new Set(queryTerms.filter((term) => /^[a-g](?:#|b)?(?:m|maj|min|dim|aug|sus|add)?\d*(?:\/[a-g](?:#|b)?)?$/.test(term)));
  const matches = new Map<string, number>();
  for (const entry of index.values()) {
    let score = entry.title === normalized ? 140 : entry.title.startsWith(normalized) ? 100 : entry.title.includes(normalized) ? 78 : entry.aliases.some((alias) => alias === normalized) ? 132 : entry.aliases.some((alias) => alias.startsWith(normalized)) ? 96 : entry.aliases.some((alias) => alias.includes(normalized)) ? 74 : 0;
    let allTermsFound = true;
    for (const term of queryTerms) {
      if (entry.title.includes(term)) score += 28;
      else if (entry.artist.includes(term)) score += 20;
      else if (entry.tags.some((tag) => tag.includes(term))) score += 16;
      else if (entry.chords.includes(chordToken(term))) score += 36;
      else if (entry.content.includes(term)) score += 8;
      else if (term.length >= 4 && entry.terms.some((candidate) => candidate.startsWith(term))) score += 5;
      else if (term.length >= 5 && entry.terms.some((candidate) => candidate.length >= 4 && editDistanceAtMostOne(term, candidate))) score += 3;
      else { allTermsFound = false; break; }
    }
    if (!allTermsFound) continue;
    if (queryChords.size) {
      const chordMatches = [...queryChords].filter((chord) => entry.chords.includes(chord)).length;
      if (chordMatches === queryChords.size) score += 50 + chordMatches * 10;
      else score -= (queryChords.size - chordMatches) * 14;
    }
    if (score > 0) matches.set(entry.id, score);
  }
  return matches;
}

/** Split explicit OR clauses while allowing quoted phrases such as "love or let her go". */
function splitSearchAlternatives(query: string): string[] {
  const alternatives: string[] = [];
  let start = 0;
  let quote = "";
  for (let index = 0; index < query.length; index++) {
    const character = query[index];
    if ((character === "\"" || character === "'") && (index === 0 || query[index - 1] !== "\\")) {
      quote = quote === character ? "" : quote || character;
      continue;
    }
    if (!quote && query.slice(index).match(/^\s+OR\s+/i)) {
      const separator = query.slice(index).match(/^\s+OR\s+/i)?.[0] ?? "";
      alternatives.push(query.slice(start, index).trim());
      index += separator.length - 1;
      start = index + 1;
    }
  }
  alternatives.push(query.slice(start).trim());
  return alternatives.filter(Boolean);
}

/** All words in each clause must match; explicit OR clauses are unioned and scored independently. */
export function rankSongSearch(index: SongSearchIndex, query: string): Map<string, number> {
  const alternatives = splitSearchAlternatives(query);
  if (alternatives.length > 8) return new Map();
  if (alternatives.length <= 1) return rankSingleSongSearch(index, query);
  const matches = new Map<string, number>();
  for (const alternative of alternatives) {
    for (const [songId, score] of rankSingleSongSearch(index, alternative)) {
      matches.set(songId, Math.max(matches.get(songId) ?? 0, score));
    }
  }
  return matches;
}
