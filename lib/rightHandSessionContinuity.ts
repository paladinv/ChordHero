import type { RightHandExercise, RightHandTechnique } from "./rightHandExercises";
import { useEffect } from "react";

export const RIGHT_HAND_SESSION_KEY = "chord-hero:right-hand:session:v1";
export type ActiveRightHandRoutine = { routineId: string; baseExerciseId: string; title: string; pattern: string[] };
export type StoredRightHandRoutine = ActiveRightHandRoutine & { technique: RightHandTechnique };
export type RightHandSession = {
  version: 1;
  exerciseId: string;
  bpm: number;
  loop: { start: number; end: number } | null;
  lessonStep: number;
  /** Optional so sessions written before custom-routine continuity remain readable. */
  activeRoutine?: StoredRightHandRoutine | null;
};

const bounded = (value: unknown, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.floor(value))) : 0;

function validPatternToken(token: unknown, technique: RightHandTechnique) {
  if (typeof token !== "string" || token.length > 16) return false;
  if (technique === "strumming") return /^(?:[DUX]|·|-)!?$/.test(token);
  if (technique === "plectrum") return /^(?:[1-6][DUX]|[DUX]|·|-)!?$/.test(token);
  return /^(?:[Ppima]{1,3}(?:[1-6])?(?:\+(?:[Ppima]{1,3}(?:[1-6])?|[1-6]))*)!?$/.test(token) || token === "·" || token === "-";
}

function validateStoredRoutine(value: unknown, exercise: RightHandExercise): StoredRightHandRoutine | null {
  if (!value || typeof value !== "object") return null;
  const routine = value as Partial<StoredRightHandRoutine>;
  const routineId = typeof routine.routineId === "string" ? routine.routineId.trim() : "";
  const title = typeof routine.title === "string" ? routine.title.trim() : "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(routineId)
    || title.length < 1 || title.length > 80 || /[\u0000-\u001f\u007f]/.test(title)
    || routine.baseExerciseId !== exercise.id || routine.technique !== exercise.technique
    || !Array.isArray(routine.pattern) || routine.pattern.length < 2 || routine.pattern.length > 32
    || !routine.pattern.every((token) => validPatternToken(token, exercise.technique))) return null;
  return { routineId, baseExerciseId: exercise.id, technique: exercise.technique, title, pattern: [...routine.pattern] };
}

export function validateRightHandSession(value: unknown, exercises: readonly RightHandExercise[]): RightHandSession | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<RightHandSession>;
  const exercise = exercises.find((item) => item.id === input.exerciseId);
  if (input.version !== 1 || !exercise) return null;
  const activeRoutine = validateStoredRoutine(input.activeRoutine, exercise);
  const max = (activeRoutine?.pattern.length ?? exercise.pattern.length) - 1;
  const start = bounded(input.loop?.start, max);
  return {
    version: 1,
    exerciseId: exercise.id,
    bpm: typeof input.bpm === "number" && Number.isFinite(input.bpm) ? Math.max(40, Math.min(180, Math.round(input.bpm))) : exercise.bpm,
    loop: input.loop && typeof input.loop === "object" ? { start, end: Math.max(start, bounded(input.loop.end, max)) } : null,
    lessonStep: bounded(input.lessonStep, max),
    activeRoutine
  };
}
export function readRightHandSession(exercises: readonly RightHandExercise[]) {
  try { return validateRightHandSession(JSON.parse(localStorage.getItem(RIGHT_HAND_SESSION_KEY) ?? "null"), exercises); } catch { return null; }
}
export function writeRightHandSession(session: RightHandSession) {
  try { if (!sessionStorage.getItem("chord-hero:right-hand:restore-pending")) localStorage.setItem(RIGHT_HAND_SESSION_KEY, JSON.stringify(session)); } catch { /* Optional local continuity. */ }
}
let pendingLesson: { cancel: () => void } | null = null;
export function saveRightHandLessonStep(exercises: readonly RightHandExercise[], exerciseId: string, step: number) {
  pendingLesson?.cancel();
  const flush = () => {
    const current = readRightHandSession(exercises);
    if (current?.exerciseId === exerciseId) {
      const exercise = exercises.find((item) => item.id === exerciseId)!;
      writeRightHandSession({ ...current, lessonStep: bounded(step, exercise.pattern.length - 1) });
    }
    cancel();
  };
  const hidden = () => { if (document.visibilityState === "hidden") flush(); };
  const timer = window.setTimeout(flush, 180);
  const cancel = () => { clearTimeout(timer); window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); pendingLesson = null; };
  pendingLesson = { cancel };
  window.addEventListener("pagehide", flush); document.addEventListener("visibilitychange", hidden);
}
export function useRightHandSessionContinuity(exercise: RightHandExercise, bpm: number, loop: RightHandSession["loop"], activeRoutine: ActiveRightHandRoutine | null, hydrated: boolean) {
  useEffect(() => {
    if (!hydrated) return;
    const flush = () => {
      const saved = readRightHandSession([exercise]);
      const next = validateRightHandSession({
        version: 1,
        exerciseId: exercise.id,
        bpm,
        loop,
        lessonStep: saved?.lessonStep ?? 0,
        activeRoutine: activeRoutine ? { ...activeRoutine, technique: exercise.technique } : null
      }, [exercise]);
      if (next) writeRightHandSession(next);
    };
    const hidden = () => { if (document.visibilityState === "hidden") flush(); };
    const timer = window.setTimeout(flush, 180);
    window.addEventListener("pagehide", flush); document.addEventListener("visibilitychange", hidden);
    return () => { clearTimeout(timer); window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", hidden); };
  }, [exercise, bpm, loop, activeRoutine, hydrated]);
}
