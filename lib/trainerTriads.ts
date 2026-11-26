import { trainerNoteMidi, TRAINER_NOTE_NAMES } from "./trainerFretboard.ts";

export type TrainerTriadQuality = "major" | "minor";
export type TrainerTriadZone = "open" | "low" | "mid" | "upper" | "high";
export type TrainerTriadShape = {
  id: string;
  root: string;
  quality: TrainerTriadQuality;
  inversion: "root position" | "first inversion" | "second inversion";
  zone: TrainerTriadZone;
  positionFret: number;
  stringSet: string;
  frets: number[];
  noteNames: string[];
  chord: { name: string; frets: number[]; fingers: Array<1 | 2 | 3 | 4 | null> };
};

const ROOT_PC: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const STRING_SETS: Array<{ indices: [number, number, number]; label: string }> = [
  { indices: [3, 4, 5], label: "G–B–high E" },
  { indices: [2, 3, 4], label: "D–G–B" },
  { indices: [1, 2, 3], label: "A–D–G" },
];
const ZONE_ORDER: TrainerTriadZone[] = ["open", "low", "mid", "upper", "high"];

export const TRAINER_TRIAD_ZONE_LABELS: Record<TrainerTriadZone, string> = {
  open: "Open–2",
  low: "3–5",
  mid: "6–8",
  upper: "9–11",
  high: "12–15",
};

function zoneForFret(position: number): TrainerTriadZone {
  return position <= 2 ? "open" : position <= 5 ? "low" : position <= 8 ? "mid" : position <= 11 ? "upper" : "high";
}

/** Build compact three-string triads in five movable neck zones. Frets are relative to capo. */
export function buildTrainerTriadShapes(root: string, quality: TrainerTriadQuality, tuningNotes: readonly string[], capo = 0): TrainerTriadShape[] {
  const rootPc = ROOT_PC[root];
  if (rootPc === undefined || tuningNotes.length !== 6 || !Number.isInteger(capo) || capo < 0 || capo > 12) return [];
  const intervals = quality === "major" ? [0, 4, 7] : [0, 3, 7];
  const pitchClasses = intervals.map((interval) => (rootPc + interval) % 12);
  const allowed = new Set(pitchClasses);
  const openMidi = tuningNotes.map(trainerNoteMidi);
  if (openMidi.some((midi) => midi === null) || openMidi.some((midi) => midi! + capo > 131)) return [];
  const maxRelativeFret = Math.min(15, 24 - capo);
  const results: TrainerTriadShape[] = [];
  const seen = new Set<string>();

  for (const stringSet of STRING_SETS) {
    const [a, b, c] = stringSet.indices;
    for (let fretA = 0; fretA <= maxRelativeFret; fretA += 1) {
      const midiA = openMidi[a]! + capo + fretA;
      const pcA = midiA % 12;
      if (!allowed.has(pcA)) continue;
      for (let fretB = 0; fretB <= maxRelativeFret; fretB += 1) {
        const midiB = openMidi[b]! + capo + fretB;
        const pcB = midiB % 12;
        if (!allowed.has(pcB) || pcB === pcA) continue;
        for (let fretC = 0; fretC <= maxRelativeFret; fretC += 1) {
          const midiC = openMidi[c]! + capo + fretC;
          const pcC = midiC % 12;
          if (!allowed.has(pcC) || pcC === pcA || pcC === pcB) continue;
          const relativeFrets = [fretA, fretB, fretC];
          const positives = relativeFrets.filter((fret) => fret > 0);
          if (positives.length && Math.max(...positives) - Math.min(...positives) > 4) continue;
          const key = `${stringSet.indices.join("")}:${relativeFrets.join(",")}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const midiNotes = [midiA, midiB, midiC];
          const bassPc = midiNotes.reduce((lowest, midi) => midi < lowest ? midi : lowest, midiNotes[0]) % 12;
          const inversion = bassPc === rootPc ? "root position" : bassPc === pitchClasses[1] ? "first inversion" : "second inversion";
          const positionFret = Math.round((fretA + fretB + fretC) / 3);
          const frets = Array.from({ length: 6 }, (_, index) => stringSet.indices.includes(index) ? relativeFrets[stringSet.indices.indexOf(index)] : -1);
          let nextFinger = 0;
          const fingers = frets.map((fret) => fret > 0 ? (++nextFinger as 1 | 2 | 3 | 4) : null);
          const noteNames = midiNotes.map((midi) => TRAINER_NOTE_NAMES[midi % 12]);
          const zone = zoneForFret(positionFret);
          results.push({
            id: key,
            root,
            quality,
            inversion,
            zone,
            positionFret,
            stringSet: stringSet.label,
            frets,
            noteNames,
            chord: { name: `${root}${quality === "minor" ? "m" : ""} triad`, frets, fingers },
          });
        }
      }
    }
  }

  return results.sort((left, right) => ZONE_ORDER.indexOf(left.zone) - ZONE_ORDER.indexOf(right.zone) || left.positionFret - right.positionFret || left.stringSet.localeCompare(right.stringSet)).slice(0, 180);
}
