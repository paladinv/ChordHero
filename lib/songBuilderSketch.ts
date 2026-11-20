import type { SongComposition, SongCompositionEvent, SongCompositionSection, SongCompositionTrack } from "./songLibrary";
import { addCompositionTrack, measureQuarterBeats } from "./songBuilder";
import { chordsForProgression, type ProgressionPattern } from "./songBuilderProgressions";

export type SongSketchForm = "pop" | "simple" | "aaba";
export type SongSketchStyle = "acoustic" | "rock" | "folk" | "soul";
export type SongSketchRange = "low" | "middle" | "high";

const FORMS: Record<SongSketchForm, Array<{ title: string; kind: SongCompositionSection["kind"]; repeats?: number }>> = {
  pop: [
    { title: "Intro", kind: "intro" }, { title: "Verse 1", kind: "verse" }, { title: "Pre-chorus", kind: "pre-chorus" },
    { title: "Chorus", kind: "chorus" }, { title: "Verse 2", kind: "verse" }, { title: "Chorus", kind: "chorus" },
    { title: "Bridge", kind: "bridge" }, { title: "Final chorus", kind: "chorus" }, { title: "Outro", kind: "ending" },
  ],
  simple: [
    { title: "Verse 1", kind: "verse" }, { title: "Chorus", kind: "chorus" }, { title: "Verse 2", kind: "verse" },
    { title: "Chorus", kind: "chorus" }, { title: "Bridge", kind: "bridge" }, { title: "Final chorus", kind: "chorus" },
  ],
  aaba: [
    { title: "A · Verse", kind: "verse" }, { title: "A · Verse", kind: "verse" }, { title: "B · Bridge", kind: "bridge" },
    { title: "A · Return", kind: "verse" }, { title: "Coda", kind: "coda" },
  ],
};

const PITCH_CLASS: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const id = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;

function rootMidi(chord: string) {
  const root = chord.match(/^[A-G](?:#|b)?/)?.[0] ?? "C";
  return 36 + (PITCH_CLASS[root] ?? 0);
}

function makeEvent(kind: SongCompositionEvent["kind"], startBeat: number, durationBeats: number, patch: Partial<SongCompositionEvent> = {}): SongCompositionEvent {
  return { id: id("sketch-event"), kind, startBeat, durationBeats, velocity: 0.72, ...patch };
}

/** Builds a complete, editable form with chord, bass, and drum foundations. */
export function generateSongSketch(
  source: SongComposition,
  options: { progression: ProgressionPattern; form: SongSketchForm; barsPerSection: 4 | 8; includeBass: boolean; includeDrums: boolean; style?: SongSketchStyle; difficulty?: number; density?: number; includeMelody?: boolean; melodyRange?: SongSketchRange },
): SongComposition {
  let composition = structuredClone(source);
  if (options.includeBass && !composition.tracks.some((track) => track.instrument === "bass")) composition = addCompositionTrack(composition, "bass");
  if (options.includeDrums && !composition.tracks.some((track) => track.instrument === "percussion")) composition = addCompositionTrack(composition, "percussion");
  if (options.includeMelody && !composition.tracks.some((track) => track.instrument === "vocals")) composition = addCompositionTrack(composition, "vocals");
  const chordTrack = composition.tracks.find((track) => ["guitar", "ukulele", "piano"].includes(track.instrument)) ?? composition.tracks.find((track) => track.instrument !== "percussion" && track.instrument !== "bass");
  if (!chordTrack) throw new Error("Add a guitar, ukulele, or piano track before generating a song sketch.");
  const bassTrack = options.includeBass ? composition.tracks.find((track) => track.instrument === "bass") : undefined;
  const drumTrack = options.includeDrums ? composition.tracks.find((track) => track.instrument === "percussion") : undefined;
  const melodyTrack = options.includeMelody ? composition.tracks.find((track) => track.instrument === "vocals") : undefined;
  const style = options.style ?? "acoustic";
  const difficulty = Math.max(1, Math.min(5, Math.round(options.difficulty ?? 2)));
  const density = Math.max(1, Math.min(5, Math.round(options.density ?? 2)));
  const range = options.melodyRange ?? "middle";
  const rangeBounds = range === "low" ? [48, 60] : range === "high" ? [64, 84] : [55, 72];
  const quarterBeats = measureQuarterBeats(composition.timeSignature);
  const chords = chordsForProgression(composition.key, options.progression);
  const sections: SongCompositionSection[] = FORMS[options.form].map((formSection, sectionIndex) => {
    const measuresByTrack: SongCompositionSection["measuresByTrack"] = {};
    for (const track of composition.tracks) {
      measuresByTrack[track.id] = Array.from({ length: options.barsPerSection }, (_, measureIndex) => {
        const events: SongCompositionEvent[] = [];
        const chord = chords[measureIndex % chords.length];
        if (track.id === chordTrack.id) {
          const pulse = density >= 4 ? 0.5 : density >= 3 ? 1 : quarterBeats;
          const count = Math.max(1, Math.ceil(quarterBeats / pulse));
          for (let strum = 0; strum < count; strum += 1) {
            const beat = strum * pulse;
            const isUp = style === "folk" ? strum % 2 === 1 : style === "soul" && strum % 2 === 1;
            events.push(makeEvent("chord", beat, Math.min(pulse, quarterBeats - beat), { chord, ...(isUp ? { technique: "strum-up" as const } : {}), strumSeconds: difficulty >= 4 ? 0.018 : 0.01, accent: strum === 0 }));
          }
        }
        if (track.id === bassTrack?.id) {
          const root = rootMidi(chord);
          const beatGap = density >= 4 ? Math.max(.5, quarterBeats / 4) : Math.max(1, quarterBeats / 2);
          for (let beat = 0, pulse = 0; beat < quarterBeats; beat += beatGap, pulse += 1) {
            const fifth = pulse % 2 === 1;
            const octave = difficulty >= 4 && pulse % 4 === 3 ? 12 : 0;
            events.push(makeEvent("note", beat, Math.min(beatGap, quarterBeats - beat), { midiPitches: [root + (fifth ? 7 : 0) + octave], accent: pulse === 0 }));
          }
        }
        if (track.id === drumTrack?.id) {
          const pulseCount = Math.max(1, Math.round(quarterBeats));
          for (let pulse = 0; pulse < pulseCount; pulse += 1) {
            const isBackbeat = pulse % 2 === 1;
            const kick = style === "rock" ? pulse % 2 === 0 : style === "soul" ? pulse === 0 || pulse === 3 : pulse === 0 || style === "acoustic" && pulse === 2;
            const snare = style === "folk" ? pulse === Math.floor(quarterBeats / 2) : isBackbeat;
            if (kick) events.push(makeEvent("note", pulse, 0.25, { midiPitches: [36], accent: pulse === 0, velocity: pulse === 0 ? 0.82 : 0.68 }));
            if (snare) events.push(makeEvent("note", pulse, 0.25, { midiPitches: [38], accent: style === "rock" && pulse === 3, velocity: 0.62 }));
            const hatStep = density <= 2 ? 1 : density <= 4 ? 0.5 : 0.25;
            for (let fraction = 0; fraction < 1; fraction += hatStep) {
              const beat = pulse + fraction;
              if (beat < quarterBeats) events.push(makeEvent("note", beat, 0.125, { midiPitches: [style === "soul" && fraction > 0 ? 46 : 42], velocity: fraction === 0 ? 0.28 : 0.18 }));
            }
          }
        }
        if (track.id === melodyTrack?.id) {
          const root = rootMidi(chord);
          const noteCount = density >= 5 ? 8 : density >= 3 ? 4 : 2;
          const grid = quarterBeats / noteCount;
          const contour = sectionIndex % 2 === 0 ? [0, 4, 7, 4, 2, 4, 7, 9] : [7, 4, 2, 0, 2, 4, 2, 0];
          for (let noteIndex = 0; noteIndex < noteCount; noteIndex += 1) {
            const interval = contour[noteIndex % contour.length];
            const desired = root + 12 * (range === "high" ? 3 : range === "low" ? 1 : 2) + interval;
            const midi = Math.max(rangeBounds[0], Math.min(rangeBounds[1], desired));
            events.push(makeEvent("note", noteIndex * grid, grid * (difficulty >= 4 && noteIndex % 2 === 0 ? 0.8 : 0.95), { midiPitches: [midi], velocity: noteIndex === 0 ? 0.7 : 0.58 }));
          }
        }
        return { id: id("sketch-measure"), events };
      });
    }
    return { id: id("sketch-section"), title: formSection.title, kind: formSection.kind, repeats: formSection.repeats ?? 1, notes: "Generated sketch — adjust chords, parts, and dynamics to taste.", lyrics: "", measuresByTrack };
  });
  return { ...composition, sections };
}
