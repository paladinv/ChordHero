import type { SongSection } from "./songLibrary";

export type EarTrainingQuality = "major" | "minor" | "diminished" | "augmented" | "suspended";
export type SongEarTrainingCard = { chord: string; sectionId: string; sectionTitle: string; rootMidi: number; quality: EarTrainingQuality };

const pitchClasses: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const rootNames = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"];

export function parseEarTrainingChord(value: string): { rootMidi: number; quality: EarTrainingQuality } | undefined {
  const match = value.trim().match(/^([A-G](?:#|b)?)(.*?)(?:\/[A-G](?:#|b)?)?$/i);
  if (!match) return undefined;
  const root = match[1][0].toUpperCase() + match[1].slice(1);
  const pitch = pitchClasses[root];
  if (pitch === undefined) return undefined;
  const rawSuffix = match[2];
  const suffix = rawSuffix.toLowerCase();
  if (!/^(?:(?:maj|min|m|dim|°|ø|aug|\+|sus2?|sus4?|5|6|7|9|11|13|add\d{1,2}|omit\d|no\d|[#b]\d{1,2}))*$/i.test(rawSuffix)) return undefined;
  const quality: EarTrainingQuality = /m7b5|dim|°|ø/.test(suffix) ? "diminished" : /aug|\+/.test(suffix) ? "augmented" : /sus/.test(suffix) ? "suspended" : /^(?:m(?!aj)|min)/.test(rawSuffix) ? "minor" : "major";
  return { rootMidi: 60 + pitch, quality };
}

/** Builds a compact unique deck directly from the song's authored chord blocks. */
export function buildSongEarTrainingDeck(sections: SongSection[], maximum = 24): SongEarTrainingCard[] {
  const seen = new Set<string>();
  const deck: SongEarTrainingCard[] = [];
  for (const section of sections.slice(0, 64)) {
    for (const block of section.blocks.slice(0, 24)) {
      if (block.type !== "chords") continue;
      for (const rawChord of (block.chords ?? []).slice(0, 64)) {
        const chord = rawChord.trim().replace(/\s+/g, "");
        const parsed = parseEarTrainingChord(chord);
        const key = chord.toLowerCase();
        if (!parsed || seen.has(key)) continue;
        seen.add(key);
        deck.push({ chord, sectionId: section.id, sectionTitle: section.title, ...parsed });
        if (deck.length >= Math.max(1, Math.min(48, maximum))) return deck;
      }
    }
  }
  return deck;
}

export function earTrainingIntervals(quality: EarTrainingQuality): number[] {
  switch (quality) {
    case "minor": return [0, 3, 7];
    case "diminished": return [0, 3, 6];
    case "augmented": return [0, 4, 8];
    case "suspended": return [0, 5, 7];
    default: return [0, 4, 7];
  }
}

export function earTrainingRootName(midi: number): string { return rootNames[((Math.round(midi) % 12) + 12) % 12]; }
