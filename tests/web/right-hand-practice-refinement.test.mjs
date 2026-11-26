import assert from "node:assert/strict";
import { transferRightHandPattern } from "../../lib/rightHandPracticeRefinement.ts";

const strumToPick = transferRightHandPattern(["D", "·", "U!", "X"], "strumming", "plectrum");
assert.deepEqual(strumToPick.pattern, ["6D", "·", "3U!", "X"]);
assert.equal(strumToPick.warnings.length, 0);
const pickToFinger = transferRightHandPattern(["5D", "2U!", "·"], "plectrum", "fingerpicking");
assert.deepEqual(pickToFinger.pattern, ["P5", "i2!", "·"]);
const fingerToStrum = transferRightHandPattern(["P6", "i3", "P4+m2!", "·"], "fingerpicking", "strumming");
assert.deepEqual(fingerToStrum.pattern, ["D", "U", "D!", "·"]);
assert.ok(fingerToStrum.warnings.some((warning) => warning.includes("simultaneous fingerstyle pinch")));
const mutedFinger = transferRightHandPattern(["X", "P6!"], "strumming", "fingerpicking");
assert.deepEqual(mutedFinger.pattern, ["·", "P4+m2!"]);
assert.ok(mutedFinger.warnings.some((warning) => warning.includes("muted steps become rests")));
console.log("Cross-technique rhythm conversion checks passed.");
