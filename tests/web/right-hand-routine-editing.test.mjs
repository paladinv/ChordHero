import assert from "node:assert/strict";
import {
  duplicateRoutineToken,
  insertRoutineToken,
  moveRoutineToken,
  removeRoutineToken,
  replaceRoutineToken,
  toggleRoutineTokenAccent,
} from "../../lib/rightHandRoutineEditing.ts";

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

console.log("Right-hand routine editing transformations passed.");
