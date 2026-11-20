import assert from "node:assert/strict";
import { estimateTrainerLoopback, TRAINER_METRONOME_OFFSETS } from "../../lib/trainerLatency.ts";

assert.equal(estimateTrainerLoopback([]), null);
assert.equal(estimateTrainerLoopback([80, 90]), null);
assert.deepEqual(estimateTrainerLoopback([81, 78, 500, 84, -1]), { medianMs: 81, suggestedOffsetMs: -80, samples: 3 });
assert.deepEqual(estimateTrainerLoopback([9, 14, 19]), { medianMs: 14, suggestedOffsetMs: 0, samples: 3 });
assert.deepEqual(estimateTrainerLoopback([248, 260, 251, 255]), { medianMs: 253, suggestedOffsetMs: -120, samples: 4 });
assert.deepEqual(TRAINER_METRONOME_OFFSETS, [-120, -80, -40, 0, 40, 80, 120]);

console.log("Trainer loopback calibration estimates passed.");
