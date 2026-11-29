import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);

const { createMedleySeamPlan, saveMedleySeamNote, reviewRecordingByMeasure, setlistRunResult, createSetlistRunReview, summarizeSetlistRunReviews, buildArrangementReadiness } = require("../../lib/songLibraryRehearsalTools.ts");
const { emptySongLibraryState, migrateSongLibraryState } = require("../../lib/songLibrary.ts");
const { createIntegrityBackup, readIntegrityBackup } = require("../../lib/songLibraryCare.ts");
const { mergeLibraryStates } = require("../../lib/songSync.ts");

const makeSong = (id, title, key, bpm, sections) => ({
  id, title, artist: "Test artist", key, timeSignature: "4/4", bpm, difficulty: "beginner", tags: [], source: "test", license: "user-provided", origin: "manual", sections,
  variations: [{ id: `${id}-variation`, name: "Practice", technique: "strumming", key, timeSignature: "4/4", bpm, tuningId: "standard", capo: 0, pattern: "D D D D", feel: "steady" }],
});

const songA = makeSong("a", "First", "C", 96, [
  { id: "a-verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "G"] }] },
]);
const songB = makeSong("b", "Next", "C", 108, [
  { id: "b-intro", title: "Intro", blocks: [{ type: "chords", chords: ["Am", "F"] }] },
]);
const setlist = { id: "set", name: "Two songs", targetDurationMinutes: 5, entries: [{ songId: "a", variationId: "a-variation" }, { songId: "b", variationId: "b-variation", changeNotes: "Capo ready" }], createdAt: "2026-11-01T00:00:00.000Z", updatedAt: "2026-11-01T00:00:00.000Z" };
const seam = createMedleySeamPlan(songA, setlist.entries[0], "a-verse", 2, songB, setlist.entries[1], "b-intro", 1);
assert.equal(seam.fromChord, "G");
assert.equal(seam.toChord, "Am");
assert.equal(seam.rootMotion, 2);
assert.equal(seam.fromBpm, 96);
assert.equal(seam.toBpm, 108);
assert.match(seam.note, /96 → 108 BPM/);
const seamState = saveMedleySeamNote({ ...emptySongLibraryState(), setlists: [setlist] }, "set", 1, seam.note);
assert.match(seamState.setlists[0].entries[1].changeNotes, /^Capo ready\nMedley seam:/);
assert.equal(seamState.setlists[0].entries[0].changeNotes, undefined, "seam notes attach to the incoming entry only");

const compositionSong = {
  ...songA,
  sections: [{ id: "verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "G"] }] }],
  composition: {
    version: 1, key: "C", bpm: 100, timeSignature: "4/4", subdivision: 4, tracks: [{ id: "guitar", name: "Guitar", instrument: "guitar", tuning: [40, 45, 50, 55, 59, 64], tuningLabel: "Standard", capo: 0 }],
    sections: [{ id: "verse", title: "Verse", kind: "verse", repeats: 1, measuresByTrack: { guitar: [
      { id: "m1", events: [{ id: "c1", kind: "chord", chord: "C", startBeat: 0, durationBeats: 1 }, { id: "n1", kind: "note", midiPitches: [64], startBeat: 2, durationBeats: 1 }] },
      { id: "m2", events: [{ id: "c2", kind: "chord", chord: "G", startBeat: 0, durationBeats: 1 }, { id: "n2", kind: "note", midiPitches: [67], startBeat: 2, durationBeats: 1 }] },
    ] } }],
  },
};
const measureMap = reviewRecordingByMeasure(compositionSong, "verse", [0, 1200, 2400, 3600], 5000, Array(96).fill(0.4), 100);
assert.equal(measureMap.length, 2);
assert.equal(measureMap[0].mode, "score-aligned");
assert.equal(measureMap[0].expectedAttacks, 2);
assert.equal(measureMap[0].matchedAttacks, 2);
assert.equal(measureMap[0].missedAttacks, 0);
assert.equal(measureMap[0].chordChanges, 1);
assert.equal(measureMap[1].coachStepStart, 1);
assert.equal(measureMap[1].coachStepEnd, 1);
assert.equal(measureMap[0].activityPercent, 40);
const longMeasures = Array.from({ length: 300 }, (_, index) => ({ id: `m${index + 1}`, events: [{ id: `c${index + 1}`, kind: "chord", chord: index % 2 ? "G" : "C", startBeat: 0, durationBeats: 1 }, { id: `n${index + 1}`, kind: "note", midiPitches: [64], startBeat: 2, durationBeats: 1 }] }));
const largeSong = { ...compositionSong, sections: [{ id: "verse", title: "Verse", blocks: [{ type: "chords", chords: Array(300).fill("C") }] }], composition: { ...compositionSong.composition, sections: [{ ...compositionSong.composition.sections[0], measuresByTrack: { guitar: longMeasures } }] } };
const analysisStart = performance.now();
const boundedMap = reviewRecordingByMeasure(largeSong, "verse", Array.from({ length: 20_000 }, (_, index) => index * 40), 800_000, Array(96).fill(0.2), 100);
assert.equal(boundedMap.length, 256, "recording map caps expensive score traversal at 256 measures");
assert.ok(performance.now() - analysisStart < 1000, "bounded score alignment stays responsive on a large synthetic take");

const activityOnly = reviewRecordingByMeasure(songA, "a-verse", [100, 600, 1100], 5000, Array(96).fill(0.2), 120);
assert.equal(activityOnly[0].mode, "activity-only");
assert.equal(activityOnly[0].expectedAttacks, 0, "no note misses are invented for text-only charts");
assert.ok(activityOnly[0].matchedAttacks > 0);

assert.equal(setlistRunResult(600, 650), "smooth");
assert.equal(setlistRunResult(600, 720), "mixed");
assert.equal(setlistRunResult(600, 780), "rough");
const runReview = createSetlistRunReview(600, 650, [35, 42], 1, 1, 2);
assert.deepEqual(runReview.transitionDurationsSeconds, [35, 42]);
const outcome = { id: "run1", setlistId: "set", occurredAt: "2026-11-20T00:00:00.000Z", kind: "rehearsal", result: "smooth", missedCues: 0, blockers: [], notes: "run", runReview, updatedAt: "2026-11-20T00:00:00.000Z" };
assert.equal(summarizeSetlistRunReviews([outcome]).averageTransitionSeconds, 39);

const invalidArrangement = { ...compositionSong, composition: { ...compositionSong.composition, sections: [{ ...compositionSong.composition.sections[0], measuresByTrack: { guitar: [{ id: "bad", beats: 4, repeatStart: true, events: [{ id: "overflow", kind: "note", startBeat: 3, durationBeats: 2 }] }] } }] } };
const readiness = buildArrangementReadiness(invalidArrangement);
assert.ok(readiness.some((item) => item.sectionId === "verse" && /outside its 4-beat bar/.test(item.detail)));
assert.ok(readiness.some((item) => /repeat start with no matching repeat end/.test(item.detail)));

const roundTrip = migrateSongLibraryState({ ...emptySongLibraryState(), recordings: [{ id: "recording", songId: "a", durationMs: 5000, mimeType: "audio/webm", createdAt: "2026-11-20T00:00:00.000Z", waveform: [0.5], measureFeedback: measureMap }], rehearsalOutcomes: [outcome] });
assert.equal(roundTrip.recordings[0].measureFeedback.length, 2, "per-measure analysis survives local storage migration");
assert.deepEqual(roundTrip.rehearsalOutcomes[0].runReview, runReview, "measured run review survives local storage migration");
const backup = await readIntegrityBackup(JSON.parse(await createIntegrityBackup(roundTrip)));
assert.equal(backup.state.recordings[0].measureFeedback.length, 2, "measure feedback stays in integrity backups");
assert.deepEqual(backup.state.rehearsalOutcomes[0].runReview, runReview, "run reviews stay in integrity backups");
const synced = mergeLibraryStates(emptySongLibraryState(), roundTrip);
assert.equal(synced.recordings[0].measureFeedback[1].measureIndex, 2, "measure feedback follows the existing revision sync merge");
assert.deepEqual(synced.rehearsalOutcomes[0].runReview, runReview, "measured setlist runs follow the existing revision sync merge");
const bounded = migrateSongLibraryState({ ...emptySongLibraryState(), rehearsalOutcomes: [{ ...outcome, runReview: { plannedDurationSeconds: 999999, actualDurationSeconds: -1, transitionDurationsSeconds: Array(140).fill(99999), stops: 999, restarts: -1, completedSongs: 999 } }] });
assert.equal(bounded.rehearsalOutcomes[0].runReview.plannedDurationSeconds, 86400);
assert.equal(bounded.rehearsalOutcomes[0].runReview.actualDurationSeconds, 0);
assert.equal(bounded.rehearsalOutcomes[0].runReview.transitionDurationsSeconds.length, 100);
assert.equal(bounded.rehearsalOutcomes[0].runReview.stops, 100);

console.log("Song Library medley seams, shared rehearsal entry, measure maps, setlist run reviews, and arrangement preflight passed.");
