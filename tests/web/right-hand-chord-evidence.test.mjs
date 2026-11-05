import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rightHandChordLabelsMatch, summarizeRightHandChordEvidence } from "../../lib/rightHandChordEvidence.ts";

assert.equal(rightHandChordLabelsMatch("Dbm", "C#m"), true, "enharmonic roots compare consistently");
assert.equal(rightHandChordLabelsMatch("G", "Gmaj"), true, "major chord aliases compare consistently");
assert.equal(rightHandChordLabelsMatch("Am", "A"), false, "quality differences remain visible");
assert.equal(rightHandChordLabelsMatch("D7", "Dmaj7"), false, "dominant and major seventh remain distinct");

const summary = summarizeRightHandChordEvidence([
  { step: 0, expectedMs: 0, observedMs: 1, expectedChord: "G", detectedChord: "Gmaj", confidence: 80 },
  { step: 1, expectedMs: 500, observedMs: 505, expectedChord: "C", detectedChord: "Am", confidence: 60 }
], 1);
assert.deepEqual(summary, {
  retainedCount: 2,
  excludedCount: 1,
  labelComparisonCount: 2,
  matchingLabelCount: 1,
  possibleMismatchCount: 1,
  averageFit: 70
}, "summary separates retained observations, closest-label agreement, exclusions, and template fit");
assert.equal(summarizeRightHandChordEvidence([], -4).excludedCount, 0, "invalid exclusion counts are ignored");
const resultSource = readFileSync(new URL("../../components/RightHandRecordingResults.tsx", import.meta.url), "utf8");
assert.match(resultSource, /closest chord labels match/, "the result view reports closest-label agreement independently");
assert.match(resultSource, /not validated chord accuracy or a calibrated probability/, "the result view does not overstate template evidence");
assert.match(resultSource, /retained \/ .*observed/, "the result view exposes retained and excluded evidence counts");
console.log("Right-hand chord evidence summaries passed.");
