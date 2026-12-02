import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateRightHandPatternVariation, isValidGeneratedPattern } from "../../lib/rightHandPatternGenerator.ts";
import { likelyRightHandStrings, rightHandOpenStringMidi } from "../../lib/rightHandStringMap.ts";
import { summarizeRightHandInputLatency } from "../../lib/rightHandLatencyCalibration.ts";

const fixtures = [
  { id: "strum-source", technique: "strumming", difficulty: "intermediate", title: "Strum", focus: "Pulse", coaching: "Relax", bpm: 80, subdivision: "Eighth notes", pattern: ["D!", "·", "D", "U", "X", "U", "D", "U"] },
  { id: "pick-source", technique: "plectrum", difficulty: "expert", title: "Pick", focus: "Route", coaching: "Relax", bpm: 90, subdivision: "Sixteenth notes", pattern: ["6D!", "4U", "5D", "3U", "4D!", "2U", "3D", "1U"] },
  { id: "finger-source", technique: "fingerpicking", difficulty: "expert", title: "Finger", focus: "Independence", coaching: "Relax", bpm: 72, subdivision: "Eighth notes", pattern: ["P6!", "i3", "m2", "a1", "P5!", "i3", "m2", "a1"] }
];
for (const exercise of fixtures) {
  const first = generateRightHandPatternVariation(exercise, { seed: 42 });
  const second = generateRightHandPatternVariation(exercise, { seed: 42 });
  assert.deepEqual(first, second, "a seed reproduces the same variation");
  assert.equal(first.pattern.length, exercise.pattern.length);
  assert.notEqual(first.id, exercise.id);
  assert.ok(isValidGeneratedPattern(first.pattern, exercise.technique), `${exercise.technique} variation keeps valid notation`);
  exercise.pattern.forEach((token, index) => { if (["·", "-"] .includes(token.replace(/!$/, ""))) assert.equal(first.pattern[index], token, "written rests remain in place by default"); });
}

assert.deepEqual(rightHandOpenStringMidi({ strings: 6, tuning: "standard" }), [64, 59, 55, 50, 45, 40]);
assert.deepEqual(rightHandOpenStringMidi({ strings: 6, tuning: "drop-d" }), [64, 59, 55, 50, 45, 38]);
assert.equal(rightHandOpenStringMidi({ strings: 7, tuning: "standard" }).length, 7);
assert.ok(likelyRightHandStrings(73.42, { strings: 6, tuning: "drop-d" }).includes(6), "D2 maps to the dropped-low-D string");
assert.ok(!likelyRightHandStrings(73.42, { strings: 6, tuning: "standard" }).length, "the same low D is not misreported as a standard open string/fret note");
assert.equal(likelyRightHandStrings(73.42, { strings: 6, tuning: "drop-d" }, [6])[0], 6, "target routes take precedence among ambiguous string candidates");

assert.deepEqual(summarizeRightHandInputLatency([31, 32, 30, 33, 31, 32, 34]), { medianMs: 32, spreadMs: 4, acceptedSamples: 7, usable: true });
assert.equal(summarizeRightHandInputLatency([10, 30, 80, 120, 220]).usable, false, "unstable loopback is not used to shift score timing");
assert.equal(summarizeRightHandInputLatency([300, -1, NaN]).usable, false, "out-of-range samples are rejected");

const coach = readFileSync(new URL("../../components/RightHandRecordingCoach.tsx", import.meta.url), "utf8");
const camera = readFileSync(new URL("../../components/RightHandCameraReview.tsx", import.meta.url), "utf8");
const ios = readFileSync(new URL("../../ios/ChordHero/Sources/Features/RightHandView.swift", import.meta.url), "utf8");
const android = readFileSync(new URL("../../android/app/src/main/java/com/codingmonkey/chordhero/features/RightHandScreen.kt", import.meta.url), "utf8");
assert.match(coach, /inputLatencyMs:\s*room\?\.inputLatencyMs/, "only the explicit capture-path estimate is subtracted from recorded timing");
assert.match(camera, /not hand-pose recognition/, "camera movement trace is not mislabeled as hand tracking");
assert.match(ios, /chord-hero:right-hand-progress:v1/);
assert.match(android, /chord-hero:right-hand-progress:v1/);
for (const field of ["sessions", "cleanSessions", "cleanStreak", "bestBpm", "totalSeconds"]) {
  assert.match(ios, new RegExp(`var ${field} = 0`), `iOS uses the shared ${field} field`);
  assert.match(android, new RegExp(`"${field}"`), `Android uses the shared ${field} field`);
}
console.log("Generated right-hand variations, setup-aware string routing, and input latency checks passed.");
