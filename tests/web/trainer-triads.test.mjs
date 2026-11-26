import assert from "node:assert/strict";
import { buildTrainerTriadShapes, TRAINER_TRIAD_ZONE_LABELS } from "../../lib/trainerTriads.ts";
import { trainerNoteMidi } from "../../lib/trainerFretboard.ts";

const standard = ["E2", "A2", "D3", "G3", "B3", "E4"];
const major = buildTrainerTriadShapes("C", "major", standard);
assert.ok(major.length >= 20);
assert.deepEqual(new Set(major.map((shape) => shape.inversion)), new Set(["root position", "first inversion", "second inversion"]));
assert.deepEqual(new Set(major.map((shape) => shape.zone)), new Set(Object.keys(TRAINER_TRIAD_ZONE_LABELS)));
for (const shape of major) {
  const played = shape.frets.filter((fret) => fret >= 0);
  assert.equal(played.length, 3);
  assert.equal(new Set(shape.noteNames).size, 3);
  assert.ok(shape.noteNames.every((note) => ["C", "E", "G"].includes(note)));
  assert.ok(shape.frets.every((fret) => fret <= 15));
}

const minor = buildTrainerTriadShapes("A", "minor", standard, 2);
assert.ok(minor.length > 0);
assert.ok(minor.every((shape) => shape.noteNames.every((note) => ["A", "C", "E"].includes(note))));
assert.deepEqual(buildTrainerTriadShapes("H", "major", standard), []);
assert.deepEqual(buildTrainerTriadShapes("C", "major", standard.slice(1)), []);
assert.deepEqual(buildTrainerTriadShapes("C", "major", standard, 25), []);
assert.ok(trainerNoteMidi("E2") !== null);

console.log("Trainer triad navigation checks passed");
