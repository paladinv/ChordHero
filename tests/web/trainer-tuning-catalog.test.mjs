import assert from "node:assert/strict";
import { trainerTuningCatalog } from "../../lib/trainerTuningCatalog.ts";

const catalog = [
  { id: "c-major-open", root: "C", quality: "major", inversion: "standard", chord: { name: "C", frets: [-1, 3, 2, 0, 1, 0], fingers: [] } },
  { id: "c-major-altered", root: "C", quality: "major", inversion: "standard", chord: { name: "C", frets: [-1, 3, 2, 0, 1, 2], fingers: [] } },
];
const standard = trainerTuningCatalog(catalog, "C");
assert.equal(standard.length, 2);
assert.equal(standard[0].id, "c-major-open");
assert.ok(standard.every((entry) => entry.chord.frets.length === 6));
assert.deepEqual(trainerTuningCatalog(catalog, ""), []);
assert.deepEqual(trainerTuningCatalog(catalog, "D"), []);

console.log("Trainer tuning-specific voicing catalog checks passed");
