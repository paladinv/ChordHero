import type { LibrarySong, SongSection } from "./songLibrary";

export type EarTrainingQuality = "major" | "minor" | "diminished" | "augmented" | "suspended";
export type SongEarTrainingCard = { chord: string; sectionId: string; sectionTitle: string; rootMidi: number; quality: EarTrainingQuality };
export type SongChordMovementCard = { from: string; to: string; sectionTitle: string; semitones: number; fromMidi: number; toMidi: number };
export type SongCadenceCard = { from: string; to: string; sectionTitle: string; cadence: "authentic" | "plagal" | "deceptive" | "other" };
export type SongRhythmCard = { id: string; sectionTitle: string; beats: number; beatPositions: number[]; feel: "steady" | "syncopated" | "sparse" };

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

export function earTrainingIntervalName(semitones: number): string {
  return ["unison", "minor 2nd", "major 2nd", "minor 3rd", "major 3rd", "perfect 4th", "tritone", "perfect 5th", "minor 6th", "major 6th", "minor 7th", "major 7th"][((Math.round(semitones) % 12) + 12) % 12];
}

/** Consecutive authored chords become a small melody/bass-motion quiz deck. */
export function buildSongChordMovementDeck(sections: SongSection[], maximum = 24): SongChordMovementCard[] {
  const deck: SongChordMovementCard[] = []; const seen = new Set<string>();
  for (const section of sections.slice(0, 64)) {
    const sequence = section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? block.text?.split(/[\s|]+/) ?? [] : []).slice(0, 128).map((chord) => ({ chord: chord.trim(), parsed: parseEarTrainingChord(chord.trim()) })).filter((item) => item.parsed);
    for (let index = 0; index + 1 < sequence.length; index += 1) {
      const from = sequence[index]; const to = sequence[index + 1];
      if (!from.parsed || !to.parsed) continue;
      const bassMidi = (item: typeof from) => { const slash = item.chord.match(/\/([A-G](?:#|b)?)/); const parsedBass = slash ? parseEarTrainingChord(slash[1]) : undefined; return parsedBass?.rootMidi ?? item.parsed!.rootMidi; };
      const fromMidi = bassMidi(from); const toMidi = bassMidi(to); const semitones = (toMidi - fromMidi + 12) % 12;
      const key = `${from.chord}:${to.chord}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key); deck.push({ from: from.chord, to: to.chord, sectionTitle: section.title, semitones, fromMidi, toMidi });
      if (deck.length >= Math.max(1, Math.min(48, maximum))) return deck;
    }
  }
  return deck;
}

export function buildSongCadenceDeck(song: LibrarySong, maximum = 24): SongCadenceCard[] {
  const tonic = parseEarTrainingChord(song.key)?.rootMidi;
  if (tonic === undefined) return [];
  const result: SongCadenceCard[] = []; const seen = new Set<string>();
  for (const section of song.sections.slice(0, 64)) {
    const chords = section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? block.text?.split(/[\s|]+/) ?? [] : []).slice(0, 128).flatMap((value) => {
      const chord = value.trim(); const parsed = parseEarTrainingChord(chord);
      return parsed ? [{ chord, root: (parsed.rootMidi - tonic + 12) % 12, quality: parsed.quality }] : [];
    });
    for (let index = 0; index + 1 < chords.length; index += 1) {
      const previous = chords[index]; const current = chords[index + 1];
      const cadence: SongCadenceCard["cadence"] = previous.root === 7 && current.root === 0 && current.quality === "major" ? "authentic" : previous.root === 5 && current.root === 0 ? "plagal" : previous.root === 7 && current.root === 9 && current.quality === "minor" ? "deceptive" : "other";
      const key = `${previous.chord}:${current.chord}:${cadence}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key); result.push({ from: previous.chord, to: current.chord, sectionTitle: section.title, cadence });
      if (result.length >= Math.max(1, Math.min(48, maximum))) return result;
    }
  }
  return result;
}

/** Label a written measure's chord-onset pattern; lyrics and inferred audio are not used. */
export function buildSongRhythmDeck(song: LibrarySong, maximum = 24): SongRhythmCard[] {
  const result: SongRhythmCard[] = []; const seen = new Set<string>();
  for (const section of song.composition?.sections.slice(0, 32) ?? []) {
    const measures = Object.entries(section.measuresByTrack).slice(0, 4).flatMap(([trackId, bars]) => {
      const track = song.composition?.tracks.find((item) => item.id === trackId);
      if (track?.muted) return [];
      return bars.slice(0, 64).map((measure, index) => ({ measure, index }));
    });
    for (const { measure, index } of measures) {
      const beats = Math.max(1, Math.min(16, measure.beats ?? Number(section.timeSignature?.split("/")[0]) ?? 4));
      const positions = [...new Set(measure.events.filter((event) => event.kind === "chord" || event.kind === "note").map((event) => Math.round(event.startBeat * 4) / 4))].sort((a, b) => a - b).slice(0, 16);
      if (!positions.length) continue;
      const fractional = positions.some((position) => Math.abs(position - Math.round(position)) > 0.05);
      const gaps = positions.slice(1).map((position, positionIndex) => position - positions[positionIndex]);
      const even = gaps.length > 0 && gaps.every((gap) => Math.abs(gap - gaps[0]) < 0.05);
      const feel = fractional ? "syncopated" : positions.length <= 2 ? "sparse" : even ? "steady" : "syncopated";
      const key = `${feel}:${beats}:${positions.join(",")}`;
      if (seen.has(key)) continue;
      seen.add(key); result.push({ id: `${section.id}:${index}`, sectionTitle: section.title, beats, beatPositions: positions, feel });
      if (result.length >= Math.max(1, Math.min(48, maximum))) return result;
    }
  }
  return result;
}
