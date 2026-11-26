import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);

const { buildSongEarTrainingDeck, earTrainingIntervals, parseEarTrainingChord } = require("../../lib/songLibraryEarTraining.ts");
const { planSongVoicingPath } = require("../../lib/songLibraryVoicingPath.ts");
const { estimateClockCalibration, sharedClockBeat, sharedClockElapsed } = require("../../lib/songLibraryRehearsalClock.ts");
const { createOfflineMediaArchive, parseOfflineMediaArchive, createFullLibraryArchive, parseFullLibraryArchive } = require("../../lib/songLibraryMediaPack.ts");
const { createOfflineRehearsalPack } = require("../../lib/songLibraryOffline.ts");
const { emptySongLibraryState, mergeBundledSongOverrides } = require("../../lib/songLibrary.ts");
const { createIntegrityBackup } = require("../../lib/songLibraryCare.ts");
const { buildRehearsalDebrief, saveRehearsalDebrief } = require("../../lib/songLibraryDebrief.ts");
const { parseScannedSongText } = require("../../lib/songLibraryScan.ts");
const { estimateVocalPitch, parseVocalTargetNotes, centsFromTarget } = require("../../lib/songLibraryVocalPitch.ts");
const { setChordShapeComfort, getChordShapeComfort } = require("../../lib/songLibrary.ts");
const { chordShapePreferenceKey } = require("../../lib/songLibraryVoicingPath.ts");
const catalog = JSON.parse(readFileSync(new URL("../../shared/content/v1/songs.json", import.meta.url), "utf8")).songs;

const bundledForMerge = catalog.slice(0, 2);
const localOverride = { ...bundledForMerge[0], title: "Locally arranged title", partLanes: [{ id: "lead", name: "Lead", kind: "lead-vocal", instrument: "vocals", sections: [{ sectionId: bundledForMerge[0].sections[0].id, content: "User-authored harmony cue" }] }] };
const mergedSongs = mergeBundledSongOverrides(bundledForMerge, [localOverride, { ...localOverride, title: "Latest local edit" }, { ...bundledForMerge[0], id: "custom-song", title: "Custom song" }]);
assert.equal(mergedSongs.length, 3, "local edits replace bundled IDs and custom songs append without duplicate catalogue entries");
assert.equal(mergedSongs[0].title, "Latest local edit", "the latest stored version wins when corrupted storage repeats an ID");
assert.equal(mergedSongs[0].partLanes[0].sections[0].content, "User-authored harmony cue", "user part lanes remain attached to the canonical bundled song");
assert.equal(mergedSongs[2].id, "custom-song");

assert.deepEqual(parseEarTrainingChord("F#m7"), { rootMidi: 66, quality: "minor" });
assert.deepEqual(parseEarTrainingChord("C7/E"), { rootMidi: 60, quality: "major" });
assert.equal(parseEarTrainingChord("C#m7b5").quality, "diminished");
assert.deepEqual(earTrainingIntervals("suspended"), [0, 5, 7]);
const scanDraft = parseScannedSongText("Verse\n[C] [G] [D]\nA lyric line\nChorus\ne|--0---1--\nB|--1---3--");
assert.equal(scanDraft.sections[0].title, "Verse");
assert.deepEqual(scanDraft.sections[0].chords.split(" "), ["C", "G", "D"]);
assert.match(scanDraft.sections.find((section) => section.title === "Chorus").tab, /e\|--0---1--/i, "tab lines are preserved as a draft tab block");
const targetNotes = parseVocalTargetNotes("A3, C4 Eb4");
assert.deepEqual(targetNotes, [57, 60, 63]);
assert.equal(centsFromTarget(61, 60), 100);
const vocalSamples = Float32Array.from({ length: 2048 }, (_, index) => 0.25 * Math.sin(2 * Math.PI * 220 * index / 48000));
const vocalEstimate = estimateVocalPitch(vocalSamples, 48000);
assert.equal(vocalEstimate.note, "A3", "the local pitch estimator detects a synthetic 220 Hz reference");
assert.ok(vocalEstimate.confidence >= 90);
assert.equal(estimateVocalPitch(new Float32Array(100), 48000), undefined, "short input is rejected without analysis");
const pitchBenchmarkStart = performance.now();
for (let index = 0; index < 8; index += 1) estimateVocalPitch(vocalSamples, 48000);
const pitchBenchmarkMs = performance.now() - pitchBenchmarkStart;
assert.ok(pitchBenchmarkMs < 250, `eight 2048-sample pitch estimates stay below 250 ms (observed ${pitchBenchmarkMs.toFixed(1)} ms)`);
const deck = buildSongEarTrainingDeck([{ id: "v", title: "Verse", blocks: [{ type: "chords", chords: ["G", "Em", "G"] }] }]);
assert.deepEqual(deck.map((card) => card.chord), ["G", "Em"], "ear-training deck is based on unique authored symbols");
assert.equal(buildSongEarTrainingDeck([{ id: "v", title: "Verse", blocks: [{ type: "chords", chords: Array.from({ length: 80 }, (_, i) => `C-unknown-${i}`) }] }], 6).length, 0, "unrecognized chord labels are omitted");

const shape = (name, frets, barre) => ({ name, frets, fingers: frets.map((fret) => fret > 0 ? 1 : 0), barre: barre ? { fret: barre } : undefined });
const authoredShapes = [shape("C", [0, 3, 2, 0, 1, 0]), shape("C", [8, 10, 10, 9, 8, 8], 8), shape("G", [3, 2, 0, 0, 0, 3]), shape("G", [10, 12, 12, 12, 10, 10], 10)];
const comfortShape = authoredShapes[1];
const comfortState = setChordShapeComfort(emptySongLibraryState(), { chord: "C", instrument: "guitar", shapeKey: chordShapePreferenceKey(comfortShape), comfort: "preferred" }, "2026-11-20T10:00:00.000Z");
assert.equal(getChordShapeComfort(comfortState.chordShapePreferences, "C", "guitar", chordShapePreferenceKey(comfortShape)), "preferred");
assert.equal(comfortState.chordShapePreferences[0].updatedAt, "2026-11-20T10:00:00.000Z");
assert.equal(planSongVoicingPath(["C"], authoredShapes, { preferences: comfortState.chordShapePreferences }).steps[0].chord, comfortShape, "explicit shape comfort can gently override the default easy-position preference");
const plannerStart = performance.now();
const path = planSongVoicingPath(["C", "G", "C", "G"], authoredShapes, { avoidBarre: true, maxFretSpan: 4 });
assert.equal(path.steps.length, 4);
assert.ok(path.steps.every((step) => authoredShapes.includes(step.chord)), "planner uses authored shapes only");
assert.ok(path.steps.every((step) => !step.chord.barre), "barre avoidance affects the chosen path");
assert.deepEqual(planSongVoicingPath(["C", "Unknown"], authoredShapes).omittedChords, ["Unknown"]);
const plannerMs = performance.now() - plannerStart;
assert.ok(plannerMs < 250, `bounded voicing planner should stay under 250 ms (observed ${plannerMs.toFixed(1)} ms)`);

const calibration = estimateClockCalibration([
  { sentAt: 1000, receivedAt: 1050, serverTime: 1030 },
  { sentAt: 2000, receivedAt: 2040, serverTime: 2020 },
  { sentAt: 3000, receivedAt: 3100, serverTime: 3050 },
]);
assert.equal(calibration.offsetMs, 3, "symmetric low-latency samples estimate the server clock offset");
assert.equal(calibration.roundTripMs, 50, "calibration prefers low-latency samples");
const clock = { runId: "session-123456", status: "running", songTitle: "Practice", bpm: 120, beatsPerBar: 4, meter: "4/4", startedAtServerMs: 10_000, elapsedBeforeStartMs: 500, updatedAt: new Date(0).toISOString() };
assert.equal(sharedClockElapsed(clock, 10_600, -100), 1_000);
assert.deepEqual(sharedClockBeat(clock, 4_000), { beat: 1, bar: 3 });
assert.equal(estimateClockCalibration([{ sentAt: 2, receivedAt: 1, serverTime: 2 }]), undefined, "invalid clock samples are rejected");

const song = catalog.find((item) => item.id === "traditional:amazing-grace") ?? catalog[0];
const setlist = { id: "setlist-media-test", name: "Local pack test", targetDurationMinutes: 5, entries: [{ songId: song.id, variationId: song.variations[0]?.id }], createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
const pack = createOfflineRehearsalPack(setlist, [song], new Date(0).toISOString());
assert.ok(pack.songs.some((item) => item.id === song.id), "fixture is rights-cleared for offline sheet export");
const recording = { id: "recording-test-1", songId: song.id, durationMs: 1000, mimeType: "audio/webm", createdAt: new Date(0).toISOString() };
const audio = new Blob([new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x33, 0x91])], { type: "audio/webm" });
const record = { id: recording.id, songId: song.id, name: "personal-take.webm", mimeType: "audio/webm", sizeBytes: audio.size, storageKey: "private-local-key", kind: "recording", recording };
const zipped = await createOfflineMediaArchive(pack, [{ record, blob: audio }]);
assert.equal(zipped.mediaCount, 1);
assert.equal(zipped.totalMediaBytes, audio.size);
assert.ok(zipped.blob.size > audio.size, "archive carries sheet and integrity manifest alongside media");
const archiveBytes = new Uint8Array(await zipped.blob.arrayBuffer());
assert.equal(new TextDecoder().decode(archiveBytes).includes("private-local-key"), false, "device-local storage keys are not exported");
const restored = await parseOfflineMediaArchive(archiveBytes.buffer);
assert.equal(restored.pack.setlist.id, setlist.id);
assert.equal(restored.assets.length, 1);
assert.equal(restored.assets[0].record.recording.id, recording.id);
assert.equal(restored.assets[0].record.storageKey, "");
assert.deepEqual([...new Uint8Array(await restored.assets[0].blob.arrayBuffer())], [0xde, 0xad, 0xbe, 0xef, 0x33, 0x91]);

const fullState = { ...emptySongLibraryState(), recordings: [recording] };
const fullBackup = await createIntegrityBackup(fullState);
const fullArchive = await createFullLibraryArchive(fullBackup, [{ id: song.id, title: song.title, artist: song.artist }], [{ record, blob: audio }]);
assert.equal(fullArchive.mediaCount, 1);
assert.equal(new TextDecoder().decode(new Uint8Array(await fullArchive.blob.arrayBuffer())).includes("private-local-key"), false, "full archive never exports device-local storage keys");
const fullRestored = await parseFullLibraryArchive(await fullArchive.blob.arrayBuffer());
assert.equal(fullRestored.integrity, "verified");
assert.equal(fullRestored.state.recordings[0].id, recording.id, "archive restores practice metadata with the selected audio");
assert.equal(fullRestored.assets.length, 1);
assert.deepEqual([...new Uint8Array(await fullRestored.assets[0].blob.arrayBuffer())], [0xde, 0xad, 0xbe, 0xef, 0x33, 0x91]);
await assert.rejects(() => createFullLibraryArchive(fullBackup, [{ id: song.id, title: song.title, artist: song.artist }], [{ record, blob: new Blob(["wrong-size"]) }]), /stored size/i);
const corruptFullArchive = new Uint8Array(await fullArchive.blob.arrayBuffer());
const fullMediaOffset = corruptFullArchive.indexOf(0xde);
corruptFullArchive[fullMediaOffset] ^= 0xff;
await assert.rejects(() => parseFullLibraryArchive(corruptFullArchive.buffer), /integrity|SHA-256/i, "full archive rejects damaged selected media before restore");

const rehearsalTime = "2026-11-20T10:00:00.000Z";
const debriefState = {
  ...emptySongLibraryState(),
  practiceSessions: [{ id: "session-1", songId: song.id, startedAt: rehearsalTime, durationMs: 720000, masteryDelta: 5 }],
  journalEntries: [{ id: "journal-1", songId: song.id, sectionId: song.sections[0].id, createdAt: rehearsalTime, improvement: "Cleaner chorus change", breakdown: "Bridge entry", nextStep: "Try at 90 BPM" }],
  rehearsalRoles: [{ id: "role-1", name: "Alex", role: "guitar", createdAt: rehearsalTime, updatedAt: rehearsalTime }],
  rehearsalAssignments: [{ id: "assignment-1", roleId: "role-1", resourceType: "song", resourceId: song.id, assignedBy: "local", createdAt: rehearsalTime, updatedAt: rehearsalTime }],
};
const debrief = buildRehearsalDebrief(debriefState, [song], "2026-11-20T09:00:00.000Z", "2026-11-20T11:00:00.000Z");
assert.equal(debrief.sessions, 1);
assert.equal(debrief.minutes, 12);
assert.equal(debrief.songs[0].title, song.title);
assert.match(debrief.sectionNotes[0].improvement, /Cleaner chorus/);
assert.match(debrief.assignmentFollowUps[0], /Alex/);
const debriefSaved = saveRehearsalDebrief(debriefState, debrief, "Good progress", "Repeat bridge", undefined, rehearsalTime);
assert.equal(debriefSaved.rehearsalEvents[0].kind, "note");
assert.match(debriefSaved.rehearsalEvents[0].note, /Good progress/);
assert.throws(() => buildRehearsalDebrief(debriefState, [song], "2026-10-01", "2026-11-20"), /31 days/);
await assert.rejects(() => createOfflineMediaArchive(pack, [{ record, blob: new Blob(["wrong-size"]) }]), /stored size/i);
const corrupted = archiveBytes.slice();
corrupted[corrupted.indexOf(0xde)] ^= 0xff;
await assert.rejects(() => parseOfflineMediaArchive(corrupted.buffer), /integrity|SHA-256/i, "CRC/SHA checks reject damaged media data");
const unsafe = archiveBytes.slice();
const view = new DataView(unsafe.buffer);
const end = unsafe.length - 22;
const centralOffset = view.getUint32(end + 16, true);
const needle = new TextEncoder().encode("media/001-personal-take.webm");
let centralName = -1;
for (let index = centralOffset; index < end - needle.length; index += 1) {
  if (needle.every((byte, offset) => unsafe[index + offset] === byte)) { centralName = index; break; }
}
assert.notEqual(centralName, -1, "generated ZIP has a central directory asset name");
unsafe[centralName] = 0x2f;
await assert.rejects(() => parseOfflineMediaArchive(unsafe.buffer), /unsupported path|unsafe media ZIP/i, "absolute media paths are rejected before import");
await assert.rejects(() => parseOfflineMediaArchive(new ArrayBuffer(12)), /empty or exceeds/i);

console.log(`Song Library advanced tools passed · voicing planner ${plannerMs.toFixed(1)} ms · 8 pitch estimates ${pitchBenchmarkMs.toFixed(1)} ms · media round-trip ${zipped.blob.size} bytes.`);
