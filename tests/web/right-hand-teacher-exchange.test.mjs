import assert from "node:assert/strict";
import { createRightHandAssignmentPacket, createRightHandAssignmentReport, parseRightHandAssignmentPacket, parseRightHandAssignmentReport } from "../../lib/rightHandTeacherExchange.ts";

const exercise = { id: "strum-quarter-downs", title: "Four on the floor" };
const secondExerciseId = "strum-eighth-engine";
const knownExerciseIds = new Set([exercise.id, secondExerciseId]);
const assignment = {
  id: "assignment-123",
  studentName: "Private learner label",
  title: "Steady down-up eighth notes",
  instructions: "Stay relaxed and keep the wrist moving.",
  area: "rightHand",
  itemId: exercise.id,
  targetMinutes: 8,
  targetTempo: 80,
  targetScore: 85,
  dueAt: "2026-11-30T23:59:59.000Z",
  createdAt: "2026-11-01T12:00:00.000Z",
  updatedAt: "2026-11-01T12:00:00.000Z",
  feedbackNotes: [{ id: "private-note", body: "Not shared", createdAt: "2026-11-01T12:00:00.000Z" }]
};
const packet = createRightHandAssignmentPacket(assignment, "2026-11-17T12:00:00.000Z", knownExerciseIds);
assert.equal(packet.assignment.itemId, exercise.id);
assert.equal(JSON.stringify(packet).includes("Private learner label"), false);
assert.equal(JSON.stringify(packet).includes("Not shared"), false);
const imported = parseRightHandAssignmentPacket(JSON.stringify(packet), knownExerciseIds);
assert.equal(imported.studentName, "Local learner", "student label is not transferred across devices");
assert.equal(imported.title, assignment.title);
assert.equal(imported.feedbackNotes?.length, 0, "private notes do not travel with the assignment");
assert.throws(() => parseRightHandAssignmentPacket(JSON.stringify({ ...packet, assignment: { ...packet.assignment, itemId: "not-in-catalog" } }), knownExerciseIds), /invalid or unsupported/);
assert.throws(() => parseRightHandAssignmentPacket("{"), /valid JSON/);
assert.throws(() => createRightHandAssignmentPacket({ ...assignment, area: "songs" }), /Right Hand/);

const lessonAssignment = { ...assignment, title: "Two-drill lesson", lessonSteps: [{ itemId: exercise.id, targetTempo: 80, checkpoint: "Three relaxed rounds" }, { itemId: secondExerciseId, targetTempo: 88, checkpoint: "Keep the upstroke light" }] };
const lessonPacket = createRightHandAssignmentPacket(lessonAssignment, "2026-11-17T12:00:00.000Z", knownExerciseIds);
assert.equal(lessonPacket.assignment.lessonSteps.length, 2, "teacher packets retain ordered lesson steps");
assert.deepEqual(parseRightHandAssignmentPacket(JSON.stringify(lessonPacket), knownExerciseIds).lessonSteps, lessonAssignment.lessonSteps);
assert.throws(() => createRightHandAssignmentPacket({ ...lessonAssignment, lessonSteps: [lessonAssignment.lessonSteps[0], lessonAssignment.lessonSteps[0]] }, undefined, knownExerciseIds), /unique/);

const events = [
  { id: "raw-event-1", area: "rightHand", itemId: exercise.id, title: exercise.title, practisedAt: "2026-11-02T12:00:00.000Z", seconds: 120, recordingId: "private-audio-id", reviewAccepted: true, score: 90, tempo: 80, timingEvidenceCount: 7, expectedTimingCount: 8, scoreReliability: "reliable" },
  { id: "raw-event-2", area: "rightHand", itemId: exercise.id, title: exercise.title, practisedAt: "2026-11-03T12:00:00.000Z", seconds: 60, recordingId: "disputed-audio-id", reviewAccepted: false, score: 10, tempo: 80 },
  { id: "raw-event-3", area: "rightHand", itemId: "other-exercise", title: "Other", practisedAt: "2026-11-03T12:00:00.000Z", seconds: 600, reviewAccepted: true, score: 100 },
  { id: "raw-event-4", area: "rightHand", itemId: exercise.id, title: exercise.title, practisedAt: "2026-12-01T12:00:00.000Z", seconds: 600, recordingId: "out-of-window", reviewAccepted: true, score: 100 }
  ,{ id: "raw-event-5", area: "rightHand", itemId: secondExerciseId, title: "Eighth engine", practisedAt: "2026-11-04T12:00:00.000Z", seconds: 180, recordingId: "second-private-audio", reviewAccepted: true, score: 88, tempo: 88 }
];
const report = createRightHandAssignmentReport(assignment, events, "2026-11-17T12:00:00.000Z", knownExerciseIds);
assert.equal(report.practiceSeconds, 120, "disputed, unrelated and out-of-window results are excluded");
assert.equal(report.sessionCount, 1);
assert.equal(report.acceptedTakes.length, 1);
assert.equal(JSON.stringify(report).includes("private-audio-id"), false);
assert.equal(JSON.stringify(report).includes("raw-event-1"), false);
const checkedReport = parseRightHandAssignmentReport(JSON.stringify(report), knownExerciseIds);
assert.equal(checkedReport.acceptedTakes[0].score, 90);
assert.throws(() => parseRightHandAssignmentReport(JSON.stringify({ ...report, acceptedTakes: [{ ...report.acceptedTakes[0], score: 900 }] }), knownExerciseIds), /invalid take measurements/);
assert.throws(() => parseRightHandAssignmentReport(JSON.stringify({ ...report, schema: "other" }), knownExerciseIds), /unsupported format/);
const lessonReport = createRightHandAssignmentReport(lessonAssignment, events, "2026-11-17T12:00:00.000Z", knownExerciseIds);
assert.equal(lessonReport.practiceSeconds, 300, "lesson report includes results for every assigned drill");
assert.equal(lessonReport.stepProgress?.length, 2);
assert.equal(lessonReport.stepProgress?.[1].acceptedTakeCount, 1);
assert.equal(lessonReport.stepProgress?.[1].goalMet, true, "step reports expose whether the score and tempo goal were met");
assert.equal(parseRightHandAssignmentReport(JSON.stringify(lessonReport), knownExerciseIds).stepProgress?.[1].targetTempo, 88);

console.log("Right-hand teacher assignment exchange and privacy-limited progress reports passed.");
