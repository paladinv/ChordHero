import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildTrainerHistoryView, compareTrainerExperimentArms, matchedExperimentRoute, readTrainerExperimentArm, TRAINER_EXPERIMENT_ARM_KEY } from "../../lib/trainerLearningReview.ts";

const makeRound = (id, experimentArm, overrides = {}) => ({
  id, experimentArm, shapeIds: ["shape-c", "shape-g"], sequence: ["C", "G"], pace: experimentArm === "A" ? 4 : 5,
  ratedCoverage: 100, ratings: { clean: experimentArm === "A" ? 1 : 2, missed: 0, needsWork: experimentArm === "A" ? 1 : 0 },
  clarity: { tuning: "standard", capo: 0, challenge: "standard", rhythm: false, bpm: null, instrumentProfile: "acoustic", position: "off", assistance: "off", warmUp: false, adaptive: false, preview: false, landing: false, diagram: "full", diagramVisibility: "visible" },
  setupSnapshot: { strum: "none", level: 0, drill: "pair", progression: "oneFiveSixFour", family: "majorMinor", genre: "acousticPop", randomKey: false }, ...overrides
});

assert.equal(readTrainerExperimentArm({ getItem: () => "A" }), "A");
assert.equal(readTrainerExperimentArm({ getItem: () => "invalid" }), "off");
assert.equal(readTrainerExperimentArm({ getItem: () => { throw new Error("blocked"); } }), "off");

const review = compareTrainerExperimentArms([makeRound("b2", "B"), makeRound("a2", "A"), makeRound("b1", "B"), makeRound("a1", "A")]);
assert.equal(review.factor, "tempo");
assert.equal(review.aRounds, 2);
assert.equal(review.bRounds, 2);
assert.equal(review.difference, 50);
assert.equal(TRAINER_EXPERIMENT_ARM_KEY.includes("trainer.experiment-arm"), true);
assert.deepEqual(matchedExperimentRoute([makeRound("a", "A")], "B", (id) => id), ["shape-c", "shape-g"]);
assert.equal(matchedExperimentRoute([makeRound("a", "A")], "B", () => null), null, "catalog removals reject incomplete replay routes");

const history = [
  { id: "skip", drill: "pair", song: "", note: "", pace: 4, sequence: ["C", "G"], skippedIndices: [1], ratings: { clean: 1, missed: 0, needsWork: 0 } },
  { id: "flagged", drill: "pair", song: "", note: "", pace: 4, sequence: ["C", "G"], ratings: { clean: 1, missed: 1, needsWork: 0 } },
  { id: "experiment", drill: "pair", song: "", note: "", pace: 4, sequence: ["C", "G"], experimentArm: "A", ratings: { clean: 2, missed: 0, needsWork: 0 } }
];
assert.deepEqual(buildTrainerHistoryView(history, "", "all", "incomplete").filtered.map((round) => round.id), ["skip"]);
assert.deepEqual(buildTrainerHistoryView(history, "g → c", "all", "all").filtered.map((round) => round.id), [], "transition search preserves directed order");
assert.deepEqual(buildTrainerHistoryView(history, "", "all", "flagged").filtered.map((round) => round.id), ["flagged"]);
assert.deepEqual(buildTrainerHistoryView(history, "", "all", "all").routine.map((round) => round.id), ["skip", "flagged"]);

assert.equal(compareTrainerExperimentArms([makeRound("a", "A"), makeRound("b", "B", { sequence: ["D", "G"], shapeIds: ["shape-d", "shape-g"] })]), null, "routes must match");
assert.equal(compareTrainerExperimentArms([makeRound("a", "A"), makeRound("b", "B", { ratedCoverage: 50 })]), null, "low rated coverage is not comparable");
assert.equal(compareTrainerExperimentArms([makeRound("a", "A"), makeRound("b", "B", { clarity: { ...makeRound("b", "B").clarity, adaptive: true } })]), null, "adaptive pacing invalidates a controlled comparison");
assert.equal(compareTrainerExperimentArms([makeRound("a", "A"), makeRound("b", "B", { clarity: { ...makeRound("b", "B").clarity, preview: true } })]), null, "multiple changed conditions are not attributed to one factor");
assert.equal(compareTrainerExperimentArms([makeRound("a", "A"), makeRound("b", "B", { setupSnapshot: { ...makeRound("b", "B").setupSnapshot, drill: "progression" } })]), null, "a different drill invalidates the controlled comparison");

const root = process.cwd();
const page = readFileSync(`${root}/app/trainer/page.tsx`, "utf8");
assert.match(page, /if \(!experimental && adaptivePacing/);
assert.match(page, /roundEvidence: experimental \? current\.roundEvidence/);
assert.match(page, /skippedIndices: skippedIndicesRef\.current/);
console.log("Trainer experiment matching, safety gates, and unscored-route checks passed.");
