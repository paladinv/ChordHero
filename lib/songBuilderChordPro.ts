import type { LibrarySong } from "./songLibrary";

const escapeDirective = (value: string) => value.replace(/[{}\r\n]/g, " ").trim();

/** Export a compact, editable ChordPro lead sheet with section and tempo metadata. */
export function exportChordPro(song: LibrarySong, sectionId?: string) {
  const composition = song.composition;
  if (!composition) throw new Error("Add a composition before exporting a ChordPro sheet.");
  const sections = sectionId ? composition.sections.filter((section) => section.id === sectionId) : composition.sections;
  if (!sections.length) throw new Error("Choose a section that belongs to this song.");
  const chordTrack = composition.tracks.find(
    (track) =>
      track.instrument !== "percussion" &&
      sections.some((section) =>
        (section.measuresByTrack[track.id] ?? []).some((measure) =>
          measure.events.some((event) => event.kind === "chord"),
        ),
      ),
  );
  const lyricTrack = composition.tracks.find(
    (track) =>
      track.instrument === "vocals" &&
      sections.some((section) =>
        (section.measuresByTrack[track.id] ?? []).some((measure) =>
          measure.events.some((event) => event.lyric),
        ),
      ),
  );
  const lines = [
    `{title: ${escapeDirective(song.title)}}`,
    `{artist: ${escapeDirective(song.artist)}}`,
    `{key: ${escapeDirective(composition.key)}}`,
    `{tempo: ${composition.bpm}}`,
    `{time: ${composition.timeSignature}}`,
    "",
  ];
  for (const section of sections) {
    lines.push(`[${escapeDirective(section.title)}]`);
    const chordMeasures = chordTrack ? section.measuresByTrack[chordTrack.id] ?? [] : [];
    const lyricMeasures = lyricTrack ? section.measuresByTrack[lyricTrack.id] ?? [] : [];
    const measureCount = Math.max(chordMeasures.length, lyricMeasures.length);
    let hasAlignedLyrics = false;
    for (let index = 0; index < measureCount; index += 1) {
      const chords = (chordMeasures[index]?.events ?? []).filter((event) => event.kind === "chord").sort((a, b) => a.startBeat - b.startBeat);
      const lyrics = (lyricMeasures[index]?.events ?? []).filter((event) => event.kind === "note" && event.lyric).sort((a, b) => a.startBeat - b.startBeat);
      if (lyrics.length) {
        hasAlignedLyrics = true;
        const words: string[] = [];
        let chordIndex = 0;
        for (const lyric of lyrics) {
          while (chordIndex < chords.length && chords[chordIndex].startBeat <= lyric.startBeat + 0.001) words.push(`[${chords[chordIndex++].chord}]`);
          words.push(lyric.lyric ?? "");
        }
        while (chordIndex < chords.length) words.push(`[${chords[chordIndex++].chord}]`);
        lines.push(words.join(" "));
      } else if (chords.length) lines.push(chords.map((event) => `[${event.chord}]`).join("  "));
    }
    if (section.lyrics?.trim() && !hasAlignedLyrics) lines.push(...section.lyrics.trim().split(/\r?\n/));
    lines.push("");
  }
  return new Blob([`${lines.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
}
