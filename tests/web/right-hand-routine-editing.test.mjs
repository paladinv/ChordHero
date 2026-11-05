import assert from "node:assert/strict";
import {
  duplicateRoutineToken,
  insertRoutineToken,
  moveRoutineToken,
  removeRoutineToken,
  replaceRoutineToken,
  editRightHandRoutinePattern,
  rightHandRoutineEditorState,
  toggleRoutineTokenAccent,
  undoRightHandRoutinePattern,
} from "../../lib/rightHandRoutineEditing.ts";
import { filterRightHandExercises } from "../../lib/rightHandExerciseDiscovery.ts";

const pattern = ["D", "U", "X"];

assert.deepEqual(insertRoutineToken(pattern, "·", 0), ["·", "D", "U", "X"], "insert adds a token at the start");
assert.deepEqual(insertRoutineToken(pattern, "·", 2), ["D", "U", "·", "X"], "insert adds a token in the middle");
assert.deepEqual(insertRoutineToken(pattern, "·", pattern.length), ["D", "U", "X", "·"], "insert adds a token at the end");
assert.deepEqual(insertRoutineToken([], "D", 0), ["D"], "insert handles an empty pattern boundary");

assert.deepEqual(moveRoutineToken(pattern, 0, -1), pattern, "first step cannot move earlier");
assert.deepEqual(moveRoutineToken(pattern, 2, 1), pattern, "last step cannot move later");
assert.deepEqual(moveRoutineToken(pattern, 1, -1), ["U", "D", "X"], "middle step moves earlier");
assert.deepEqual(moveRoutineToken(pattern, 1, 1), ["D", "X", "U"], "middle step moves later");
assert.deepEqual(moveRoutineToken([], 0, 1), [], "reorder keeps an empty pattern empty");

const fullPattern = Array.from({ length: 32 }, (_, index) => String(index));
assert.deepEqual(duplicateRoutineToken(fullPattern, 15), fullPattern, "duplicate respects the 32-step limit");
assert.deepEqual(duplicateRoutineToken(pattern, 1), ["D", "U", "U", "X"], "duplicate inserts immediately after the selected step");
assert.deepEqual(duplicateRoutineToken([], 0), [], "duplicate keeps an empty pattern empty");

assert.deepEqual(removeRoutineToken(pattern, 0), ["U", "X"], "remove preserves order after removing the first step");
assert.deepEqual(removeRoutineToken(pattern, 2), ["D", "U"], "remove preserves order after removing the last step");
assert.deepEqual(removeRoutineToken(pattern, 1), ["D", "X"], "remove preserves order after removing a middle step");
assert.deepEqual(removeRoutineToken(pattern, -1), pattern, "invalid removal leaves the pattern unchanged");
assert.deepEqual(removeRoutineToken([], 0), [], "remove handles an empty pattern boundary");

assert.deepEqual(replaceRoutineToken(pattern, 1, "D!", "strumming"), ["D", "D!", "X"], "replace validates and updates one step");
assert.deepEqual(replaceRoutineToken(pattern, 1, "P6", "strumming"), pattern, "replace rejects a token from another technique");
assert.deepEqual(toggleRoutineTokenAccent(pattern, 0, "strumming"), ["D!", "U", "X"], "accent toggle adds the grammar marker");
assert.deepEqual(toggleRoutineTokenAccent(["D!", "U", "X"], 0, "strumming"), pattern, "accent toggle removes the grammar marker");

let editor = rightHandRoutineEditorState(pattern);
editor = editRightHandRoutinePattern(editor, insertRoutineToken(editor.pattern, "·", 1));
assert.deepEqual(editor.pattern, ["D", "·", "U", "X"], "routine editor records its previous pattern before edits");
assert.deepEqual(undoRightHandRoutinePattern(editor).pattern, pattern, "undo restores the exact previous token sequence");
assert.deepEqual(undoRightHandRoutinePattern(rightHandRoutineEditorState(pattern)).pattern, pattern, "undo without edits is a safe no-op");
for (let index = 0; index < 25; index += 1) editor = editRightHandRoutinePattern(editor, [...editor.pattern, index % 2 ? "D" : "U"]);
assert.equal(editor.undo.length, 20, "routine editor bounds undo history");

const catalogue = [
  { id: "strum-a", technique: "strumming", difficulty: "beginner", title: "Downbeat pulse", focus: "Even quarter-note rhythm", coaching: "Relax your wrist", bpm: 70, subdivision: "Quarter notes", pattern: ["D", "D"] },
  { id: "pick-b", technique: "plectrum", difficulty: "intermediate", title: "String crossing", focus: "Alternate picking", coaching: "Keep the pick shallow", bpm: 90, subdivision: "Eighth notes", pattern: ["5D", "4U"] },
];
assert.deepEqual(filterRightHandExercises(catalogue, "pick shallow", "all").map((item) => item.id), ["pick-b"], "search includes coaching cues");
assert.deepEqual(filterRightHandExercises(catalogue, "5D", "all").map((item) => item.id), ["pick-b"], "search includes playable pattern tokens");
assert.deepEqual(filterRightHandExercises(catalogue, "", "new", { "strum-a": { sessions: 1 } }).map((item) => item.id), ["pick-b"], "new filter excludes practiced drills");
assert.deepEqual(filterRightHandExercises(catalogue, "", "clean", { "strum-a": { cleanSessions: 1 } }).map((item) => item.id), ["strum-a"], "clean filter follows the saved clean-round count");
assert.deepEqual(filterRightHandExercises(catalogue, "rhythm shallow", "all").map((item) => item.id), [], "all search terms must match the same drill");

console.log("Right-hand routine editing transformations passed.");
