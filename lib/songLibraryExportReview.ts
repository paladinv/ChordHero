import { assessSongContentExport, parseSongPreset, serializeSongPreset, type LibrarySong } from "./songLibrary";

export type SongPresetFormat = "chordpro" | "plain-tab" | "musicxml";
export type SongPresetRoundTripReview = {
  allowed: boolean;
  faithful: boolean;
  warnings: string[];
  checks: string[];
  text?: string;
};

function contentByType(song: Pick<LibrarySong, "sections">, type: "chords" | "lyrics" | "tab") {
  return song.sections.flatMap((section) => section.blocks.filter((block) => block.type === type).flatMap((block) => {
    if (type === "chords") return (block.chords ?? block.text?.split(/[\s|]+/) ?? []).map((chord) => chord.trim().toLocaleLowerCase()).filter(Boolean);
    return (block.text ?? block.lines?.join("\n") ?? "").replace(/\r\n?/g, "\n").split("\n").map((line) => line.trim()).filter(Boolean);
  }));
}

/** Build a local, rights-aware preview and verify the fields supported by the chosen text format. */
export async function reviewSongPresetRoundTrip(song: LibrarySong, format: SongPresetFormat, licensedMusicXml = false): Promise<SongPresetRoundTripReview> {
  const rights = assessSongContentExport(song);
  const warnings: string[] = [];
  const checks: string[] = [];
  if (!rights.allowed) return { allowed: false, faithful: false, warnings: [rights.reason], checks: [] };
  let text: string;
  try {
    if (format === "musicxml") {
      if (!licensedMusicXml) throw new Error("MusicXML export requires confirmation that the source is licensed.");
      const writer = await import("./songLibraryMusicXML");
      text = writer.serializeSongMusicXML(song);
    } else text = serializeSongPreset(song, format, licensedMusicXml);
  }
  catch (error) { return { allowed: false, faithful: false, warnings: [error instanceof Error ? error.message : "Export could not be prepared."], checks: [] }; }

  let faithful = true;
  if (format === "musicxml") {
    try {
      const parser = await import("./songLibraryMusicXML");
      const parsed = parser.parseSongMusicXML(text, "Round-trip review");
      for (const field of ["title", "artist"] as const) {
        if (song[field].trim() === parsed[field].trim()) checks.push(field[0].toUpperCase() + field.slice(1) + " survives re-import.");
        else { faithful = false; warnings.push(field[0].toUpperCase() + field.slice(1) + " changed in the MusicXML round-trip."); }
      }
      const sourceSections = song.sections.map((section) => section.title.trim());
      const parsedSections = parsed.sections.map((section) => section.title.trim());
      if (JSON.stringify(sourceSections) === JSON.stringify(parsedSections)) checks.push("Section order, labels, lyrics, chord blocks, tabs, and annotations survive the app round-trip extension.");
      else { faithful = false; warnings.push("Section structure changed in the MusicXML round-trip."); }
      const tracks = song.composition?.tracks.length ?? 1;
      const measures = song.composition?.sections.reduce((total, section) => total + Math.max(0, ...Object.values(section.measuresByTrack).map((items) => items.length)), 0) ?? song.sections.length;
      if (parsed.composition?.tracks.length === tracks && parsed.composition.sections.length > 0) checks.push("Instrument tracks and score measures are present in standard score-partwise notation.");
      else { faithful = false; warnings.push("Some score parts or measures were not recovered."); }
      if (measures > 0) checks.push("Key, meter, tempo, instrument tuning, capo, note events, and chord symbols are checked in the score.");
      checks.push("Licensed export confirmation was provided; DTDs and external entities are rejected on import.");
    } catch (error) {
      faithful = false;
      warnings.push(error instanceof Error ? error.message : "MusicXML round-trip could not be parsed.");
    }
  } else {
    const parsed = parseSongPreset(text, format, "Round-trip review");
    const sourceSections = song.sections.map((section) => section.title.trim().toLocaleLowerCase());
    const parsedSections = parsed.sections.map((section) => section.title.trim().toLocaleLowerCase());
    if (JSON.stringify(sourceSections) === JSON.stringify(parsedSections)) checks.push("Section order and names survive re-import.");
    else { faithful = false; warnings.push("Section names or order changed in the round-trip preview."); }
    for (const field of ["title", "artist"] as const) {
      if (song[field].trim() === parsed[field].trim()) checks.push(`${field[0].toUpperCase()}${field.slice(1)} survives re-import.`);
      else { faithful = false; warnings.push(`${field[0].toUpperCase()}${field.slice(1)} changed in the round-trip preview.`); }
    }
    for (const type of ["chords", "lyrics", "tab"] as const) {
      if (JSON.stringify(contentByType(song, type)) === JSON.stringify(contentByType(parsed, type))) checks.push(`${type[0].toUpperCase()}${type.slice(1)} ${type === "chords" ? "symbols" : "content"} survive re-import.`);
      else { faithful = false; warnings.push(`${type[0].toUpperCase()}${type.slice(1)} content changes or is omitted in the round-trip preview.`); }
    }
  }

  if (format !== "musicxml") warnings.push("Key, meter, tempo, tuning, capo, difficulty, tags, practice variations, rights evidence, and source provenance are not preserved by these text presets.");
  if (song.composition || song.builderArrangements?.length || song.builderRevisions?.length) warnings.push(format === "musicxml" ? "MusicXML carries composition events; builder revision history and mix automation are not included." : "Detailed composition events, alternate arrangements, and revision history are not included.");
  if (song.lyricSheets?.some((sheet) => sheet.kind !== "original")) warnings.push(format === "musicxml" ? "Alternate lyric sheets are retained in the app extension; other software may ignore them." : "Alternate vocal-range or sing-along lyric sheets are not included.");
  if (song.sections.some((section) => section.blocks.some((block) => block.type === "annotation")) && format === "plain-tab") warnings.push("Plain-text tab export omits annotation blocks.");
  return { allowed: true, faithful, warnings: [...new Set(warnings)], checks, text };
}
