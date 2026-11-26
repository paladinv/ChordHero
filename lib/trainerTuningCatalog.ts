import type { ChordLibraryItem } from "./chords.ts";

/** Select a bounded set of alternate catalog voicings by their intended chord label. */
export function trainerTuningCatalog(entries: readonly ChordLibraryItem[], chordName: string): ChordLibraryItem[] {
  const expected = chordName.trim().toLocaleLowerCase();
  if (!expected) return [];
  return entries.filter((entry) => entry.chord.frets.length === 6 && entry.chord.name.trim().toLocaleLowerCase() === expected).slice(0, 80);
}
