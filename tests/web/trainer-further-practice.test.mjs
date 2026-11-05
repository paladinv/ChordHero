import assert from "node:assert/strict";
import { estimateTrainerTransitionMovement, normalizeTrainerCustomGrooves } from "../../lib/trainerFurtherPractice.ts";

const chord = (name, frets, fingers = []) => ({ name, frets, fingers });

const movement = estimateTrainerTransitionMovement(
  chord("C", [-1, 3, 2, 0, 1, 0], [null, 3, 2, null, 1, null]),
  chord("Am", [-1, 0, 2, 2, 1, 0], [null, null, 2, 3, 1, null]),
);
assert.equal(movement.changedStrings, 2);
assert.equal(movement.heldFrettedStrings, 2);
assert.equal(movement.newlyFrettedStrings, 1);
assert.equal(movement.releasedStrings, 1);
assert.equal(movement.fretTravel, 0);
assert.ok(movement.estimatedCost >= 0);
assert.equal(estimateTrainerTransitionMovement(chord("same", [0, 0, 0, 0, 0, 0]), chord("same", [0, 0, 0, 0, 0, 0])).estimatedCost, 0);

const steps = Array.from({ length: 8 }, (_, index) => ({ direction: index % 2 ? "up" : "down", accent: index === 0 }));
const valid = { id: "a", name: "Starter", steps };
assert.deepEqual(normalizeTrainerCustomGrooves([valid]), [valid]);
assert.deepEqual(normalizeTrainerCustomGrooves([valid, { ...valid, id: "a" }]), [valid]);
assert.deepEqual(normalizeTrainerCustomGrooves([{ ...valid, steps: steps.slice(0, 7) }]), []);
assert.deepEqual(normalizeTrainerCustomGrooves([{ ...valid, steps: [{ direction: "loud", accent: true }, ...steps.slice(1)] }]), []);
assert.equal(normalizeTrainerCustomGrooves("not an array").length, 0);
assert.equal(normalizeTrainerCustomGrooves(Array.from({ length: 20 }, (_, index) => ({ ...valid, id: `g${index}` }))).length, 12);

console.log("Trainer further practice checks passed");
