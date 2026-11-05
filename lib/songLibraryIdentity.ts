import type { LibrarySong } from "./songLibrary";

const normalizeIdentity = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Resolve alternate titles to the stable canonical song record. */
export function findCanonicalTitleMatch(songs: LibrarySong[], title: string, artist: string, aliasesBySongId: Record<string, string[]> = {}): LibrarySong | undefined {
  const targetTitle = normalizeIdentity(title);
  const targetArtist = normalizeIdentity(artist);
  if (!targetTitle || !targetArtist) return undefined;
  return songs.find((song) => normalizeIdentity(song.artist) === targetArtist
    && [song.title, ...(aliasesBySongId[song.id] ?? [])].some((candidate) => normalizeIdentity(candidate) === targetTitle));
}
