import type { Chord } from "../components/ChordDiagram";

export type GrooveDirection = "down" | "up" | "rest";
export type TrainerGrooveStep = { direction: GrooveDirection; accent: boolean };
export type TrainerCustomGroove = { id: string; name: string; steps: TrainerGrooveStep[] };
export type TrainerTransitionMovement = {
  changedStrings: number;
  heldFrettedStrings: number;
  newlyFrettedStrings: number;
  releasedStrings: number;
  fretTravel: number;
  fingerReassignments: number;
  estimatedCost: number;
  spanFrom: number;
  spanTo: number;
};

const GROOVE_STEPS = 8;
const GROOVE_LIMIT = 12;

function fretSpan(chord: Chord) {
  const fretted = chord.frets.slice(0, 6).filter((fret) => Number.isInteger(fret) && fret > 0);
  return fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
}

/** A bounded shape comparison, not a measurement of actual finger travel. */
export function estimateTrainerTransitionMovement(from: Chord, to: Chord): TrainerTransitionMovement {
  let changedStrings = 0;
  let heldFrettedStrings = 0;
  let newlyFrettedStrings = 0;
  let releasedStrings = 0;
  let fretTravel = 0;
  let fingerReassignments = 0;

  for (let string = 0; string < 6; string += 1) {
    const before = Number.isInteger(from.frets[string]) ? Math.max(-1, Math.min(24, from.frets[string])) : -1;
    const after = Number.isInteger(to.frets[string]) ? Math.max(-1, Math.min(24, to.frets[string])) : -1;
    if (before !== after) changedStrings += 1;
    if (before > 0 && after > 0 && before === after) heldFrettedStrings += 1;
    if (before <= 0 && after > 0) newlyFrettedStrings += 1;
    if (before > 0 && after <= 0) releasedStrings += 1;
    if (before > 0 && after > 0) fretTravel += Math.abs(after - before);
    if (before > 0 && before === after && from.fingers?.[string] && to.fingers?.[string] && from.fingers[string] !== to.fingers[string]) fingerReassignments += 1;
  }

  const estimatedCost = Math.max(0, changedStrings * 2 + fretTravel + newlyFrettedStrings + releasedStrings - heldFrettedStrings * 2);
  return { changedStrings, heldFrettedStrings, newlyFrettedStrings, releasedStrings, fretTravel, fingerReassignments, estimatedCost, spanFrom: fretSpan(from), spanTo: fretSpan(to) };
}

function normalizeGrooveStep(value: unknown): TrainerGrooveStep | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item = value as Partial<TrainerGrooveStep>;
  if (item.direction !== "down" && item.direction !== "up" && item.direction !== "rest") return null;
  return { direction: item.direction, accent: item.accent === true && item.direction !== "rest" };
}

/** Keep local rhythm recipes small and reject malformed or oversized storage data. */
export function normalizeTrainerCustomGrooves(value: unknown): TrainerCustomGroove[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(-GROOVE_LIMIT).flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Partial<TrainerCustomGroove>;
    const id = typeof item.id === "string" ? item.id.trim().slice(0, 64) : "";
    const name = typeof item.name === "string" ? item.name.trim().slice(0, 40) : "";
    if (!id || !name || seen.has(id) || !Array.isArray(item.steps) || item.steps.length !== GROOVE_STEPS) return [];
    const steps = item.steps.map(normalizeGrooveStep);
    if (steps.some((step) => !step)) return [];
    seen.add(id);
    return [{ id, name, steps: steps as TrainerGrooveStep[] }];
  });
}
