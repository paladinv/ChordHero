import assert from "node:assert/strict";
import { selectNextTrainerPlaylistStage } from "../../lib/trainerPlaylist.ts";
import { decodeTrainerChallengeCode, encodeTrainerChallengeCode } from "../../lib/trainerChallengeCode.ts";
import { encodeTrainerQr } from "../../lib/trainerQr.ts";
import { hasValidCustomTrainerTuning, trainerTuningNotes } from "../../lib/trainerTuning.ts";

const stages = [
  { label: "Warm-up", estimatedSeconds: 40, value: "warm" },
  { label: "Pair", estimatedSeconds: 90, value: "pair" },
  { label: "Song", estimatedSeconds: 80, value: "song" }
];
assert.deepEqual(selectNextTrainerPlaylistStage(stages, 0, 55), { stage: stages[0], index: 0, skipped: [] });
assert.deepEqual(selectNextTrainerPlaylistStage(stages, 1, 50), { stage: null, index: 3, skipped: ["Pair", "Song"] });
assert.deepEqual(selectNextTrainerPlaylistStage(stages, 1, 80), { stage: stages[2], index: 2, skipped: ["Pair"] });

const encoded = encodeTrainerChallengeCode({ label: "Transition Lab", chordNames: ["G", "C", "D", "Em"], tuningLabel: "Standard", capoFret: 2, pace: 6, roundLength: 10, strummingPrompt: "downUp" });
assert.ok(Buffer.byteLength(encoded.code, "utf8") <= 250);
assert.equal(encoded.includedCount, 4);
assert.deepEqual(decodeTrainerChallengeCode(encoded.code), { label: "Transition Lab", chordNames: ["G", "C", "D", "Em"], tuningLabel: "Standard", capoFret: 2, pace: 6, roundLength: 10, strummingPrompt: "downUp" });
assert.equal(decodeTrainerChallengeCode("CH3:{bad}"), null);
assert.equal(decodeTrainerChallengeCode("CH2:{}"), null);
assert.deepEqual(trainerTuningNotes("dadgad", "ignored"), ["D2", "A2", "D3", "G3", "A3", "D4"]);
assert.deepEqual(trainerTuningNotes("custom", "D A D G A D"), ["D2", "A2", "D3", "G3", "A3", "D4"]);
assert.deepEqual(trainerTuningNotes("custom", "C2 C3"), ["E2", "A2", "D3", "G3", "B3", "E4"]);
assert.equal(hasValidCustomTrainerTuning("D A D G A D"), true);
assert.equal(hasValidCustomTrainerTuning("My tuning"), false);

const shortQr = encodeTrainerQr("HELLO WORLD");
assert.equal(shortQr.length, 21);
assert.ok(shortQr.every((row) => row.length === 21 && row.every((cell) => typeof cell === "boolean")));
assert.equal(shortQr[3][3], true);
assert.equal(shortQr[1][1], false);
const longerQr = encodeTrainerQr(encoded.code);
assert.ok(longerQr.length > shortQr.length);
assert.throws(() => encodeTrainerQr("x".repeat(400)), /too large/i);

console.log("Trainer playlist, share-code, and QR checks passed.");
