import assert from "node:assert/strict";
import { normalizeTrainerCoachResponse } from "../../lib/trainerCoachExchange.ts";

const supported = new Set(["G", "C", "D"]);
const response = {
  kind: "chord-hero-coach-review",
  version: 1,
  songTitle: "Acoustic set",
  round: [{ from: "G", to: "C", rating: "needsWork" }],
  coachFeedback: [
    { from: "G", to: "C", section: "Verse", note: "Keep your ring finger anchored." },
    { from: "G", to: "D", section: "Bridge", note: "This transition was not in the submitted round." },
    { from: "D", to: "C", section: "Unrecognized", note: "A supported transition from the current practice set." },
    { from: "G", to: "Unknown", section: "Any section", note: "Reject unsupported chord names." },
    { from: "G", to: "C", section: "Any section", note: "  " },
  ],
};

assert.deepEqual(normalizeTrainerCoachResponse(response, [], (name) => supported.has(name), "Practice", 42), [
  { id: "Acoustic set · Verse · G → C", target: "G → C", section: "Verse", note: "Keep your ring finger anchored.", updatedAt: 42 },
]);
assert.deepEqual(normalizeTrainerCoachResponse({ ...response, version: 2 }, [], (name) => supported.has(name), "Practice"), []);
assert.deepEqual(normalizeTrainerCoachResponse(response, ["D → C"], (name) => supported.has(name), "Practice").map((cue) => cue.target), ["G → C", "D → C"]);
assert.deepEqual(normalizeTrainerCoachResponse({ ...response, coachFeedback: [{ from: "G".repeat(60), to: "C", note: "long name" }] }, [], () => true, "Practice"), []);

console.log("Trainer coach-review exchange validation passed.");
