import assert from "node:assert/strict";
import { analyzeTrainerStrumTiming } from "../../lib/trainerStrumTiming.ts";

const exact = analyzeTrainerStrumTiming(Array.from({ length: 8 }, (_, beat) => beat * 600), 100, 8);
assert.equal(exact.detectedBeats, 8);
assert.equal(exact.consistencyScore, 100);
assert.equal(exact.meanSignedOffsetMs, 0);
assert.equal(exact.missedBeats.length, 0);

const late = analyzeTrainerStrumTiming(Array.from({ length: 8 }, (_, beat) => beat * 1000 + 96), 60, 8);
assert.equal(late.meanSignedOffsetMs, 96);
assert.equal(late.missedBeats.length, 0);
assert.ok(late.consistencyScore < 100 && late.consistencyScore > 0);

const incomplete = analyzeTrainerStrumTiming([0, 501, 1500, -50, Number.NaN], 120, 4);
assert.equal(incomplete.detectedBeats, 3);
assert.deepEqual(incomplete.missedBeats, [3]);
assert.equal(incomplete.extraOnsets, 0);
assert.equal(analyzeTrainerStrumTiming([], 1, 0).consistencyScore, null);
assert.equal(analyzeTrainerStrumTiming([0, 0, 50], 60, 1).extraOnsets, 2);

console.log("Trainer strum timing checks passed");
