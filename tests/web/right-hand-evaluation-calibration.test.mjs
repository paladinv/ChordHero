import assert from "node:assert/strict";
import { compareReferenceOnsets, summarizeReliabilityCalibration } from "../../lib/rightHandAudioEvaluation.ts";

const reliable = compareReferenceOnsets([0, 500, 1000], [10, 520, 980]);
const limited = compareReferenceOnsets([0, 500, 1000], [80, 600]);
const rows = summarizeReliabilityCalibration([
  { scoreReliability: "reliable", onsetMetrics: reliable },
  { scoreReliability: "reliable", onsetMetrics: reliable },
  { scoreReliability: "limited", onsetMetrics: limited },
  { scoreReliability: "insufficient", onsetMetrics: compareReferenceOnsets([0, 500], []) }
]);
assert.deepEqual(rows.map((row) => row.label), ["reliable", "limited", "insufficient"]);
assert.deepEqual(rows[0], { label: "reliable", sampleCount: 2, meanAbsoluteErrorMs: 17, coveragePercent: 100, precisionPercent: 100 });
assert.equal(rows[1].sampleCount, 1);
assert.equal(rows[1].meanAbsoluteErrorMs, 90);
assert.equal(rows[2].meanAbsoluteErrorMs, null);
assert.equal(rows[2].coveragePercent, 0);
console.log("Right-hand evaluation reliability grouping passed.");
