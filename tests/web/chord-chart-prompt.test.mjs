import assert from "node:assert/strict";
import { parseLocalChartPrompt } from "../../lib/chordChartPrompt.ts";

assert.deepEqual(parseLocalChartPrompt("Build a beginner folk chart in key of G major for 20 minutes, song \"Home at Last\""), {
  key: "G", mode: "major", genre: "Folk", skill: "beginner", minutes: 20,
  song: "Home at Last", recognized: ["key", "mode", "genre", "skill", "minutes", "song"],
});
assert.deepEqual(parseLocalChartPrompt("Need a jazz chart in key F# minor, advanced, 75 mins"), {
  key: "F#", mode: "minor", genre: "Jazz", skill: "advanced", minutes: 60,
  recognized: ["key", "mode", "genre", "skill", "minutes"],
});
assert.deepEqual(parseLocalChartPrompt("Make something fun"), { recognized: [] });
assert.equal(parseLocalChartPrompt("Key of Bb, intermediate").key, "Bb");

console.log("Chord chart prompt: bounded local field extraction passed.");
