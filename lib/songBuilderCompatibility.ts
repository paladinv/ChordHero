import type { LibrarySong } from "./songLibrary";
import { songTrackMidiChannel } from "./songBuilderMidi";

export type SongExchangeFormat = "midi" | "musicxml" | "guitarpro" | "chordpro" | "portable";
export type SongCompatibilityNotice = { level: "info" | "warning"; message: string };

/** Explain the musical details that survive each Song Builder interchange format. */
export function songCompatibilityReport(song: LibrarySong, format: SongExchangeFormat): SongCompatibilityNotice[] {
  const composition = song.composition;
  if (!composition) return [{ level: "warning", message: "Create a composition before exporting an exchange file." }];
  if (format === "portable") return [{ level: "info", message: "Portable composition JSON preserves the structured arrangement, tracks, tunings, timed events, lyrics, and mix and playback settings." }];

  const tracks = composition.tracks;
  const sections = composition.sections;
  const events = sections.flatMap((section) => tracks.flatMap((track) => (section.measuresByTrack[track.id] ?? []).flatMap((measure) => measure.events)));
  const hasTempoRamps = sections.some((section) => tracks.some((track) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.tempoRamps?.length)));
  const notices: SongCompatibilityNotice[] = [];
  const warn = (message: string) => notices.push({ level: "warning", message });

  if (format === "midi") {
    const midiAutomationCount = sections.reduce((count, section) => count + (section.midiAutomation?.length ?? 0), 0);
    const mixAutomationCount = sections.reduce((count, section) => count + (section.mixAutomation?.length ?? 0), 0);
    if (events.some((event) => event.kind === "chord")) warn("Chord symbols and voicing labels become pitched MIDI notes; the chord names are not retained.");
    if (events.some((event) => event.lyric) || sections.some((section) => section.lyrics?.trim())) warn("Lyrics are not included in the MIDI export.");
    if (tracks.some((track) => ["guitar", "ukulele", "bass"].includes(track.instrument) && (track.capo > 0 || !track.tuningLabel.startsWith("Standard")))) warn("Custom tunings and capo labels are not encoded in the MIDI file; note pitches are exported as heard.");
    const hasWrittenNavigation = sections.some((section) => section.navigationJump || section.navigationMark || Object.values(section.measuresByTrack).some((measures) => measures.some((measure) => measure.repeatStart || measure.repeatEnd)));
    if (sections.some((section) => section.repeats > 1 || section.linkedTo) || hasWrittenNavigation) warn("Section repeats, nested repeats, and D.C./D.S./Coda navigation are expanded into the performed sequence; their editable marks are not retained.");
    if (sections.some((section) => section.notes?.trim() || section.cues?.length)) warn("Section rehearsal notes and arrangement cues are not included in the MIDI file.");
    if (composition.swing || composition.humanize) warn("Swing and humanization affect exported timing and velocity, but their editable controls are not retained in MIDI.");
    if (hasTempoRamps) warn("Smooth tempo ramps are sampled into short MIDI tempo steps; the original ramp curves remain editable in Song Builder.");
    if (tracks.some((track) => track.sound && track.sound !== "clean" || (track.reverb ?? 0) > 0)) warn("Song Builder sound-design presets and track reverb are not embedded in MIDI; a standard General MIDI program is written instead.");
    if (midiAutomationCount || mixAutomationCount) notices.push({ level: "info", message: `${midiAutomationCount} MIDI program/controller and ${mixAutomationCount} mix automation point${midiAutomationCount + mixAutomationCount === 1 ? " is" : "s are"} exported as standard program changes and MIDI CC messages.` });
    if (sections.some((section) => section.key)) notices.push({ level: "info", message: "Section key signatures and transposed pitches are included in the conductor track." });
    if (events.some((event) => event.technique === "bend" || event.technique === "slide" || event.technique === "vibrato" || event.dynamic || event.articulation)) notices.push({ level: "info", message: "Expressive notes include velocity dynamics and pitch-bend messages; external synths may interpret these controls differently." });
    if (new Set(tracks.map((track) => songTrackMidiChannel(track, tracks))).size < tracks.length) warn("Two or more tracks share a MIDI channel. They share one program and controller stream on external devices.");
  } else if (format === "musicxml" || format === "guitarpro") {
    const formatName = format === "guitarpro" ? "Guitar Pro" : "MusicXML";
    const hasWrittenNavigation = sections.some((section) => section.navigationJump || section.navigationMark || Object.values(section.measuresByTrack).some((measures) => measures.some((measure) => measure.repeatStart || measure.repeatEnd)));
    if (sections.some((section) => section.repeats > 1 || section.linkedTo) || hasWrittenNavigation) warn(`Section repeats, nested repeats, and D.C./D.S./Coda navigation are written as the expanded played sequence rather than editable repeat marks in ${formatName}.`);
    if (sections.some((section) => section.notes?.trim() || section.cues?.length)) warn(`Section rehearsal notes and arrangement cues are not represented in ${formatName}.`);
    if (tracks.some((track) => track.sound && track.sound !== "clean" || (track.reverb ?? 0) > 0) || sections.some((section) => section.mixByTrack || section.mixAutomation?.length)) warn(`Song Builder tone presets, reverb, and mix automation are not represented in ${formatName}.`);
    if (sections.some((section) => section.lyrics?.trim()) && !events.some((event) => event.lyric)) warn(`Section-level lyric blocks are not syllable-timed ${formatName} lyrics; align lyrics to note events before exporting to preserve them.`);
    if (composition.swing || composition.humanize) warn(`Swing and humanization settings are playback controls and are not stored as editable ${formatName} settings.`);
    if (hasTempoRamps) warn(`${formatName} receives sampled tempo directions for smooth ramps; the original editable ramp curves are not retained.`);
    if (format === "guitarpro") notices.push({ level: "info", message: "Downloads are encoded as Guitar Pro 7+ files through MusicXML conversion." });
  } else {
    const chordTracks = tracks.filter((track) => track.instrument !== "percussion" && sections.some((section) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "chord"))));
    const lyricTracks = tracks.filter((track) => track.instrument === "vocals" && sections.some((section) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.lyric))));
    const hasNonChordNotes = sections.some((section) => tracks.some((track) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "note"))));
    if (chordTracks.length > 1) warn("ChordPro exports chord symbols from the first chord track only.");
    if (lyricTracks.length > 1) warn("ChordPro exports lyrics from the first vocal track only.");
    if (hasNonChordNotes) warn("Melodies, tablature, percussion, and other note-level parts are not represented in a ChordPro lead sheet.");
    if (sections.some((section) => section.notes?.trim() || section.cues?.length)) warn("Section rehearsal notes and arrangement cues are not included in ChordPro.");
    if (events.some((event) => event.kind === "chord")) warn("ChordPro keeps chord order and lyric alignment, but it cannot preserve exact beat positions or note durations.");
    if (sections.some((section) => section.repeats > 1 || section.linkedTo)) warn("Song Builder repeat counts and linked-section behavior are not retained in ChordPro.");
    if (sections.some((section) => section.bpm || section.timeSignature) || composition.sections.some((section) => Object.values(section.measuresByTrack).some((measures) => measures.some((measure) => measure.tempoChanges?.length)))) warn("Section-specific meter and tempo changes are reduced to the song-level header.");
  }

  if (!notices.length) notices.push({ level: "info", message: `This composition has no known ${format.toUpperCase()} compatibility losses in the fields the exporter supports.` });
  return notices;
}
