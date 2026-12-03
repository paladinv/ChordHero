import type { LibrarySong, SongCompositionTrack } from "./songLibrary";

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const DEGREE_LABELS = ["1", "♭2", "2", "♭3", "3", "4", "♯4", "5", "♭6", "6", "♭7", "7"];
export type NashvilleChartMode = "chords" | "numbers" | "capo-numbers";

export function nashvilleKey(songKey: string, track: SongCompositionTrack | undefined, mode: NashvilleChartMode) {
  return mode === "capo-numbers" && track?.capo ? transposeKeyBySemitones(songKey, -track.capo) : songKey;
}

function transposeKeyBySemitones(key: string, semitones: number) {
  const match = key.match(/^([A-G](?:#|b)?)(m?)$/);
  const root = match ? PITCH_CLASS[match[1]] : undefined;
  if (root === undefined) return key;
  const major = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const minor = ["Am", "Bbm", "Bm", "Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m"];
  const shifted = (root + semitones + 120) % 12;
  return match![2] ? minor[shifted] : major[shifted];
}

function transposeChordSymbol(chord: string, semitones: number) {
  const shiftRoot = (root: string) => {
    const pitch = PITCH_CLASS[root];
    if (pitch === undefined) return root;
    const names = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
    return names[(pitch + semitones + 120) % 12];
  };
  const match = chord.trim().match(/^([A-G](?:#|b)?)(.*)$/);
  if (!match || !semitones) return chord;
  const slash = match[2].match(/^(.*)\/([A-G](?:#|b)?)$/);
  return `${shiftRoot(match[1])}${slash ? `${slash[1]}/${shiftRoot(slash[2])}` : match[2]}`;
}

export function nashvilleChord(chord: string, key: string) {
  const match = chord.trim().match(/^([A-G](?:#|b)?)(.*)$/);
  const keyMatch = key.match(/^([A-G](?:#|b)?)(?:m)?$/);
  if (!match || !keyMatch || PITCH_CLASS[match[1]] === undefined || PITCH_CLASS[keyMatch[1]] === undefined) return chord;
  const degree = ((PITCH_CLASS[match[1]] - PITCH_CLASS[keyMatch[1]]) % 12 + 12) % 12;
  const slash = match[2].match(/^(.*)\/([A-G](?:#|b)?)$/);
  if (!slash) return `${DEGREE_LABELS[degree]}${match[2]}`;
  const bassPitch = PITCH_CLASS[slash[2]];
  const bassDegree = bassPitch === undefined ? slash[2] : DEGREE_LABELS[((bassPitch - PITCH_CLASS[keyMatch[1]]) % 12 + 12) % 12];
  return `${DEGREE_LABELS[degree]}${slash[1]}/${bassDegree}`;
}

export function exportNashvilleChart(song: LibrarySong, sectionId?: string, trackId?: string, capoAware = false) {
  const composition = song.composition;
  if (!composition) throw new Error("Create a composition before exporting a number chart.");
  const sections = composition.sections.filter((section) => !sectionId || section.id === sectionId);
  if (!sections.length) throw new Error("Choose a section that belongs to this song.");
  const chordTrack = composition.tracks.find((track) => track.id === trackId && sections.some((section) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "chord"))))
    ?? composition.tracks.find((track) => track.instrument !== "percussion" && sections.some((section) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "chord"))));
  const trackCapo = chordTrack && ["guitar", "ukulele", "bass"].includes(chordTrack.instrument) ? chordTrack.capo : 0;
  const capo = capoAware ? trackCapo : 0;
  const headerKey = capo ? transposeKeyBySemitones(composition.key, -capo) : composition.key;
  const lines = [
    `Title: ${song.title || "Untitled song"}`,
    `Artist: ${song.artist || "Original composition"}`,
    `Key: ${headerKey}${capo ? ` (capo ${capo}; sounding key ${composition.key})` : ""}`,
    `Tempo: ${composition.bpm} BPM`,
    `Meter: ${composition.timeSignature}`,
    "",
  ];
  for (const section of sections) {
    lines.push(`[${section.title}]`);
    const key = capoAware && capo ? transposeKeyBySemitones(section.key ?? composition.key, -capo) : section.key ?? composition.key;
    const measures = chordTrack ? section.measuresByTrack[chordTrack.id] ?? [] : [];
    for (let index = 0; index < measures.length; index += 1) {
      const chords = measures[index].events.filter((event) => event.kind === "chord" && event.chord).sort((left, right) => left.startBeat - right.startBeat).map((event) => nashvilleChord(capoAware ? event.chord! : transposeChordSymbol(event.chord!, trackCapo), key));
      lines.push(`${index + 1}. ${chords.join("  ") || "—"}`);
    }
    if (section.lyrics?.trim()) lines.push("", ...section.lyrics.trim().split(/\r?\n/));
    if (section.notes?.trim()) lines.push(`Note: ${section.notes.trim()}`);
    lines.push("");
  }
  return new Blob([`${lines.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
}

export function displayChordForLeadSheet(chord: string, key: string, mode: NashvilleChartMode, track?: SongCompositionTrack) {
  const capo = track && ["guitar", "ukulele", "bass"].includes(track.instrument) ? track.capo : 0;
  const displayedChord = mode === "capo-numbers" ? chord : transposeChordSymbol(chord, capo);
  return mode === "chords" ? displayedChord : nashvilleChord(displayedChord, key);
}

export function displayKeyForLeadSheet(key: string, track: SongCompositionTrack | undefined, mode: NashvilleChartMode) {
  return nashvilleKey(key, track, mode);
}

