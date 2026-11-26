import { composeChordFormula } from "./chordChartNext.ts";

export type CustomChordFormula = { id: string; name: string; root: string; tokens: string };
export const MAX_CUSTOM_CHORD_FORMULAS = 24;

export function normalizeCustomChordFormulas(value: unknown): CustomChordFormula[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.slice(-MAX_CUSTOM_CHORD_FORMULAS).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<CustomChordFormula>;
    const root = typeof item.root === "string" ? item.root.trim().slice(0, 3) : "";
    const tokens = typeof item.tokens === "string" ? item.tokens.trim().replace(/\s+/g, " ").slice(0, 48) : "";
    if (!composeChordFormula(root, tokens).valid) return [];
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 80) : `formula-${index + 1}`;
    if (ids.has(id)) return [];
    ids.add(id);
    return [{ id, name: typeof item.name === "string" ? item.name.trim().slice(0, 60) || `${root} ${tokens}` : `${root} ${tokens}`, root, tokens }];
  });
}

export function upsertCustomChordFormula(values: unknown, item: CustomChordFormula) {
  const current = normalizeCustomChordFormulas(values);
  const valid = normalizeCustomChordFormulas([item])[0];
  if (!valid) return current;
  return [...current.filter((formula) => formula.id !== valid.id), valid].slice(-MAX_CUSTOM_CHORD_FORMULAS);
}

export function removeCustomChordFormula(values: unknown, id: string) {
  return normalizeCustomChordFormulas(values).filter((formula) => formula.id !== id);
}
