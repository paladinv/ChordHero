export type TrainerChordNameLookup = ReadonlyMap<string, unknown>;

export function isValidTrainerTransitionExclusion(value: unknown, chordNames: TrainerChordNameLookup): value is string {
  if (typeof value !== "string" || value.length > 80) return false;
  const [from, to, extra] = value.split(" → ");
  return !extra && Boolean(from && to && chordNames.has(from) && chordNames.has(to));
}

export function normalizeTrainerTransitionExclusions(value: unknown, chordNames: TrainerChordNameLookup): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => isValidTrainerTransitionExclusion(item, chordNames)))].slice(0, 80) : [];
}

export function addTrainerTransitionExclusion(items: string[], transition: string, chordNames: TrainerChordNameLookup): string[] {
  return isValidTrainerTransitionExclusion(transition, chordNames) ? [transition, ...items.filter((item) => item !== transition)].slice(0, 80) : items;
}

export function removeTrainerTransitionExclusion(items: string[], transition: string): string[] {
  return items.filter((item) => item !== transition);
}
