import { assessSongContentExport, migrateSongLibraryState, type LibrarySong, type SongLibraryCollection, type SongRightsMetadata, type SongSetlist } from "./songLibrary";

export type OfflineRehearsalPack = {
  format: "chord-hero-rehearsal-pack";
  version: 1;
  createdAt: string;
  setlist: SongSetlist;
  /** Optional collection identity; older rehearsal packs remain valid without it. */
  library?: { id: string; name: string; description?: string };
  songs: LibrarySong[];
  sourceOnly: Array<{ songId: string; title: string; artist: string; url: string; license: string; rights?: SongRightsMetadata }>;
  includesMedia: false;
};

export type RehearsalPackPortability = {
  platform: "web" | "iOS" | "Android";
  status: "full-pack" | "core-data";
  preserves: string[];
  omitted: string[];
};

/** Compare the actual pack payload to the three clients' common/imported song contracts. */
export function reviewRehearsalPackPortability(input: unknown): { targets: RehearsalPackPortability[]; notIncluded: string[] } {
  const pack = parseOfflineRehearsalPack(input);
  const core = ["song identity, title/artist and rights notes", "section order, chord/lyric/tab blocks and practice variations", "ordered setlist, capo/tuning changes, durations and source-only links"];
  const nativeFields: Array<[keyof LibrarySong, string]> = [
    ["composition", "MusicXML-style composition events"],
    ["songMap", "explicit song-map labels/order"],
    ["lyricSheets", "alternate language/transliteration lyric sheets"],
    ["builderArrangements", "alternate Song Builder arrangements"],
    ["builderRevisions", "arrangement revision history"],
    ["builderPhrases", "saved composition phrases"],
    ["builderPracticeSessions", "Song Builder section-session detail"],
    ["builderPracticeGoals", "Song Builder section goals"],
    ["partLanes", "part-specific, section-aligned lyrics, tab, and cues"],
  ];
  const present = new Set(nativeFields.filter(([field]) => pack.songs.some((song) => Boolean(song[field]))).map(([, label]) => label));
  const nativeOmissions = [...present, "external audio/video files (the pack deliberately contains no media)"];
  return {
    targets: [
      { platform: "web", status: "full-pack", preserves: [...core, ...present], omitted: ["external audio/video files"] },
      { platform: "iOS", status: "core-data", preserves: core, omitted: nativeOmissions },
      { platform: "Android", status: "core-data", preserves: core, omitted: nativeOmissions },
    ],
    notIncluded: ["practice history and mastery timelines", "recordings and local media", "private notes, annotations and device preferences"],
  };
}

const offlineRights = (song: LibrarySong) => assessSongContentExport(song).allowed;

/** Builds a bounded, portable pack. Unlicensed imported material is represented only by its source link. */
export function createOfflineRehearsalPack(setlist: SongSetlist, catalog: LibrarySong[], now = new Date().toISOString()): OfflineRehearsalPack {
  const referencedIds = new Set(setlist.entries.slice(0, 100).map((entry) => entry.songId));
  const referenced = catalog.filter((song) => referencedIds.has(song.id));
  const songs = referenced.filter(offlineRights).slice(0, 100);
  const includedIds = new Set(songs.map((song) => song.id));
  const sourceOnly = referenced.filter((song) => !includedIds.has(song.id)).slice(0, 100).map((song) => ({ songId: song.id, title: song.title, artist: song.artist, url: song.sourceUrl ?? "", license: song.license ?? "Not verified", rights: song.rights }));
  const entries = setlist.entries.slice(0, 100);
  return {
    format: "chord-hero-rehearsal-pack",
    version: 1,
    createdAt: now,
    setlist: { ...setlist, entries },
    songs,
    sourceOnly,
    includesMedia: false,
  };
}

/** Export a named collection using the same bounded, rights-aware format as a setlist. */
export function createOfflineLibraryPack(collection: SongLibraryCollection, catalog: LibrarySong[], now = new Date().toISOString()): OfflineRehearsalPack {
  const songsById = new Map(catalog.map((song) => [song.id, song]));
  const songIds = [...new Set(collection.songIds)].filter((id) => songsById.has(id)).slice(0, 100);
  const setlist: SongSetlist = {
    id: `offline-library-${collection.id}`.slice(0, 100),
    name: collection.name.slice(0, 80),
    targetDurationMinutes: Math.max(5, Math.min(600, songIds.length * 5)),
    entries: songIds.map((songId) => ({ songId, variationId: songsById.get(songId)?.variations[0]?.id })),
    createdAt: collection.createdAt,
    updatedAt: collection.updatedAt,
  };
  return { ...createOfflineRehearsalPack(setlist, catalog, now), library: { id: collection.id.slice(0, 100), name: collection.name.slice(0, 80), description: collection.description.slice(0, 500) } };
}

/** Reject malformed/oversized packs before the caller changes persisted library state. */
export function parseOfflineRehearsalPack(input: unknown): OfflineRehearsalPack {
  if (!input || typeof input !== "object") throw new Error("This file is not a Chord Hero rehearsal pack.");
  const raw = input as Partial<OfflineRehearsalPack>;
  if (raw.format !== "chord-hero-rehearsal-pack" || raw.version !== 1 || !raw.setlist || !Array.isArray(raw.songs) || !Array.isArray(raw.sourceOnly)) throw new Error("The rehearsal pack format or version is unsupported.");
  if (raw.library && (typeof raw.library.id !== "string" || typeof raw.library.name !== "string" || !raw.library.id.trim() || !raw.library.name.trim())) throw new Error("The pack's library identity is invalid.");
  if (raw.songs.length > 100 || raw.sourceOnly.length > 100 || !Array.isArray(raw.setlist.entries) || raw.setlist.entries.length > 100) throw new Error("This pack exceeds the supported song or setlist limit.");
  const validSongs = raw.songs.every((song) => song && typeof song.id === "string" && typeof song.title === "string" && Array.isArray(song.sections) && Array.isArray(song.variations));
  if (!validSongs || typeof raw.setlist.id !== "string" || typeof raw.setlist.name !== "string") throw new Error("The rehearsal pack contains incomplete song or setlist records.");
  const safeState = migrateSongLibraryState({ version: 12, collections: [], songs: raw.songs });
  const songs = safeState.songs.filter((song) => raw.setlist!.entries.some((entry) => entry.songId === song.id));
  if (songs.length !== raw.songs.length) throw new Error("Some songs could not be validated; nothing was imported.");
  const songIds = new Set(songs.map((song) => song.id));
  const sourceIds = new Set(raw.sourceOnly.filter((item) => item && typeof item.songId === "string").map((item) => item.songId));
  if (raw.setlist.entries.some((entry) => !entry || typeof entry.songId !== "string" || (!songIds.has(entry.songId) && !sourceIds.has(entry.songId)) || (entry.variationId && songIds.has(entry.songId) && (!songs.find((song) => song.id === entry.songId)?.variations.some((variation) => variation.id === entry.variationId))))) throw new Error("The setlist references a missing song, source link, or variation.");
  const entries = raw.setlist.entries.flatMap((entry) => {
    if (!entry || typeof entry.songId !== "string" || (!songIds.has(entry.songId) && !sourceIds.has(entry.songId))) return [];
    if (entry.capo !== undefined && (!Number.isInteger(entry.capo) || entry.capo < 0 || entry.capo > 12)) return [];
    if (entry.breakAfterSeconds !== undefined && (!Number.isFinite(entry.breakAfterSeconds) || entry.breakAfterSeconds < 0 || entry.breakAfterSeconds > 3600)) return [];
    const performance = entry.performance && typeof entry.performance === "object" ? {
      notes: typeof entry.performance.notes === "string" ? entry.performance.notes.slice(0, 400) : undefined,
      capo: Number.isInteger(entry.performance.capo) ? Math.max(0, Math.min(12, entry.performance.capo!)) : undefined,
      tuningId: typeof entry.performance.tuningId === "string" ? entry.performance.tuningId.slice(0, 80) : undefined,
      tempo: Number.isFinite(entry.performance.tempo) ? Math.max(40, Math.min(240, Math.round(entry.performance.tempo!))) : undefined,
      simplifiedFallback: entry.performance.simplifiedFallback === true,
    } : undefined;
    return [{ ...entry, songId: entry.songId.slice(0, 160), variationId: typeof entry.variationId === "string" ? entry.variationId.slice(0, 100) : undefined, capo: entry.capo, tuningId: typeof entry.tuningId === "string" ? entry.tuningId.slice(0, 80) : undefined, changeNotes: typeof entry.changeNotes === "string" ? entry.changeNotes.slice(0, 400) : undefined, breakAfterSeconds: entry.breakAfterSeconds, performance }];
  });
  const sourceOnly = raw.sourceOnly.flatMap((item) => {
    if (!item || typeof item.songId !== "string" || typeof item.title !== "string" || typeof item.artist !== "string" || typeof item.url !== "string") return [];
    if (!item.url) return [{ songId: item.songId.slice(0, 160), title: item.title.slice(0, 160), artist: item.artist.slice(0, 160), url: "", license: String(item.license ?? "Not verified").slice(0, 240) }];
    try { const url = new URL(item.url); if (url.protocol !== "https:" && url.protocol !== "http:") return []; return [{ songId: item.songId.slice(0, 160), title: item.title.slice(0, 160), artist: item.artist.slice(0, 160), url: url.toString().slice(0, 500), license: String(item.license ?? "Not verified").slice(0, 240), rights: item.rights && ["public-domain", "licensed", "authorized", "user-provided", "unknown"].includes(item.rights.status) ? { status: item.rights.status, evidence: item.rights.evidence?.slice(0, 500), provider: item.rights.provider?.slice(0, 120), verifiedAt: typeof item.rights.verifiedAt === "string" && !Number.isNaN(Date.parse(item.rights.verifiedAt)) ? item.rights.verifiedAt : undefined } : undefined }]; } catch { return []; }
  });
  return { format: "chord-hero-rehearsal-pack", version: 1, createdAt: typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt)) ? raw.createdAt : new Date(0).toISOString(), setlist: { ...raw.setlist, entries }, library: raw.library ? { id: raw.library.id.slice(0, 100), name: raw.library.name.trim().slice(0, 80), description: typeof raw.library.description === "string" ? raw.library.description.slice(0, 500) : undefined } : undefined, songs, sourceOnly, includesMedia: false };
}
