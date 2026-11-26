import type { Chord } from "../components/ChordDiagram";
import type { SongChordShapePreference } from "./songLibrary";

export type VoicingPathStep = { chordName: string; chord: Chord; handPosition: number; transitionCost: number };
export type VoicingPathPlan = { steps: VoicingPathStep[]; totalCost: number; omittedChords: string[] };

const handPosition = (chord: Chord) => {
  const fretted = chord.frets.filter((fret) => fret > 0).sort((a, b) => a - b);
  return fretted.length ? fretted[Math.floor((fretted.length - 1) / 2)] : 1;
};

export function chordShapePreferenceKey(chord: Chord): string {
  return chord.frets.join(",") + ":" + (chord.barre?.fret ?? "");
}

const spanPenalty = (chord: Chord, maxSpan: number) => {
  const fretted = chord.frets.filter((fret) => fret > 0);
  return fretted.length ? Math.max(0, Math.max(...fretted) - Math.min(...fretted) - maxSpan) * 8 : 0;
};

function shapeCost(chord: Chord, name: string, avoidBarre: boolean, maxSpan: number, preferences: SongChordShapePreference[] = []) {
  const position = handPosition(chord);
  const fretPenalty = Math.max(0, position - 5) * 1.5;
  const barrePenalty = avoidBarre && chord.barre ? 18 : 0;
  const fingerPenalty = new Set((chord.fingers ?? []).filter(Boolean)).size * 0.35;
  const preference = preferences.find((item) => item.instrument === "guitar" && item.chord.toLocaleLowerCase() === name.toLocaleLowerCase() && item.shapeKey === chordShapePreferenceKey(chord));
  const comfortBias = preference?.comfort === "preferred" ? -14 : preference?.comfort === "avoid" ? 28 : 0;
  return fretPenalty + barrePenalty + fingerPenalty + spanPenalty(chord, maxSpan) + comfortBias;
}

function transitionCost(left: Chord, right: Chord) {
  let movement = 0;
  for (let index = 0; index < 6; index += 1) {
    const a = left.frets[index] ?? -1;
    const b = right.frets[index] ?? -1;
    movement += a < 0 && b < 0 ? 0 : a < 0 || b < 0 ? 1.75 : Math.abs(a - b);
  }
  return movement + Math.abs(handPosition(left) - handPosition(right)) * 0.8;
}

/** Globally minimizes authored shape movement using a bounded dynamic-programming path. */
export function planSongVoicingPath(chordSequence: string[], catalog: Chord[], options: { avoidBarre?: boolean; maxFretSpan?: number; maximumChords?: number; preferences?: SongChordShapePreference[] } = {}): VoicingPathPlan {
  const sequence = chordSequence.map((name) => name.trim()).filter(Boolean).slice(0, Math.max(1, Math.min(64, options.maximumChords ?? 32)));
  const uniqueShapes = new Map<string, Chord[]>();
  for (const chord of catalog) {
    if (!chord || !Array.isArray(chord.frets) || chord.frets.length !== 6) continue;
    const key = chord.name.trim();
    const shapes = uniqueShapes.get(key) ?? [];
    const signature = chord.frets.join(",") + ":" + (chord.barre?.fret ?? "");
    if (shapes.some((shape) => shape.frets.join(",") + ":" + (shape.barre?.fret ?? "") === signature)) continue;
    shapes.push(chord);
    uniqueShapes.set(key, shapes);
  }
  const candidates = sequence.map((name) => (uniqueShapes.get(name) ?? []).slice(0, 12));
  const omittedChords = [...new Set(sequence.filter((_, index) => !candidates[index].length))];
  const positions = sequence.flatMap((name, index) => candidates[index].length ? [index] : []);
  if (!positions.length) return { steps: [], totalCost: 0, omittedChords };
  const maxSpan = Math.max(1, Math.min(6, options.maxFretSpan ?? 4));
  const first = positions[0];
  let costs = candidates[first].map((shape) => shapeCost(shape, sequence[first], options.avoidBarre === true, maxSpan, options.preferences));
  const backPointers: number[][] = [];
  let previousPosition = first;
  for (const position of positions.slice(1)) {
    const nextCosts = candidates[position].map((shape) => {
      let best = Number.POSITIVE_INFINITY;
      for (let priorIndex = 0; priorIndex < candidates[previousPosition].length; priorIndex += 1) {
        const prior = candidates[previousPosition][priorIndex];
        best = Math.min(best, costs[priorIndex] + transitionCost(prior, shape) + shapeCost(shape, sequence[position], options.avoidBarre === true, maxSpan, options.preferences));
      }
      return best;
    });
    backPointers.push(nextCosts.map((_, nextIndex) => {
      let bestIndex = 0; let bestCost = Number.POSITIVE_INFINITY;
      for (let priorIndex = 0; priorIndex < candidates[previousPosition].length; priorIndex += 1) {
        const score = costs[priorIndex] + transitionCost(candidates[previousPosition][priorIndex], candidates[position][nextIndex]);
        if (score < bestCost) { bestCost = score; bestIndex = priorIndex; }
      }
      return bestIndex;
    }));
    costs = nextCosts;
    previousPosition = position;
  }
  let selected = costs.indexOf(Math.min(...costs));
  const chosen = new Map<number, Chord>();
  chosen.set(positions[positions.length - 1], candidates[positions[positions.length - 1]][selected]);
  for (let layer = positions.length - 2; layer >= 0; layer -= 1) {
    selected = backPointers[layer][selected];
    chosen.set(positions[layer], candidates[positions[layer]][selected]);
  }
  const steps: VoicingPathStep[] = [];
  let previous: Chord | undefined;
  sequence.forEach((chordName, index) => {
    const chord = chosen.get(index);
    if (!chord) return;
    steps.push({ chordName, chord, handPosition: handPosition(chord), transitionCost: previous ? transitionCost(previous, chord) : 0 });
    previous = chord;
  });
  return { steps, totalCost: Math.round(Math.min(...costs) * 100) / 100, omittedChords };
}
