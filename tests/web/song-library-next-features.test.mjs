import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);

const { analyzeSongAudio, downmixAudioChannels } = require("../../lib/songLibraryAudioDraft.ts");
const { assessSetlistRights, analyzeSongVocalFit, assessInstrumentSetup, summarizeRehearsalOutcomes } = require("../../lib/songLibraryExtensions.ts");
const { buildSongCadenceDeck, buildSongChordMovementDeck, buildSongRhythmDeck, earTrainingIntervalName } = require("../../lib/songLibraryEarTraining.ts");
const { emptySongLibraryState, migrateSongLibraryState, inspectSongLibraryCleanup, applySongLibraryCleanup } = require("../../lib/songLibrary.ts");
const { createIntegrityBackup, readIntegrityBackup, inspectBackupCompatibility, mergeDuplicateSongs } = require("../../lib/songLibraryCare.ts");
const { mergeLibraryStates } = require("../../lib/songSync.ts");

const sampleRate = 11_025; const samples = new Float32Array(sampleRate * 24);
for (let index = 0; index < samples.length; index += 1) {
  const time = index / sampleRate; const pulse = (time % 0.5) < 0.08 ? 0.8 : 0.2;
  samples[index] = pulse * (Math.sin(2 * Math.PI * 261.63 * time) + Math.sin(2 * Math.PI * 329.63 * time) + Math.sin(2 * Math.PI * 392 * time)) / 3;
}
const audio = analyzeSongAudio(samples, sampleRate);
assert.ok(audio && audio.bpm >= 40 && audio.bpm <= 200, "bounded PCM analysis returns a plausible tempo");
assert.ok(audio.key && Number.isFinite(audio.keyConfidence));
assert.ok(audio.chordCandidates.length <= 8 && audio.repeatHints.length <= 4);
assert.equal(analyzeSongAudio(new Float32Array(200), sampleRate), undefined, "short audio is rejected");
assert.equal(downmixAudioChannels([new Float32Array(48_000), new Float32Array(48_000)], 48_000, 0.5).samples.length, 4_800);
const audioBenchStart = performance.now();
for (let index = 0; index < 4; index += 1) analyzeSongAudio(samples, sampleRate);
const audioBenchMs = performance.now() - audioBenchStart;
assert.ok(audioBenchMs < 1_000, `four short PCM analyses should finish below 1 s (observed ${audioBenchMs.toFixed(1)} ms)`);

const song = {
  id: "song-vocal", title: "Vocal test", artist: "Local", source: "User", license: "User supplied", rights: { status: "user-provided" }, difficulty: "easy", bpm: 90, key: "C", timeSignature: "4/4", tags: [], origin: "manual", variations: [{ id: "v", name: "Guitar", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 90, tuningId: "standard", capo: 3, pattern: "down", feel: "steady", instrument: "guitar" }], sections: [{ id: "verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "G", "Am", "F"] }] }], composition: { version: 1, key: "C", bpm: 90, timeSignature: "4/4", subdivision: 4, tracks: [{ id: "voice", name: "Lead vocal", instrument: "vocals", tuning: [], tuningLabel: "Voice", capo: 0 }], sections: [{ id: "verse", title: "Verse", kind: "verse", repeats: 1, measuresByTrack: { voice: [{ id: "m1", beats: 4, events: [{ id: "n1", kind: "note", midiPitches: [72, 76], startBeat: 0, durationBeats: 1 }, { id: "n2", kind: "note", midiPitches: [79], startBeat: 2, durationBeats: 1 }] }] } }] },
};
assert.deepEqual(analyzeSongVocalFit(song, { low: 72, high: 80 }).melodyRange, { low: 72, high: 79 });
assert.equal(analyzeSongVocalFit(song, { low: 72, high: 80 }).fitsAtCurrentKey, true);
assert.equal(analyzeSongVocalFit(song, { low: 60, high: 67 }).suggestedSemitones, -12);
const setup = { id: "setup", name: "Acoustic", instrument: "guitar", tuningId: "standard", maxCapo: 2, active: true, updatedAt: "2026-11-27T00:00:00.000Z" };
assert.equal(assessInstrumentSetup(song.variations[0], setup).compatible, false, "capo compatibility is checked");
assert.equal(assessInstrumentSetup({ ...song.variations[0], capo: 2 }, setup).compatible, true);
const rights = assessSetlistRights({ id: "set", name: "Set", targetDurationMinutes: 5, entries: [{ songId: song.id }], createdAt: "", updatedAt: "" }, [song]);
assert.equal(rights.reviewCount, 1, "user-provided content stays a rights review item");
assert.equal(rights.rows[0].containsLyricsOrTab, false);
assert.match(summarizeRehearsalOutcomes([{ result: "smooth", readinessAtStart: 45, missedCues: 0 }]).calibration, /smoother than readiness/);

const movement = buildSongChordMovementDeck(song.sections);
assert.equal(movement[0].from, "C"); assert.equal(movement[0].to, "G");
assert.equal(earTrainingIntervalName(movement[0].semitones), "perfect 5th");
assert.ok(buildSongCadenceDeck(song).some((item) => item.from === "G" && item.to === "Am" && item.cadence === "deceptive"));
const rhythmSong = { ...song, composition: { ...song.composition, sections: [{ ...song.composition.sections[0], measuresByTrack: { voice: [{ id: "rhythm", beats: 4, events: [{ id: "a", kind: "note", midiPitches: [60], startBeat: 0, durationBeats: 1 }, { id: "b", kind: "note", midiPitches: [62], startBeat: 1.5, durationBeats: 0.5 }] }] } }] } };
assert.equal(buildSongRhythmDeck(rhythmSong)[0].feel, "syncopated");

const old = emptySongLibraryState(); old.version = 18;
const migrated = migrateSongLibraryState({ ...old, listeningAssignments: [{ id: "listen", songId: song.id, referenceTitle: "Practice reference", referenceUrl: "https://example.test/performance", sectionIds: ["verse"], prompt: "Listen for the bass entry", createdAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z" }], versionLineages: [{ id: "family", name: "Versions", relation: "cover", songIds: [song.id, "copy"], createdAt: "", updatedAt: "" }], instrumentSetups: [setup], rehearsalOutcomes: [{ id: "outcome", kind: "gig", result: "smooth", missedCues: 1, blockers: [], notes: "", occurredAt: "2026-11-27T00:00:00Z", updatedAt: "2026-11-27T00:00:00Z" }] });
assert.equal(migrated.version, 19); assert.equal(migrated.listeningAssignments.length, 1); assert.equal(migrated.versionLineages.length, 1); assert.equal(migrated.instrumentSetups.length, 1); assert.equal(migrated.rehearsalOutcomes.length, 1);
assert.equal(migrateSongLibraryState(migrated).version, 19, "the current schema round-trips without data loss");
const backup = await readIntegrityBackup(JSON.parse(await createIntegrityBackup(migrated)));
assert.equal(backup.integrity, "verified");
assert.equal(backup.state.listeningAssignments[0].referenceUrl, migrated.listeningAssignments[0].referenceUrl);
assert.deepEqual(inspectBackupCompatibility(migrated).unsupportedFields, [], "new local records are recognized by checksummed backup compatibility");
const merged = mergeLibraryStates(migrated, emptySongLibraryState());
assert.equal(merged.listeningAssignments.length, 1); assert.equal(merged.versionLineages.length, 1); assert.equal(merged.instrumentSetups.length, 1); assert.equal(merged.rehearsalOutcomes.length, 1);
const orphanState = { ...migrated, songs: [song], setlists: [], listeningAssignments: [...migrated.listeningAssignments, { ...migrated.listeningAssignments[0], id: "orphan-listen", songId: "deleted-song" }], versionLineages: [...migrated.versionLineages, { ...migrated.versionLineages[0], id: "orphan-lineage", songIds: [song.id, "deleted-song"] }], rehearsalOutcomes: [...migrated.rehearsalOutcomes, { ...migrated.rehearsalOutcomes[0], id: "orphan-outcome", songId: "deleted-song" }] };
const orphanFindings = inspectSongLibraryCleanup(orphanState, [song]);
assert.ok(orphanFindings.some((finding) => finding.id === "listening:orphan-listen"));
assert.ok(orphanFindings.some((finding) => finding.id === "lineage:orphan-lineage"));
assert.ok(orphanFindings.some((finding) => finding.id === "outcome:orphan-outcome"));
const cleaned = applySongLibraryCleanup(orphanState, orphanFindings.map((finding) => finding.id), [song]);
assert.ok(!cleaned.listeningAssignments.some((item) => item.id === "orphan-listen"));
assert.ok(!cleaned.versionLineages.some((item) => item.id === "orphan-lineage"));
assert.ok(!cleaned.rehearsalOutcomes.some((item) => item.id === "orphan-outcome"));
const duplicateSong = { ...song, id: "song-copy", title: "Vocal test copy" };
const mergeState = { ...emptySongLibraryState(), songs: [song, duplicateSong], listeningAssignments: [{ ...migrated.listeningAssignments[0], id: "merge-listen", songId: duplicateSong.id }], versionLineages: [{ ...migrated.versionLineages[0], id: "merge-lineage", songIds: [song.id, duplicateSong.id] }], rehearsalOutcomes: [{ ...migrated.rehearsalOutcomes[0], id: "merge-outcome", songId: duplicateSong.id }] };
const mergedDuplicate = mergeDuplicateSongs(mergeState, song, duplicateSong);
assert.equal(mergedDuplicate.listeningAssignments[0].songId, song.id);
assert.equal(mergedDuplicate.rehearsalOutcomes[0].songId, song.id);
assert.equal(mergedDuplicate.versionLineages.length, 0, "a relationship is removed when merging its two versions leaves only one canonical song");

console.log(`Song Library next features passed · local PCM x4 ${audioBenchMs.toFixed(1)} ms, vocal fit, rights review, ear training, and schema/sync checks.`);
