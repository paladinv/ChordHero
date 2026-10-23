import { wilsonInterval } from "./trainerEvidence";

export type FingeringChoice = "diagrammed" | "alternate-text";
const FINGERING_KEY = "chord-hero.trainer.fingering-preferences.v1";
const MAX_CHOICES = 50;

export function cleanRatingInterval(clean: number, total: number) {
  return wilsonInterval(clean, total);
}

export function sanitizeFingeringChoices(value: unknown): Record<string, FingeringChoice> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).slice(0, MAX_CHOICES).flatMap(([key, choice]) =>
    key.length > 0 && key.length <= 100 && (choice === "diagrammed" || choice === "alternate-text")
      ? [[key, choice]] : []));
}

export function readFingeringChoices(storage: Pick<Storage, "getItem">): Record<string, FingeringChoice> {
  try { return sanitizeFingeringChoices(JSON.parse(storage.getItem(FINGERING_KEY) ?? "{}")); } catch { return {}; }
}

export function writeFingeringChoice(storage: Pick<Storage, "setItem">, current: unknown, chordId: string, choice: FingeringChoice) {
  if (!chordId || chordId.length > 100 || choice !== "diagrammed" && choice !== "alternate-text") return sanitizeFingeringChoices(current);
  const next = { ...sanitizeFingeringChoices(current), [chordId]: choice };
  const bounded = Object.fromEntries(Object.entries(next).slice(-MAX_CHOICES));
  try { storage.setItem(FINGERING_KEY, JSON.stringify(bounded)); } catch { /* local storage may be unavailable or full */ }
  return bounded;
}

export type WeeklyPlan = { style: "comfort" | "challenge"; title: string; days: string[]; rationale: string };
export function buildWeeklyPlansFromRounds(rounds: Array<{ ratings: { clean: number; missed: number; needsWork: number } }>, weakTransitions: number, fatigue: boolean) {
  const attempts = rounds.reduce((sum, round) => sum + round.ratings.clean + round.ratings.missed + round.ratings.needsWork, 0);
  const clean = rounds.reduce((sum, round) => sum + round.ratings.clean, 0);
  return buildWeeklyPlans({ weakTransitions, recentCleanRate: attempts ? clean / attempts : null, fatigue });
}

export function buildWeeklyPlans(evidence: { weakTransitions: number; recentCleanRate: number | null; fatigue: boolean }): WeeklyPlan[] {
  const recovery = evidence.fatigue || evidence.recentCleanRate !== null && evidence.recentCleanRate < 0.65;
  const focus = evidence.weakTransitions > 0 ? `${evidence.weakTransitions} weak transition${evidence.weakTransitions === 1 ? "" : "s"}` : "the current chord route";
  return [
    { style: "comfort", title: "Recovery-first", days: ["Short, slow review of " + focus, "Rest or silent placement", "One focused pair at an easy pace", "Rest / light rhythm", "Repeat the pair; stop before fatigue", "Optional easy run-through", "Rest or reflect"], rationale: recovery ? "Recent self-ratings or fatigue evidence favor rebuilding comfortably." : "A lower-load option that protects consistency." },
    { style: "challenge", title: "Challenge-focused", days: ["Target " + focus + " at a steady pace", "Repeat the weakest pair", "Short full-route round", "Rest or light review", "Raise pace only after clean self-ratings", "Run-through with current settings", "Review evidence; keep or lower pace"], rationale: recovery ? "Choose only if you feel recovered; pace increases remain your choice." : "Recent evidence supports a measured, user-controlled progression." }
  ];
}
