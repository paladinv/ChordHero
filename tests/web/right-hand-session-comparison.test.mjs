import assert from "node:assert/strict";
import { alignRightHandTakeRows, compatibleRightHandTakePair, previousComparableTake, rightHandTakeMetricDeltas } from "../../lib/rightHandSessionSummary.ts";

const analysis = (patch = {}) => ({ recordingId: "r", reviewAccepted: true, scoreReliability: "reliable", peaks: [], beatTimings: [{ step: 0, expectedMs: 0, observedMs: 100, offsetMs: 100, status: "late" }, { step: 1, expectedMs: 500, observedMs: 500, offsetMs: 0, status: "on-time" }], practiceContext: { bpm: 80, pattern: ["D", "U"], chordProgression: [], tuning: "E A D G B E", profileId: "default-acoustic", subdivisionsPerBeat: 2, technique: "strumming", targetSound: "acoustic-strum" }, analysisOptions: { instrumentProfile: "acoustic", pitchScoringMode: "timing" }, signalDiagnostics: { materiallyClipped: false }, timingScore: 80, chordAccuracyScore: null, dynamics: { consistency: 70, deliberateAccentScore: null }, harmonicEvidence: [], ...patch });
const take = (id, patch = {}) => ({ id, createdAt: `2026-10-${id === "a" ? "01" : "02"}T00:00:00.000Z`, reviewAccepted: true, analysis: analysis(patch) });
assert.equal(compatibleRightHandTakePair(take("a"), take("b")), true);
assert.equal(compatibleRightHandTakePair(take("a"), take("b", { practiceContext: { ...analysis().practiceContext, profileId: "different" } })), false);
assert.equal(compatibleRightHandTakePair(take("a"), { ...take("b"), analysis: { ...analysis(), practiceContext: { bpm: 80, pattern: ["D", "U"], chordProgression: [] } } }), false);
const currentTake = { ...take("b"), id: "recording-b", analysis: analysis({ recordingId: "recording-b" }) };
const previousTake = { ...take("a"), analysis: analysis({ recordingId: "recording-a" }) };
assert.equal(previousComparableTake(currentTake.analysis, [currentTake, previousTake])?.id, "a");
assert.equal(previousComparableTake({ ...currentTake.analysis, practiceContext: { bpm: 80, pattern: ["D", "U"], chordProgression: [] } }, [currentTake, previousTake]), null, "legacy incomplete context cannot select a comparison take");
const rows = alignRightHandTakeRows(analysis(), analysis({ beatTimings: [{ step: 0, expectedMs: 0, observedMs: 120, offsetMs: 120, status: "late" }, { step: 1, expectedMs: 500, observedMs: null, offsetMs: null, status: "missed" }] }));
assert.deepEqual(rows.map((row) => row.offsetBMinusA), [20, null]);
assert.deepEqual(rightHandTakeMetricDeltas(analysis(), analysis({ timingScore: 86, chordAccuracyScore: 75, dynamics: { consistency: 80, deliberateAccentScore: 60 } })), { timing: 6, chord: null, dynamics: 10, accent: null });
console.log("Right-hand take comparison compatibility/alignment passed.");
