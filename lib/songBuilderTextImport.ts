import type { SongComposition, SongCompositionSection, SongSectionKind } from "./songLibrary";
import { createSongComposition, measureQuarterBeats, SONG_BUILDER_KEYS } from "./songBuilder";
import { suggestVoicings } from "./songBuilderEditing";

export type ChordChartImport = { title: string; artist: string; composition: SongComposition };

const sectionKind = (title: string): SongSectionKind => {
  const value = title.toLowerCase();
  if (/intro|opening/.test(value)) return "intro";
  if (/pre[- ]?chorus/.test(value)) return "pre-chorus";
  if (/chorus|refrain|hook/.test(value)) return "chorus";
  if (/bridge|middle 8/.test(value)) return "bridge";
  if (/solo|instrumental|break/.test(value)) return "solo";
  if (/coda/.test(value)) return "coda";
  if (/ending|outro|tag/.test(value)) return "ending";
  if (/verse/.test(value)) return "verse";
  return "other";
};

const isChord = (value: string) => /^[A-G](?:#|b)?(?:maj|min|m|M|dim|aug|sus|add|alt|b5|#5|b9|#9|b13|6|7|9|11|13|5|2|4|°|ø|\+|-)*(?:\/[A-G](?:#|b)?)?$/i.test(value.trim());
const normalizeChord = (value: string) => value.trim().replace(/(^|\/)([a-g])/g, (_match, prefix: string, root: string) => prefix + root.toUpperCase());
const freshId = (prefix: string) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;

function splitChordLine(line: string) {
  let lyric = "";
  let cursor = 0;
  const chords: Array<{ chord: string; position: number }> = [];
  for (const match of line.matchAll(/\[([^\]]+)\]/g)) {
    const index = match.index ?? 0;
    lyric += line.slice(cursor, index);
    const value = match[1].trim();
    if (isChord(value)) chords.push({ chord: normalizeChord(value), position: lyric.length });
    else lyric += match[0];
    cursor = index + match[0].length;
  }
  lyric += line.slice(cursor);
  return { lyric: lyric.trimEnd(), chords };
}

/** Convert a small, common ChordPro/plain lyric chart into editable one-line-per-bar composition data. */
export function parseChordChart(text: string): ChordChartImport {
  if (text.length > 1_000_000) throw new Error("Chord charts must be smaller than 1 MB.");
  const lines = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > 2048) throw new Error("A chord chart can contain up to 2,048 lines.");
  let title = "Untitled composition";
  let artist = "Me";
  let key = "C";
  let bpm = 90;
  let timeSignature = "4/4";
  const sectionDrafts: Array<{ title: string; lines: Array<{ lyric: string; chords: Array<{ chord: string; position: number }> }> }> = [];
  let current = { title: "Verse", lines: [] as Array<{ lyric: string; chords: Array<{ chord: string; position: number }> }> };
  const finishSection = () => {
    if (!current.lines.length) return;
    sectionDrafts.push(current);
    current = { title: "Verse", lines: [] };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("%%")) continue;
    const directive = line.match(/^\{\s*([\w-]+)\s*(?::\s*([^}]*))?\s*\}$/);
    if (directive) {
      const name = directive[1].toLowerCase().replace(/-/g, "_");
      const value = (directive[2] ?? "").trim();
      if (name === "title" && value) title = value.slice(0, 160);
      else if (name === "artist" && value) artist = value.slice(0, 160);
      else if (name === "key" && value) key = value.replace(/\s+major$/i, "").replace(/\s+minor$/i, "m").slice(0, 8);
      else if ((name === "tempo" || name === "bpm") && Number(value.match(/^\d+(?:\.\d+)?/)?.[0])) bpm = Math.max(40, Math.min(240, Math.round(Number(value.match(/^\d+(?:\.\d+)?/)?.[0]))));
      else if (["time", "time_signature", "timesig"].includes(name) && /^\d{1,2}\s*\/\s*(2|4|8|16)$/.test(value)) timeSignature = value.replace(/\s+/g, "");
      else if (name === "comment" && value) { finishSection(); current.title = value.slice(0, 120); }
      else if (["start_of_verse", "sov"].includes(name)) { finishSection(); current.title = "Verse"; }
      else if (["start_of_chorus", "soc"].includes(name)) { finishSection(); current.title = "Chorus"; }
      else if (name === "start_of_bridge") { finishSection(); current.title = "Bridge"; }
      else if (name.startsWith("start_of_")) { finishSection(); current.title = name.slice("start_of_".length).split("_").join(" ").replace(/\b\w/g, (letter: string) => letter.toUpperCase()); }
      else if (["end_of_verse", "end_of_chorus", "end_of_bridge", "eov", "eoc"].includes(name)) finishSection();
      continue;
    }
    const bracketHeading = line.match(/^\[([^\]]+)\]$/);
    if (bracketHeading && !isChord(bracketHeading[1])) { finishSection(); current.title = bracketHeading[1].slice(0, 120); continue; }
    const plainChordLine = line.match(/^chords:\s*(.+)$/i);
    if (plainChordLine) {
      const chords = plainChordLine[1].split(/\s+/).filter(isChord).slice(0, 16).map((chord, index, list) => ({ chord: normalizeChord(chord), position: list.length <= 1 ? 0 : index / (list.length - 1) * 24 }));
      current.lines.push({ lyric: "", chords });
      continue;
    }
    current.lines.push(splitChordLine(rawLine));
  }
  finishSection();
  if (!sectionDrafts.length) throw new Error("No lyric or chord lines were found. Paste ChordPro text with lines such as [C]words [G]here.");
  if (sectionDrafts.length > 64 || sectionDrafts.reduce((sum, section) => sum + section.lines.length, 0) > 512) throw new Error("A Song Builder chart supports up to 64 sections and 512 bars.");
  if (!SONG_BUILDER_KEYS.includes(key)) key = "C";

  const composition = createSongComposition(key, bpm, timeSignature);
  const track = composition.tracks[0];
  const beats = measureQuarterBeats(timeSignature);
  const step = 4 / composition.subdivision;
  const sections: SongCompositionSection[] = sectionDrafts.map((draft) => {
    let previousVoicing: Array<number | null> | undefined;
    const measures = draft.lines.map((line) => {
      const lyricLength = Math.max(1, line.lyric.length);
      const positioned = line.chords.map((item, index) => {
        const rawBeat = line.lyric.length ? Math.min(beats - step, item.position / lyricLength * beats) : (line.chords.length <= 1 ? 0 : index / line.chords.length * beats);
        return { chord: item.chord, startBeat: Math.max(0, Math.round(rawBeat / step) * step) };
      }).sort((left, right) => left.startBeat - right.startBeat);
      const deduped = positioned.filter((item, index) => index === positioned.length - 1 || Math.abs(item.startBeat - positioned[index + 1].startBeat) > 0.001);
      const events = deduped.map((item, index) => {
        const durationBeats = Math.max(step, (deduped[index + 1]?.startBeat ?? beats) - item.startBeat);
        const voicing = suggestVoicings(track, item.chord, previousVoicing)[0];
        if (voicing) previousVoicing = voicing;
        return { id: freshId("event"), kind: "chord" as const, chord: item.chord, voicing, startBeat: item.startBeat, durationBeats };
      });
      return { id: freshId("measure"), events };
    });
    const lyrics = draft.lines.map((line) => line.lyric).join("\n").trim();
    return { id: freshId("section"), title: draft.title, kind: sectionKind(draft.title), repeats: 1, lyrics, notes: "", measuresByTrack: { [track.id]: measures } };
  });
  composition.sections = sections;
  return { title, artist, composition };
}
