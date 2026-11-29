import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { measureRightHandFrameMotion, summarizeRightHandMotion } from "../../lib/rightHandMotionAnalysis.ts";
import { summarizeRightHandStringMidiHits } from "../../lib/rightHandStringMidi.ts";
import { measureAudioEvidence } from "../../lib/rightHandAudioEvidence.ts";
import { recommendRightHandCourseBranch } from "../../lib/rightHandCourseBranches.ts";
import { aggregateEvaluationCohorts, compareEvaluationBenchmark, parseEvaluationBenchmarkSnapshot } from "../../lib/rightHandAudioEvaluation.ts";
import { rightHandAutoSyncDecision, rightHandBackupFingerprint } from "../../lib/rightHandAutoSync.ts";

const previous = new Uint8ClampedArray(4 * 4 * 4);
const current = new Uint8ClampedArray(previous);
for (const pixel of [5, 6, 9, 10]) current.set([240, 240, 240, 255], pixel * 4);
const point = measureRightHandFrameMotion(previous, current, 4, 4, 200, 20);
assert.ok(point);
assert.ok(point.x > 0.3 && point.x < 0.7);
assert.ok(point.y > 0.3 && point.y < 0.7);
assert.equal(measureRightHandFrameMotion(previous, previous, 4, 4, 200), null);
const thresholdFrame = new Uint8ClampedArray(previous);
for (const pixel of [5, 6, 9, 10]) thresholdFrame.set([28, 28, 28, 255], pixel * 4);
assert.equal(measureRightHandFrameMotion(previous, thresholdFrame, 4, 4, 200, 28), null);
const motion = summarizeRightHandMotion([{ x: .1, y: .3, energy: .04, atMs: 0 }, { x: .8, y: .5, energy: .04, atMs: 200 }, { x: .2, y: .6, energy: .04, atMs: 400 }]);
assert.equal(motion.horizontalRange, 70);
assert.equal(motion.directionChanges, 1);

const midi = summarizeRightHandStringMidiHits([
  { channel: 1, note: 64, string: 1, matchesTarget: true },
  { channel: 2, note: 60, string: 2, matchesTarget: false },
  { channel: 3, note: 55, string: null, matchesTarget: null }
]);
assert.deepEqual(midi, { usable: 2, matched: 1, unexpected: 1, unmapped: 1, accuracyPercent: 50 });
assert.equal(summarizeRightHandStringMidiHits([]).accuracyPercent, null);

const sampleRate = 8_000;
const signal = new Float32Array(sampleRate * 2);
const attacks = [100, 450, 800, 1150, 1500].map((ms, step) => ({ ms, step }));
for (const { ms } of attacks) {
  for (let time = ms; time < ms + 320; time += 1) {
    const index = Math.floor(time * sampleRate / 1000);
    signal[index] = .15 * Math.sin(2 * Math.PI * 330 * time / 1000);
  }
}
const audioEvidence = measureAudioEvidence(signal, sampleRate, attacks, .002, undefined, [0, 2]);
const mutedCue = audioEvidence.audioIndicators.find((item) => item.kind === "ringing-on-muted");
assert.equal(mutedCue?.count, 2);
assert.match(mutedCue?.explanation ?? "", /listening cue only/);

const course = { id: "test-course", title: "Test course", description: "", exercises: ["first", "hard"] };
const exercises = [
  { id: "first", title: "First stroke", technique: "strumming", difficulty: "beginner", bpm: 60, subdivision: "Quarter notes", pattern: ["D"], focus: "pulse", coaching: "relax" },
  { id: "hard", title: "Hard mute", technique: "strumming", difficulty: "intermediate", bpm: 80, subdivision: "Eighth notes", pattern: ["D", "X"], focus: "mute", coaching: "relax" },
  { id: "bridge", title: "Bridge", technique: "strumming", difficulty: "beginner", bpm: 55, subdivision: "Quarter notes", pattern: ["D"], focus: "pulse", coaching: "relax" },
  { id: "extension", title: "Extension", technique: "strumming", difficulty: "expert", bpm: 120, subdivision: "Sixteenth notes", pattern: ["D", "U"], focus: "speed", coaching: "relax" }
];
const courseEvents = course.exercises.flatMap((exerciseId) => [1, 2].map((attempt) => {
  const exercise = exercises.find((item) => item.id === exerciseId);
  return { id: `${exerciseId}-${attempt}`, area: "rightHand", itemId: exerciseId, title: exercise.title, practisedAt: new Date(Date.now() - attempt * 1_000).toISOString(), seconds: 30, score: exerciseId === "hard" ? 60 : 92, recordingId: `recording-${exerciseId}-${attempt}`, reviewAccepted: true, scoreReliability: "reliable", timingEvidenceCount: 8, expectedTimingCount: 8, rightHandContext: { tempo: exercise.bpm, pattern: exercise.pattern, chordProgression: [], scoringMode: "timing", instrumentProfile: "acoustic", retained: true } };
}));
const branch = recommendRightHandCourseBranch(course, courseEvents, exercises);
assert.equal(branch?.kind, "remedial");
assert.ok(branch?.reason.includes("accepted full takes"));
assert.ok(!course.exercises.includes(branch.exerciseId));
assert.equal(recommendRightHandCourseBranch(course, [], exercises, Date.now()), null);
const extension = recommendRightHandCourseBranch({ ...course, exercises: ["first"] }, ["first", "first"].map((itemId, index) => ({ area: "rightHand", itemId, practisedAt: new Date().toISOString(), score: 95, recordingId: `strong-${index}`, reviewAccepted: true, scoreReliability: "reliable", timingEvidenceCount: 8, expectedTimingCount: 8, rightHandContext: { tempo: 60, pattern: ["D"], chordProgression: [], scoringMode: "timing", instrumentProfile: "acoustic", retained: true } })), exercises);
assert.equal(extension?.kind, "extension");

const aggregate = aggregateEvaluationCohorts([{ device: "phone", browser: "browser", instrument: "acoustic", onsetMetrics: { toleranceMs: 150, matched: 3, expected: 4, observed: 3, absoluteErrorSumMs: 60, signedErrorSumMs: 0, coveragePercent: 75, precisionPercent: 100, meanAbsoluteErrorMs: 20, signedBiasMs: 0 }, chordEvidenceCount: 2, chordAgreementCount: 1 }]);
const snapshot = parseEvaluationBenchmarkSnapshot({ version: 1, ...aggregate });
assert.equal(parseEvaluationBenchmarkSnapshot({ version: 1, overall: { ...aggregate.overall, signedBiasMs: -5 }, cohorts: aggregate.cohorts.map((cohort) => ({ ...cohort, signedBiasMs: -5 })) }).overall.signedBiasMs, -5);
const compared = compareEvaluationBenchmark({ version: 1, ...aggregate, overall: { ...aggregate.overall, meanAbsoluteErrorMs: 30 }, cohorts: aggregate.cohorts.map((cohort) => ({ ...cohort, meanAbsoluteErrorMs: 30 })) }, snapshot);
assert.equal(compared.matchedCohorts, snapshot.cohorts.length);
assert.equal(compared.overall.meanAbsoluteErrorDeltaMs, 10);
assert.throws(() => parseEvaluationBenchmarkSnapshot({ version: 1, overall: {}, cohorts: [] }), /version 1 report/);

const fingerprintBase = { schema: "chord-hero-right-hand-backup-v1", exportedAt: "2026-01-01T00:00:00.000Z", progress: {}, library: {}, routines: [], history: [], preferences: {} };
assert.equal(rightHandBackupFingerprint(fingerprintBase), rightHandBackupFingerprint({ ...fingerprintBase, exportedAt: "2026-02-01T00:00:00.000Z" }));
assert.equal(rightHandAutoSyncDecision(5, 5, false), "idle");
assert.equal(rightHandAutoSyncDecision(5, 5, true), "push");
assert.equal(rightHandAutoSyncDecision(6, 5, false), "review");

const cameraSource = readFileSync(new URL("../../components/RightHandCameraReview.tsx", import.meta.url), "utf8");
const midiSource = readFileSync(new URL("../../components/RightHandCoachingStudio.tsx", import.meta.url), "utf8");
const backupSource = readFileSync(new URL("../../components/RightHandBackupTools.tsx", import.meta.url), "utf8");
const courseSource = readFileSync(new URL("../../components/RightHandCourses.tsx", import.meta.url), "utf8");
const evaluationSource = readFileSync(new URL("../../components/RightHandAudioEvaluation.tsx", import.meta.url), "utf8");
const analysisSource = readFileSync(new URL("../../lib/songRecordingAnalysis.ts", import.meta.url), "utf8");
assert.match(cameraSource, /Experimental local movement trace/);
assert.match(cameraSource, /not hand-pose recognition/);
assert.match(midiSource, /Learn channel from one pluck/);
assert.match(midiSource, /excludes missed strokes/);
assert.match(backupSource, /Sync changes automatically while this page is open/);
assert.match(backupSource, /nothing was merged automatically/);
assert.match(courseSource, /Suggested bridge drill/);
assert.match(evaluationSource, /Compare with a previous benchmark report/);
assert.match(analysisSource, /expectedMutedSteps/);

console.log("Right-hand motion, MIDI, muting, course branches, and benchmark comparison checks passed.");
