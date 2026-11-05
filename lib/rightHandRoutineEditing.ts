export const RIGHT_HAND_ROUTINE_STEP_LIMIT = 32;
export const RIGHT_HAND_ROUTINE_UNDO_LIMIT = 20;
import type { RightHandTechnique } from "./rightHandExercises";
// Keep the editor helper dependency-free so it can be tested in Node without
// loading the browser exercise catalogue. This mirrors validRightHandPatternToken.
function validRightHandPatternToken(token: string, technique: RightHandTechnique) {
  if (typeof token !== "string" || token.length > 16) return false;
  if (technique === "strumming") return /^(?:[DUX]|·|-)!?$/.test(token);
  if (technique === "plectrum") return /^(?:[1-6][DUX]|[DUX]|·|-)!?$/.test(token);
  return /^(?:[Ppima]{1,3}(?:[1-6])?(?:\+(?:[Ppima]{1,3}(?:[1-6])?|[1-6]))*)!?$/.test(token) || token === "·" || token === "-";
}

function insertionIndex(index: number, length: number) {
  if (!Number.isFinite(index)) return length;
  return Math.max(0, Math.min(length, Math.trunc(index)));
}

export type RightHandRoutineEditorState = { pattern: string[]; undo: string[][] };

export function rightHandRoutineEditorState(pattern: readonly string[] = []): RightHandRoutineEditorState {
  return { pattern: [...pattern], undo: [] };
}

export function editRightHandRoutinePattern(state: RightHandRoutineEditorState, nextPattern: readonly string[], limit = RIGHT_HAND_ROUTINE_UNDO_LIMIT) {
  if (state.pattern.length === nextPattern.length && state.pattern.every((token, index) => token === nextPattern[index])) return state;
  const requestedLimit = Number.isFinite(limit) ? Math.trunc(limit) : RIGHT_HAND_ROUTINE_UNDO_LIMIT;
  const history = Math.max(1, Math.min(RIGHT_HAND_ROUTINE_UNDO_LIMIT, requestedLimit));
  const prior = history === 1 ? [] : state.undo.slice(-(history - 1));
  return { pattern: [...nextPattern], undo: [...prior, [...state.pattern]] };
}

export function undoRightHandRoutinePattern(state: RightHandRoutineEditorState): RightHandRoutineEditorState {
  const previous = state.undo.at(-1);
  if (!previous) return state;
  return { pattern: [...previous], undo: state.undo.slice(0, -1) };
}

export function insertRoutineToken(pattern: readonly string[], token: string, index: number, limit = RIGHT_HAND_ROUTINE_STEP_LIMIT) {
  if (pattern.length >= limit) return [...pattern];
  const at = insertionIndex(index, pattern.length);
  return [...pattern.slice(0, at), token, ...pattern.slice(at)];
}

export function removeRoutineToken(pattern: readonly string[], index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= pattern.length) return [...pattern];
  return [...pattern.slice(0, index), ...pattern.slice(index + 1)];
}

export function moveRoutineToken(pattern: readonly string[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (!Number.isInteger(index) || index < 0 || target < 0 || index >= pattern.length || target >= pattern.length) return [...pattern];
  const next = [...pattern];
  const moved = next[index];
  next[index] = next[target];
  next[target] = moved;
  return next;
}

export function duplicateRoutineToken(pattern: readonly string[], index: number, limit = RIGHT_HAND_ROUTINE_STEP_LIMIT) {
  if (!Number.isInteger(index) || index < 0 || index >= pattern.length || pattern.length >= limit) return [...pattern];
  return insertRoutineToken(pattern, pattern[index], index + 1, limit);
}

/** Replace one step without allowing a token from another technique into a routine. */
export function replaceRoutineToken(pattern: readonly string[], index: number, token: string, technique: RightHandTechnique) {
  if (!Number.isInteger(index) || index < 0 || index >= pattern.length || !validRightHandPatternToken(token, technique)) return [...pattern];
  const next = [...pattern];
  next[index] = token;
  return next;
}

/** Toggle the grammar's trailing `!` accent marker for one step. */
export function toggleRoutineTokenAccent(pattern: readonly string[], index: number, technique: RightHandTechnique) {
  if (!Number.isInteger(index) || index < 0 || index >= pattern.length) return [...pattern];
  const current = pattern[index];
  const unaccented = current.endsWith("!") ? current.slice(0, -1) : current;
  const nextToken = current.endsWith("!") ? unaccented : `${unaccented}!`;
  if (!validRightHandPatternToken(nextToken, technique)) return [...pattern];
  const next = [...pattern];
  next[index] = nextToken;
  return next;
}
