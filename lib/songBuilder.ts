import { CHORD_LOOKUP } from "./chords";
import type { LibrarySong, SongComposition, SongCompositionEvent, SongCompositionMeasure, SongCompositionSection, SongCompositionTrack, SongInstrument, SongMixAutomationPoint } from "./songLibrary";

export const SONG_BUILDER_TUNINGS: Record<SongInstrument, { label: string; midi: number[] }[]> = {
  guitar: [
    { label: "Standard · E A D G B E", midi: [40, 45, 50, 55, 59, 64] },
    { label: "Drop D · D A D G B E", midi: [38, 45, 50, 55, 59, 64] },
    { label: "DADGAD · D A D G A D", midi: [38, 45, 50, 55, 57, 62] },
    { label: "Open G · D G D G B D", midi: [38, 43, 50, 55, 59, 62] },
    { label: "Half-step down", midi: [39, 44, 49, 54, 58, 63] },
  ],
  ukulele: [{ label: "Standard · G C E A", midi: [67, 60, 64, 69] }],
  bass: [{ label: "Standard · E A D G", midi: [28, 33, 38, 43] }],
  piano: [{ label: "MIDI range · C2–C6", midi: [36, 48, 60, 72, 84] }],
  vocals: [{ label: "MIDI range · C3–C6", midi: [48, 60, 72, 84] }],
  percussion: [{ label: "General MIDI drum map", midi: [36, 38, 42, 45, 46, 49, 51] }],
  violin: [{ label: "Concert pitch · G3–E7", midi: [55] }],
  cello: [{ label: "Concert pitch · C2–A5", midi: [36] }],
  flute: [{ label: "Concert pitch · C4–D7", midi: [60] }],
  clarinet: [{ label: "Concert pitch · D3–Bb6", midi: [50] }],
  trumpet: [{ label: "Concert pitch · F#3–D6", midi: [54] }],
  "alto-sax": [{ label: "Concert pitch · Db3–A5", midi: [49] }],
};

const DEFAULT_TUNING: Record<SongInstrument, number[]> = {
  guitar: SONG_BUILDER_TUNINGS.guitar[0].midi,
  ukulele: SONG_BUILDER_TUNINGS.ukulele[0].midi,
  bass: SONG_BUILDER_TUNINGS.bass[0].midi,
  piano: SONG_BUILDER_TUNINGS.piano[0].midi,
  vocals: SONG_BUILDER_TUNINGS.vocals[0].midi,
  percussion: SONG_BUILDER_TUNINGS.percussion[0].midi,
  violin: SONG_BUILDER_TUNINGS.violin[0].midi,
  cello: SONG_BUILDER_TUNINGS.cello[0].midi,
  flute: SONG_BUILDER_TUNINGS.flute[0].midi,
  clarinet: SONG_BUILDER_TUNINGS.clarinet[0].midi,
  trumpet: SONG_BUILDER_TUNINGS.trumpet[0].midi,
  "alto-sax": SONG_BUILDER_TUNINGS["alto-sax"][0].midi,
};

/** Semitones from concert pitch to the printed note for common transposing instruments. */
export function writtenPitchSemitones(instrument: SongInstrument) {
  return instrument === "clarinet" || instrument === "trumpet" ? 2 : instrument === "alto-sax" ? 9 : 0;
}

/** Written pitch includes guitar and bass octave conventions plus wind transposition. */
export function writtenPitchOffset(instrument: SongInstrument) {
  return writtenPitchSemitones(instrument) + (instrument === "guitar" || instrument === "bass" ? 12 : 0);
}

function transposeKeyBySemitones(key: string, semitones: number) {
  if (!semitones) return key;
  const match = key.match(/^([A-G](?:#|b)?)(m?)$/);
  if (!match) return key;
  const root = PITCH_CLASS[match[1]];
  if (root === undefined) return key;
  const major = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const minor = ["Am", "Bbm", "Bm", "Cm", "C#m", "Dm", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m"];
  const pitch = (root + semitones + 12) % 12;
  return match[2] ? minor[pitch] : major[pitch];
}

export function transposeKeyForWrittenPart(key: string, instrument: SongInstrument) {
  return transposeKeyBySemitones(key, writtenPitchSemitones(instrument));
}

export function transposeKeyFromWrittenPart(key: string, instrument: SongInstrument) {
  return transposeKeyBySemitones(key, -writtenPitchSemitones(instrument));
}

/** Default beat groupings are expressed in denominator-note units. */
export function defaultBeatGrouping(meter: string, measureBeats?: number): number[] {
  const { numerator, denominator } = meterParts(meter);
  if (measureBeats !== undefined) {
    const units = Math.max(1, Math.round(measureBeats * denominator / 4));
    if (Math.abs(units * 4 / denominator - measureBeats) > 0.001) return [units];
    if (units !== numerator) return [units];
  }
  if (denominator === 8 && numerator === 6) return [3, 3];
  if (denominator === 8 && numerator === 9) return [3, 3, 3];
  if (denominator === 8 && numerator === 12) return [3, 3, 3, 3];
  if (numerator === 5) return [3, 2];
  if (numerator === 7) return [2, 2, 3];
  return [numerator];
}

export function parseBeatGrouping(value: string, meter: string, measureBeats?: number): number[] | null | undefined {
  if (!value.trim()) return undefined;
  const groups = value.trim().split(/[+\s]+/).map(Number);
  if (groups.length > 8 || groups.some((group) => !Number.isInteger(group) || group < 1 || group > 16)) return null;
  const { numerator, denominator } = meterParts(meter);
  const units = measureBeats === undefined ? numerator : measureBeats * denominator / 4;
  return Math.abs(groups.reduce((sum, group) => sum + group, 0) - units) < 0.001 ? groups : null;
}

export const SONG_BUILDER_KEYS = ["C", "G", "D", "A", "E", "B", "F#", "C#", "F", "Bb", "Eb", "Ab", "Am", "Em", "Bm", "F#m", "C#m", "G#m", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"];
export const SONG_BUILDER_METERS = ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8", "12/8"];
export const SONG_BUILDER_SUBDIVISIONS = [4, 8, 12, 16] as const;
export const SONG_BUILDER_DRUMS = [
  { pitch: 35, label: "Acoustic bass drum", shortLabel: "Kick" }, { pitch: 36, label: "Bass drum", shortLabel: "Kick" },
  { pitch: 37, label: "Side stick", shortLabel: "Stick" }, { pitch: 38, label: "Acoustic snare", shortLabel: "Snare" },
  { pitch: 39, label: "Hand clap", shortLabel: "Clap" }, { pitch: 40, label: "Electric snare", shortLabel: "Snare" },
  { pitch: 42, label: "Closed hi-hat", shortLabel: "Hi-hat" }, { pitch: 44, label: "Pedal hi-hat", shortLabel: "Hi-hat" },
  { pitch: 45, label: "Low tom", shortLabel: "Low tom" }, { pitch: 46, label: "Open hi-hat", shortLabel: "Open hat" },
  { pitch: 47, label: "Low-mid tom", shortLabel: "Mid tom" }, { pitch: 48, label: "High-mid tom", shortLabel: "Mid tom" },
  { pitch: 49, label: "Crash cymbal", shortLabel: "Crash" }, { pitch: 50, label: "High tom", shortLabel: "High tom" },
  { pitch: 51, label: "Ride cymbal", shortLabel: "Ride" }, { pitch: 52, label: "Chinese cymbal", shortLabel: "China" }, { pitch: 53, label: "Ride bell", shortLabel: "Ride bell" },
  { pitch: 54, label: "Tambourine", shortLabel: "Tambourine" }, { pitch: 55, label: "Splash cymbal", shortLabel: "Splash" }, { pitch: 56, label: "Cowbell", shortLabel: "Cowbell" },
  { pitch: 57, label: "Crash cymbal 2", shortLabel: "Crash 2" }, { pitch: 58, label: "Vibraslap", shortLabel: "Vibraslap" }, { pitch: 59, label: "Ride cymbal 2", shortLabel: "Ride 2" },
  { pitch: 60, label: "High bongo", shortLabel: "Bongo" }, { pitch: 61, label: "Low bongo", shortLabel: "Bongo low" }, { pitch: 62, label: "Mute high conga", shortLabel: "Conga" },
  { pitch: 63, label: "Open high conga", shortLabel: "Conga open" }, { pitch: 64, label: "Low conga", shortLabel: "Conga low" }, { pitch: 65, label: "High timbale", shortLabel: "Timbale" },
  { pitch: 66, label: "Low timbale", shortLabel: "Timbale low" }, { pitch: 67, label: "High agogo", shortLabel: "Agogo" }, { pitch: 68, label: "Low agogo", shortLabel: "Agogo low" },
  { pitch: 69, label: "Cabasa", shortLabel: "Cabasa" }, { pitch: 70, label: "Maracas", shortLabel: "Maracas" }, { pitch: 71, label: "Short whistle", shortLabel: "Whistle" },
  { pitch: 72, label: "Long whistle", shortLabel: "Whistle long" }, { pitch: 73, label: "Short guiro", shortLabel: "Guiro" }, { pitch: 74, label: "Long guiro", shortLabel: "Guiro long" },
  { pitch: 75, label: "Claves", shortLabel: "Claves" }, { pitch: 76, label: "High wood block", shortLabel: "Wood block" }, { pitch: 77, label: "Low wood block", shortLabel: "Wood block low" },
  { pitch: 78, label: "Mute cuica", shortLabel: "Cuica" }, { pitch: 79, label: "Open cuica", shortLabel: "Cuica open" }, { pitch: 80, label: "Mute triangle", shortLabel: "Triangle" },
  { pitch: 81, label: "Open triangle", shortLabel: "Triangle open" },
] as const;
export const songBuilderDrumName = (pitch: number) => SONG_BUILDER_DRUMS.find((drum) => drum.pitch === pitch)?.shortLabel ?? `Drum ${pitch}`;

const uid = (prefix: string) => `${prefix}-${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
function stableUnit(value: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) { hash ^= value.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15;
  return (hash >>> 0) / 0x1_0000_0000;
}
const makeMeasures = (count: number): SongCompositionMeasure[] => Array.from({ length: count }, (_, index) => ({ id: uid(`measure-${index + 1}`), events: [] }));

export function meterParts(value: string) {
  const match = value.match(/^\s*(\d{1,2})\s*\/\s*(2|4|8|16)\s*$/);
  if (!match) return { numerator: 4, denominator: 4 };
  const numerator = Math.max(1, Math.min(16, Number(match[1])));
  return { numerator, denominator: Number(match[2]) };
}

export function measureQuarterBeats(meter: string) {
  const { numerator, denominator } = meterParts(meter);
  return numerator * 4 / denominator;
}

export function measureClickCount(meter: string) {
  return meterParts(meter).numerator;
}

export function measureStepCount(meter: string, subdivision: number) {
  return Math.max(1, Math.round(measureQuarterBeats(meter) * subdivision / 4));
}

export function createSongComposition(key = "C", bpm = 90, timeSignature = "4/4"): SongComposition {
  const track: SongCompositionTrack = { id: uid("track"), name: "Guitar", instrument: "guitar", tuning: [...DEFAULT_TUNING.guitar], tuningLabel: SONG_BUILDER_TUNINGS.guitar[0].label, capo: 0 };
  const section: SongCompositionSection = {
    id: uid("section"), title: "Verse", kind: "verse", repeats: 1,
    measuresByTrack: { [track.id]: makeMeasures(4) }, notes: "", lyrics: "",
  };
  return { version: 1, key, bpm, timeSignature, subdivision: 8, tracks: [track], sections: [section] };
}

export function addCompositionTrack(composition: SongComposition, instrument: SongInstrument): SongComposition {
  const tuning = SONG_BUILDER_TUNINGS[instrument][0];
  const baseName = ({ "alto-sax": "Alto sax", ukulele: "Ukulele", vocals: "Vocals", percussion: "Percussion" } as Partial<Record<SongInstrument, string>>)[instrument] ?? instrument[0].toUpperCase() + instrument.slice(1);
  let name = baseName; let number = 1; while (composition.tracks.some((track) => track.name === name)) name = `${baseName} ${++number}`;
  const track: SongCompositionTrack = { id: uid("track"), name, instrument, tuning: [...tuning.midi], tuningLabel: tuning.label, capo: 0 };
  return { ...composition, tracks: [...composition.tracks, track], sections: composition.sections.map((section) => {
    const length = Math.max(1, ...Object.values(section.measuresByTrack).map((measures) => measures.length));
    return { ...section, measuresByTrack: { ...section.measuresByTrack, [track.id]: makeMeasures(length) } };
  }) };
}

export function addCompositionSection(composition: SongComposition, title = "New section"): SongComposition {
  const id = uid("section");
  const sections = composition.sections.map((section) => ({ ...section, measuresByTrack: { ...section.measuresByTrack } }));
  const measuresByTrack: Record<string, SongCompositionMeasure[]> = Object.fromEntries(composition.tracks.map((track) => [track.id, makeMeasures(4)]));
  return { ...composition, sections: [...sections, { id, title, kind: "verse", repeats: 1, notes: "", lyrics: "", measuresByTrack }] };
}

export function addCompositionMeasure(composition: SongComposition, sectionId: string): SongComposition {
  return { ...composition, sections: composition.sections.map((section) => section.id !== sectionId ? section : {
    ...section,
    measuresByTrack: Object.fromEntries(composition.tracks.map((track) => [track.id, [...(section.measuresByTrack[track.id] ?? []), ...makeMeasures(1)]])),
  }) };
}

export function reorderCompositionSection(composition: SongComposition, sectionId: string, direction: -1 | 1): SongComposition {
  const index = composition.sections.findIndex((section) => section.id === sectionId);
  const destination = index + direction;
  if (index < 0 || destination < 0 || destination >= composition.sections.length) return composition;
  const sections = [...composition.sections];
  [sections[index], sections[destination]] = [sections[destination], sections[index]];
  return { ...composition, sections };
}

export function duplicateCompositionSection(composition: SongComposition, sectionId: string): SongComposition {
  const source = composition.sections.find((section) => section.id === sectionId);
  if (!source) return composition;
  const measuresByTrack = Object.fromEntries(Object.entries(source.measuresByTrack).map(([trackId, measures]) => [trackId, measures.map((measure) => {
    const measureId = uid("measure");
    return { ...measure, id: measureId, events: measure.events.map((event) => ({ ...event, id: uid("event") })) };
  })]));
  const duplicate: SongCompositionSection = { ...source, id: uid("section"), title: `${source.title} copy`, cues: source.cues?.map((cue) => ({ ...cue, id: uid("cue") })), measuresByTrack };
  const index = composition.sections.findIndex((section) => section.id === sectionId);
  const sections = [...composition.sections];
  sections.splice(index + 1, 0, duplicate);
  return { ...composition, sections };
}

export function removeCompositionSection(composition: SongComposition, sectionId: string): SongComposition {
  if (composition.sections.length <= 1) return composition;
  return { ...composition, sections: composition.sections.filter((section) => section.id !== sectionId) };
}

export function removeCompositionTrack(composition: SongComposition, trackId: string): SongComposition {
  if (composition.tracks.length <= 1) return composition;
  return { ...composition, tracks: composition.tracks.filter((track) => track.id !== trackId), sections: composition.sections.map((section) => {
    const measuresByTrack = { ...section.measuresByTrack };
    delete measuresByTrack[trackId];
    return { ...section, measuresByTrack };
  }) };
}

export function removeCompositionMeasure(composition: SongComposition, sectionId: string, measureIndex: number): SongComposition {
  return { ...composition, sections: composition.sections.map((section) => {
    if (section.id !== sectionId) return section;
    return { ...section, cues: section.cues?.flatMap((cue) => cue.measure === measureIndex + 1 ? [] : [{ ...cue, measure: cue.measure > measureIndex + 1 ? cue.measure - 1 : cue.measure }]), measuresByTrack: Object.fromEntries(composition.tracks.map((track) => {
      const measures = [...(section.measuresByTrack[track.id] ?? [])];
      if (measures.length > 1) measures.splice(measureIndex, 1);
      return [track.id, measures];
    })) };
  }) };
}

export function measureCount(section: SongCompositionSection) {
  return Math.max(1, ...Object.values(section.measuresByTrack).map((measures) => measures.length));
}

export function chordIntervals(name: string): number[] {
  const root = name.match(/^([A-G](?:#|b)?)/)?.[1];
  const suffix = name.slice(root?.length ?? 0).split("/")[0]?.toLowerCase() ?? "";
  if (/dim|°/.test(suffix)) return /7/.test(suffix) ? [0, 3, 6, 9] : [0, 3, 6];
  if (/aug|\+/.test(suffix)) return [0, 4, 8];
  if (/sus2/.test(suffix)) return [0, 2, 7];
  if (/sus4|sus/.test(suffix)) return [0, 5, 7];
  const minor = /^m(?!aj)|min/.test(suffix);
  const fifth = /b5/.test(suffix) ? 6 : /#5/.test(suffix) ? 8 : 7;
  const tones = [0, minor ? 3 : 4, fifth];
  if (/maj7/.test(suffix)) tones.push(11);
  else if (/7|9|11|13/.test(suffix)) tones.push(10);
  if (/add9|9|11|13/.test(suffix)) tones.push(14);
  return [...new Set(tones)];
}

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const STANDARD_GUITAR = [40, 45, 50, 55, 59, 64];

export function eventMidiPitches(track: SongCompositionTrack, event: SongCompositionEvent): number[] {
  if (event.kind === "rest") return [];
  if (event.midiPitches?.length) return event.midiPitches;
  if (event.kind === "note" && event.string && event.fret !== undefined) {
    const tuningIndex = track.tuning.length - event.string;
    if (tuningIndex < 0 || tuningIndex >= track.tuning.length) return [];
    return [track.tuning[tuningIndex] + track.capo + event.fret];
  }
  if (event.kind !== "chord" || track.instrument === "percussion") return [];
  if (event.voicing?.length) return event.voicing.flatMap((fret, index) => fret === null || index >= track.tuning.length ? [] : [track.tuning[index] + track.capo + fret]);
  const rootMatch = event.chord?.match(/^([A-G](?:#|b)?)/);
  if (!rootMatch) return [];
  const root = PITCH_CLASS[rootMatch[1]] ?? 0;
  const slashBass = event.chord?.match(/\/([A-G](?:#|b)?)/)?.[1];
  if (track.instrument === "guitar" && track.tuning.length === 6 && track.tuning.every((pitch, index) => pitch === STANDARD_GUITAR[index])) {
    const shape = CHORD_LOOKUP.get(event.chord!)?.frets;
    if (shape?.length === 6) return shape.flatMap((fret, index) => fret < 0 ? [] : [track.tuning[index] + track.capo + fret]);
  }
  const intervals = chordIntervals(event.chord ?? "");
  const base = track.instrument === "bass" ? 40 : track.instrument === "ukulele" || track.instrument === "piano" || track.instrument === "vocals" ? 60 : 48;
  const notes = intervals.map((interval) => {
    const pitchClass = (root + interval) % 12;
    let midi = base + ((pitchClass - base + 120) % 12);
    if (midi < base + 3) midi += 12;
    return midi;
  });
  if (slashBass) {
    const slashPitch = PITCH_CLASS[slashBass];
    if (slashPitch !== undefined) notes.unshift(base + ((slashPitch - base + 120) % 12));
  }
  return [...new Set(notes)];
}

export type TimelineEvent = { at: number; duration: number; barIndex: number; track: SongCompositionTrack; event: SongCompositionEvent; pitches: number[] };
export type TimelineBar = {
  index: number;
  sectionId: string;
  sectionTitle: string;
  sectionKind: SongSectionSectionKind;
  repeat: number;
  measurePass?: number;
  measureIndex: number;
  meter: string;
  beatGrouping: number[];
  key: string;
  bpm: number;
  measureBeats: number;
  startsAt: number;
  duration: number;
  events: TimelineEvent[];
  tempoChanges?: Array<{ beat: number; bpm: number }>;
  tempoRamps?: Array<{ id: string; startBeat: number; endBeat: number; startBpm: number; endBpm: number }>;
};
type SongSectionSectionKind = SongCompositionSection["kind"];
export type SongTimeline = { bars: TimelineBar[]; events: TimelineEvent[]; duration: number };

export function barBeatSeconds(bar: Pick<TimelineBar, "bpm" | "tempoChanges" | "tempoRamps">, beat: number) {
  const end = Math.max(0, beat);
  const marks = [...(bar.tempoChanges ?? [])].sort((a, b) => a.beat - b.beat);
  const ramps = [...(bar.tempoRamps ?? [])].sort((a, b) => a.startBeat - b.startBeat);
  const baseline = (at: number) => {
    let value = bar.bpm;
    let latestBeat = -Infinity;
    for (const mark of marks) if (mark.beat <= at && mark.beat >= latestBeat) { value = mark.bpm; latestBeat = mark.beat; }
    for (const ramp of ramps) if (ramp.endBeat <= at && ramp.endBeat >= latestBeat) { value = ramp.endBpm; latestBeat = ramp.endBeat; }
    return Math.max(20, value);
  };
  const boundaries = [0, end, ...marks.map((mark) => mark.beat), ...ramps.flatMap((ramp) => [ramp.startBeat, ramp.endBeat])]
    .filter((value) => value >= 0 && value <= end).sort((a, b) => a - b)
    .filter((value, index, all) => index === 0 || Math.abs(value - all[index - 1]) > 1e-7);
  if (boundaries[0] !== 0) boundaries.unshift(0);
  if (boundaries.at(-1) !== end) boundaries.push(end);
  let seconds = 0;
  for (let index = 0; index < boundaries.length - 1; index += 1) {
    const from = boundaries[index]; const to = boundaries[index + 1];
    if (to <= from) continue;
    const midpoint = (from + to) / 2;
    const ramp = ramps.find((item) => midpoint >= item.startBeat && midpoint < item.endBeat);
    if (!ramp) { seconds += (to - from) * 60 / baseline(midpoint); continue; }
    const slope = (ramp.endBpm - ramp.startBpm) / (ramp.endBeat - ramp.startBeat);
    const fromBpm = Math.max(20, ramp.startBpm + slope * (from - ramp.startBeat));
    const toBpm = Math.max(20, ramp.startBpm + slope * (to - ramp.startBeat));
    seconds += Math.abs(slope) < 1e-8 ? (to - from) * 60 / fromBpm : 60 * Math.log(toBpm / fromBpm) / slope;
  }
  return seconds;
}
export function barSecondsBeat(bar: TimelineBar, seconds: number) {
  let low = 0; let high = bar.measureBeats;
  for (let i=0;i<24;i++) { const middle=(low+high)/2; if (barBeatSeconds(bar,middle)<seconds) low=middle; else high=middle; }
  return (low+high)/2;
}

/** Resolve the mix at a score position. Linear points interpolate from the previous value; legacy points hold. */
export function resolveSongMixAt(
  tracks: SongCompositionTrack[],
  points: SongMixAutomationPoint[],
  bars: TimelineBar[],
  barIndex: number,
  beat: number,
  baseMix: Record<string, { volume?: number; pan?: number; reverb?: number }> = {},
) {
  const bar = bars[barIndex];
  if (!bar) return tracks;
  const sectionBars = bars.filter((item) => item.sectionId === bar.sectionId && item.repeat === bar.repeat);
  const sectionStart = sectionBars[0]?.startsAt ?? bar.startsAt;
  const currentTime = bar.startsAt + barBeatSeconds(bar, beat);
  const positioned = points.flatMap((point, order) => {
    const targetBar = sectionBars.find((item) => item.measureIndex + 1 === point.measure);
    if (!targetBar) return [];
    return [{ point, order, at: targetBar.startsAt + barBeatSeconds(targetBar, Math.min(point.beat, targetBar.measureBeats)) }];
  }).sort((left, right) => left.at - right.at || left.order - right.order);
  const properties = ["volume", "pan", "reverb"] as const;
  return tracks.map((track) => {
    const base = baseMix[track.id] ?? {};
    const resolved = { ...track, ...base };
    for (const property of properties) {
      const fallback = base[property] ?? track[property] ?? (property === "volume" ? 1 : 0);
      const keyframes = positioned.filter((item) => item.point.trackId === track.id && item.point[property] !== undefined);
      if (!keyframes.length) { resolved[property] = fallback; continue; }
      let previous: typeof keyframes[number] | undefined;
      let next: typeof keyframes[number] | undefined;
      for (const frame of keyframes) {
        if (frame.at <= currentTime + 0.0001) previous = frame;
        else { next = frame; break; }
      }
      const previousValue = previous?.point[property] ?? fallback;
      if (next?.point.transition === "linear") {
        const fromAt = previous?.at ?? sectionStart;
        const span = next.at - fromAt;
        const amount = span > 0 ? Math.max(0, Math.min(1, (currentTime - fromAt) / span)) : 1;
        const targetValue = next.point[property]!;
        resolved[property] = previousValue + (targetValue - previousValue) * amount;
      } else resolved[property] = previousValue;
    }
    return resolved;
  });
}

function repeatMarkers(section: SongCompositionSection, measureIndex: number) {
  return Object.values(section.measuresByTrack).map((measures) => measures[measureIndex]).find((measure) => measure?.repeatStart || measure?.repeatEnd || measure?.endingPasses?.length) ?? undefined;
}

function expandedMeasureOrder(section: SongCompositionSection, outerPass: number) {
  type RepeatFrame = { start: number; pass: number; times: number };
  const order: Array<{ measureIndex: number; pass?: number }> = [];
  const stack: RepeatFrame[] = [];
  const count = measureCount(section);
  let index = 0;
  let steps = 0;
  while (index < count && steps++ < 8192 && order.length < 4096) {
    const marks = repeatMarkers(section, index);
    if (marks?.repeatStart && stack.at(-1)?.start !== index && stack.length < 8) stack.push({ start: index, pass: 1, times: marks.repeatTimes ?? 2 });
    const pass = stack.at(-1)?.pass ?? outerPass;
    if (!marks?.endingPasses?.length || marks.endingPasses.includes(pass)) order.push({ measureIndex: index, pass: stack.length ? stack.at(-1)?.pass : undefined });
    if (marks?.repeatEnd) {
      const active = stack.pop() ?? { start: 0, pass: 1, times: marks.repeatTimes ?? 2 };
      if (active.pass < active.times) {
        active.pass += 1;
        stack.push(active);
        index = active.start;
        continue;
      }
    }
    index += 1;
  }
  return order;
}

function navigationOrder(sections: SongCompositionSection[]) {
  const segno = sections.findIndex((section) => section.navigationMark === "segno");
  const coda = sections.findIndex((section) => section.navigationMark === "coda");
  const result: SongCompositionSection[] = [];
  let index = 0;
  let jumped = false;
  let codaArmed = false;
  let codaTaken = false;
  let steps = 0;
  while (index < sections.length && steps++ < Math.max(1, sections.length * 4) && result.length < 512) {
    const section = sections[index];
    result.push(section);
    if (!jumped && section.navigationJump === "da-capo") { jumped = true; codaArmed = true; index = 0; continue; }
    if (!jumped && section.navigationJump === "dal-segno" && segno >= 0) { jumped = true; codaArmed = true; index = segno; continue; }
    if (codaArmed && !codaTaken && section.navigationJump === "to-coda" && coda >= 0) { codaTaken = true; index = coda; continue; }
    if (codaArmed && section.navigationJump === "fine") break;
    index += 1;
  }
  return result;
}

export function buildSongTimeline(song: LibrarySong, sectionId?: string, tempoScale = 1, maxBars = 4096): SongTimeline {
  const composition = song.composition;
  if (!composition) return { bars: [], events: [], duration: 0 };
  const barLimit = Math.max(1, Math.min(4096, Math.round(Number(maxBars) || 4096)));
  const selectedSections = sectionId ? composition.sections.filter((section) => section.id === sectionId) : composition.sections;
  const sections = sectionId ? selectedSections : navigationOrder(selectedSections);
  const bars: TimelineBar[] = [];
  const events: TimelineEvent[] = [];
  let cursor = 0;
  for (const occurrence of sections) {
    if (bars.length >= barLimit) break;
    const source = composition.sections.find((item) => item.id === occurrence.linkedTo && !item.linkedTo);
    const section = source ? { ...source, id: occurrence.id, title: occurrence.title, repeats: occurrence.repeats, bpm: occurrence.bpm ?? source.bpm, key: occurrence.key ?? source.key, timeSignature: occurrence.timeSignature ?? source.timeSignature, navigationMark: occurrence.navigationMark, navigationJump: occurrence.navigationJump } : occurrence;
    const meter = section.timeSignature || composition.timeSignature;
    const beats = measureQuarterBeats(meter);
    const bpm = Math.max(20, Math.min(480, (section.bpm || composition.bpm) * tempoScale));

    for (let repeat = 1; repeat <= section.repeats; repeat += 1) {
      if (bars.length >= barLimit) break;
      let runningBpm = bpm;
      const measureOrder = expandedMeasureOrder(section, repeat);
      for (const measureVisit of measureOrder) {
        if (bars.length >= barLimit) break;
        const measureIndex = measureVisit.measureIndex;
        const timing = Object.values(section.measuresByTrack).find((measures) => measures[measureIndex]?.beats || measures[measureIndex]?.beatGrouping?.length || measures[measureIndex]?.tempoChanges?.length || measures[measureIndex]?.tempoRamps?.length || measures[measureIndex]?.endingPasses?.length)?.[measureIndex];
        const measureBeats = timing?.beats ?? beats;
        const tempoChanges = timing?.tempoChanges?.map((mark) => ({ beat: mark.beat, bpm: mark.bpm * tempoScale })).filter((mark) => mark.beat < measureBeats).sort((a,b)=>a.beat-b.beat);
        const tempoRamps = timing?.tempoRamps?.map((ramp) => ({ ...ramp, startBpm: ramp.startBpm * tempoScale, endBpm: ramp.endBpm * tempoScale })).filter((ramp) => ramp.startBeat < measureBeats && ramp.endBeat > 0).sort((a, b) => a.startBeat - b.startBeat);
        const startRamp = tempoRamps?.find((ramp) => ramp.startBeat === 0);
        const startingBpm=tempoChanges?.find(mark=>mark.beat===0)?.bpm??startRamp?.startBpm??runningBpm;
        const duration = barBeatSeconds({ bpm: startingBpm, tempoChanges, tempoRamps }, measureBeats);
        const index = bars.length;
        const beatGrouping = timing?.beatGrouping?.length ? timing.beatGrouping : defaultBeatGrouping(meter, measureBeats);
        const bar: TimelineBar = { index, sectionId: section.id, sectionTitle: section.title, sectionKind: section.kind, repeat, measurePass: measureVisit.pass, measureIndex, meter, beatGrouping, key: section.key ?? composition.key, bpm: startingBpm, tempoChanges, tempoRamps, measureBeats, startsAt: cursor, duration, events: [] };
        for (const track of composition.tracks) {
          const measure = section.measuresByTrack[track.id]?.[measureIndex];
          for (const event of measure?.events ?? []) {
            if (event.startBeat >= measureBeats) continue;
            const swingBeat = (beat: number) => { const whole = Math.floor(beat); const fraction = beat - whole; const swing = event.tuplet || composition.subdivision === 12 ? 0 : track.swing ?? composition.swing ?? 0; return whole + (fraction <= 0.5 ? fraction * (1 + swing) : 0.5 * (1 + swing) + (fraction - 0.5) * (1 - swing)); };
            const shiftedStart = swingBeat(event.startBeat);
            const duration = event.grace ? .08 : Math.max(0.01, barBeatSeconds(bar, swingBeat(Math.min(measureBeats, event.startBeat + event.durationBeats))) - barBeatSeconds(bar, shiftedStart));
            const baseAt = cursor + barBeatSeconds(bar, shiftedStart) - (event.grace ? .06 : 0);
            const humanize = track.humanize ?? composition.humanize ?? 0;
            const seed = `${composition.humanizeSeed ?? 1}:${section.id}:${track.id}:${measureIndex}:${repeat}:${event.id}`;
            const jitter = humanize ? (stableUnit(`${seed}:timing`) * 2 - 1) * .018 * humanize / 100 : 0;
            const velocity = humanize && event.kind !== "rest" ? Math.max(.05, Math.min(1, (event.velocity ?? .75) + (stableUnit(`${seed}:velocity`) * 2 - 1) * .07 * humanize / 100)) : event.velocity;
            const cue: TimelineEvent = { at: Math.max(cursor, Math.min(cursor + bar.duration - duration, baseAt + jitter)), duration, barIndex: index, track, event: velocity === undefined ? event : { ...event, velocity }, pitches: eventMidiPitches(track, event) };
            bar.events.push(cue);
            events.push(cue);
          }
        }
        bars.push(bar);
        cursor += duration;
        const finalTempo = [
          ...(tempoChanges ?? []).map((mark) => ({ beat: mark.beat, bpm: mark.bpm })),
          ...(tempoRamps ?? []).map((ramp) => ({ beat: ramp.endBeat, bpm: ramp.endBpm })),
        ].sort((left, right) => left.beat - right.beat).at(-1);
        runningBpm = finalTempo?.bpm ?? runningBpm;
      }
    }
  }
  events.sort((left, right) => left.at - right.at || left.track.id.localeCompare(right.track.id));
  // Preserve written events in bars; collapse tied sounds in the playback event list.
  const playbackEvents: TimelineEvent[] = [];
  const pending = new Map<string, TimelineEvent>();
  for (const cue of events) {
    const key = `${cue.track.id}:${cue.pitches.slice().sort().join()}`;
    const previous = pending.get(key);
    if (!cue.event.grace && previous && Math.abs(previous.at + previous.duration - cue.at) < 0.01 && cue.pitches.length) {
      previous.duration += cue.duration;
      if (!cue.event.tie) pending.delete(key);
    } else {
      const sound = { ...cue }; playbackEvents.push(sound);
      if (cue.event.tie) pending.set(key, sound); else pending.delete(key);
    }
  }
  return { bars, events: playbackEvents, duration: cursor };
}

export function addOrRemoveEvent(composition: SongComposition, sectionId: string, trackId: string, measureIndex: number, event: SongCompositionEvent): SongComposition {
  return { ...composition, sections: composition.sections.map((section) => {
    if (section.id !== sectionId) return section;
    const measures = [...(section.measuresByTrack[trackId] ?? makeMeasures(measureIndex + 1))];
    while (measures.length <= measureIndex) measures.push(...makeMeasures(1));
    const current = measures[measureIndex];
    const existing = current.events.find((item) => Math.abs(item.startBeat - event.startBeat) < 0.0001);
    measures[measureIndex] = { ...current, events: existing ? current.events.filter((item) => item.id !== existing.id) : [...current.events, event].sort((a, b) => a.startBeat - b.startBeat) };
    return { ...section, measuresByTrack: { ...section.measuresByTrack, [trackId]: measures } };
  }) };
}

export function updateTrackTuning(track: SongCompositionTrack, tuning: number[], label = "Custom tuning"): SongCompositionTrack {
  return { ...track, tuning: tuning.slice(0, 7).map((pitch) => Math.max(20, Math.min(96, Math.round(pitch)))), tuningLabel: label };
}

export function midiNoteLabel(midi: number) {
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  return `${names[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

export function parseTuningNotes(value: string) {
  const pitchClass: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const values = value.trim().split(/[\s,]+/).map((token) => {
    const match = token.match(/^([A-G](?:#|b)?)(-?\d)$/i);
    if (!match) return NaN;
    const semitone = pitchClass[match[1][0].toUpperCase() + match[1].slice(1)] ?? pitchClass[match[1].toUpperCase()];
    return semitone === undefined ? NaN : (Number(match[2]) + 1) * 12 + semitone;
  });
  return values.length >= 4 && values.length <= 7 && values.every(Number.isFinite) ? values : null;
}
