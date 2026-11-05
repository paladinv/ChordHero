import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { combineTrainerConfidence } from "../../lib/trainerConfidence.ts";
import { findReliableTrainerPace } from "../../lib/trainerReliablePace.ts";
import { buildFocusedTrainerSpan, matchingTrainerTransferBaseline, normalizeTrainerDiagnosticTags, summarizeTrainerCueDependence, summarizeTrainerDiagnostics } from "../../lib/trainerRoundDiagnostics.ts";

assert.equal(combineTrainerConfidence({ transition: null, rhythm: null, tension: null, readiness: null }).score, null, "no evidence stays unknown");
const partialConfidence = combineTrainerConfidence({ transition: 70, rhythm: null, tension: 100, readiness: null });
assert.equal(partialConfidence.score, 79, "available dimensions are normalized rather than treating missing signals as zero");
assert.deepEqual(partialConfidence.appliedWeights, { transition: 70, tension: 30 });
assert.equal(combineTrainerConfidence({ transition: 50, rhythm: 50, tension: 50, readiness: 50 }).score, 50);

const clarity = { shapeSignature: "c-g", tuning: "standard", capo: 0, challenge: "standard", rhythm: false, bpm: null, instrumentProfile: "acoustic", position: "off", setupKnown: true };
const round = (id, pace, clean, overrides = {}) => ({ id, date: `2026-10-${String(Number(id) + 1).padStart(2, "0")}`, pace, sequence: ["C", "G"], shapeIds: ["shape-c", "shape-g"], ratings: { clean, missed: 2 - clean, needsWork: 0 }, ratedCoverage: 100, clarity, setupSnapshot: { drill: "pair", strum: "none", orientation: "right", neckLock: "off", progression: "oneFiveSixFour", family: "majorMinor", genre: "acousticPop", randomKey: false, songId: "" }, ...overrides });
const reliableRounds = [round("1", 6, 2), round("2", 6, 2), round("3", 6, 2), round("4", 4, 2), round("5", 4, 2), round("6", 4, 1)];
assert.deepEqual(findReliableTrainerPace(reliableRounds), { pace: 4, accuracy: 83, rounds: 3, route: "C → G" });
assert.equal(findReliableTrainerPace(reliableRounds.slice(0, 5))?.pace, 6, "two faster repetitions are not enough evidence");
assert.equal(findReliableTrainerPace([round("1", 4, 2), round("2", 4, 2, { shapeIds: ["shape-d", "shape-g"] }), round("3", 4, 2)]), null, "different physical routes are not pooled");
assert.equal(findReliableTrainerPace([round("1", 4, 2), round("2", 4, 2), round("3", 4, 2, { ratings: { clean: 1, missed: 0, needsWork: 0 } })]), null, "incomplete rounds do not qualify");
assert.equal(findReliableTrainerPace([round("1", 4, 2), round("2", 4, 2), round("3", 4, 2, { experimentArm: "A" })]), null, "experimental rounds do not influence ordinary pace evidence");
assert.equal(findReliableTrainerPace([round("1", 4, 2), round("2", 4, 2), round("3", 4, 2, { clarity: { ...clarity, setupKnown: false } })]), null, "legacy rounds with unknown setup are not pooled");

const tags = normalizeTrainerDiagnosticTags(["late", "phase:movement:steady", "phase:movement:needsWork", "phase:landing:steady", "timing:early", "timing:onBeat", "bad-value"]);
assert.deepEqual(tags, ["late", "phase:movement:needsWork", "phase:landing:steady", "timing:onBeat"], "one current rating is retained per phase and timing window");
const diagnostics = summarizeTrainerDiagnostics([{ missTags: { 0: tags, 1: ["phase:movement:steady", "timing:late"] } }]);
assert.deepEqual(diagnostics.phases.find((phase) => phase.id === "movement"), { id: "movement", label: "Finger movement", steady: 1, needsWork: 1, total: 2 });
assert.deepEqual(diagnostics.timing, { early: 0, onBeat: 1, late: 1, total: 2 });
assert.deepEqual(summarizeTrainerCueDependence("0:on:auto:0:full:visible|1:on:auto:1:full:visible|2:on:revealed:2:full:visible|3:off:auto:0:full:visible", { 0: "clean", 1: "missed", 2: "clean", 3: "clean" }), [
  { stage: "full", label: "Full cues", rated: 2, clean: 2, cleanRate: 100 },
  { stage: "reduced", label: "Some cues faded", rated: 1, clean: 0, cleanRate: 0 },
  { stage: "faded", label: "Current cue faded", rated: 0, clean: 0, cleanRate: null }
]);
assert.deepEqual(buildFocusedTrainerSpan(["C", "G", "Am", "F", "C"], 2), ["G", "Am", "F"]);
assert.deepEqual(buildFocusedTrainerSpan(["C", "G"], 0), ["C", "G"]);
assert.deepEqual(buildFocusedTrainerSpan(["C"], 0), ["C"]);
const guided = round("10", 6, 2, { drill: "Focused transition", shapeIds: ["shape-g", "shape-c", "shape-g", "shape-c"], sequence: ["G", "C", "G", "C"], ratings: { clean: 2, missed: 2, needsWork: 0 } });
const transfer = round("11", 4, 2, { drill: "Cold transfer · pair", shapeIds: ["shape-c", "shape-g"], sequence: ["C", "G"] });
assert.equal(matchingTrainerTransferBaseline([transfer, guided], transfer.shapeIds)?.id, "10", "transfer baseline matches the same physical shapes independent of order");
assert.equal(matchingTrainerTransferBaseline([round("12", 4, 1, { ratings: { clean: 1, missed: 0, needsWork: 0 }, ratedCoverage: 50 })], ["shape-c", "shape-g"]), null, "inadequately rated rounds do not become guided baselines");

const root = process.cwd();
const page = readFileSync(`${root}/app/trainer/page.tsx`, "utf8");
const preferences = readFileSync(`${root}/components/TrainerDisplayPreferences.tsx`, "utf8");
const recap = readFileSync(`${root}/components/TrainerRoundRecap.tsx`, "utf8");
const confidence = readFileSync(`${root}/components/TrainerPracticePlanPanels.tsx`, "utf8");
const storage = readFileSync(`${root}/components/TrainerStorageControls.tsx`, "utf8");
const diagram = readFileSync(`${root}/components/ChordDiagram.tsx`, "utf8");
const chartPage = readFileSync(`${root}/app/chords/page.tsx`, "utf8");
const chartLaunch = readFileSync(`${root}/components/TrainerChartTransitionLaunch.tsx`, "utf8");
const selfReport = readFileSync(`${root}/components/TrainerSelfReportTools.tsx`, "utf8");
assert.match(page, /Restart from beginning/);
assert.match(page, /findReliableTrainerPace\(persistence\.completedRounds\)/);
assert.match(preferences, /Quiet · suppress optional coaching/);
assert.match(recap, /detail === "full"[\s\S]*Show detailed round analysis/);
assert.match(confidence, /proportionally renormalized/);
assert.match(storage, /What reset clears and keeps/);
assert.match(diagram, /chordAccessibilitySummary/);
assert.match(chartPage, /trainerFrom=.*trainerTo=.*Open in Trainer/);
assert.match(chartLaunch, /From Chord Library/);
assert.match(selfReport, /Rate each transition phase/);
assert.match(recap, /Hint dependence · this round/);
assert.match(recap, /First-attempt transfer · self-rated/);
assert.match(recap, /Return to the full sequence/);
console.log("Trainer resume, phase/timing self-report, cue-dependence, transfer, focused replay, accessibility, and reliable-pace checks passed.");
