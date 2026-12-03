import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { webcrypto } from "node:crypto";

if (!globalThis.crypto) Object.defineProperty(globalThis, "crypto", { value: webcrypto });
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);

const { emptySongLibraryState, recordSourceMetadataSnapshot, mergeSourceHealthStatus, migrateSongLibraryState } = require("../../lib/songLibrary.ts");
const { buildSongLibraryEntityIndex, searchSongLibraryEntities, buildSongLibraryActionInbox } = require("../../lib/songLibraryDiscovery.ts");
const { expectedChordProgressionForSection } = require("../../lib/songLibraryRehearsalTools.ts");

const now = "2026-12-02T18:00:00.000Z";
const song = { id: "song-1", title: "River Road", artist: "Test Band", source: "User link", license: "unknown", origin: "imported", sourceUrl: "https://example.test/river", difficulty: "easy", bpm: 96, key: "C", timeSignature: "4/4", tags: ["rehearsal"], sections: [{ id: "verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "G"] }] }], variations: [{ id: "v1", name: "Basic", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 96, tuningId: "standard", capo: 0, pattern: "D U", feel: "steady" }] };
let state = { ...emptySongLibraryState(), songs: [song], preferences: { ...emptySongLibraryState().preferences, localRole: "viewer" } };

state = recordSourceMetadataSnapshot(state, song.sourceUrl, song.title, song.artist, "2026-11-30T12:00:00.000Z");
assert.deepEqual(state.sourceHealth[0].metadataHistory[0].changedFields, [], "first metadata confirmation establishes a baseline");
state = recordSourceMetadataSnapshot(state, song.sourceUrl, "River Road (Live)", song.artist, now);
assert.deepEqual(state.sourceHealth[0].metadataHistory[1].changedFields, ["title"], "subsequent user-confirmed metadata changes are recorded by field");
const healthAfterRetry = mergeSourceHealthStatus(state.sourceHealth[0], { url: song.sourceUrl, status: "online", checkedAt: now, freshnessScore: 90 });
assert.equal(healthAfterRetry.metadataHistory.length, 2, "availability checks do not erase metadata snapshots");
const migrated = migrateSongLibraryState({ ...state, version: 18, recordings: [{ id: "take", songId: song.id, durationMs: 1000, mimeType: "audio/webm", createdAt: now, chordAccuracyScore: 73, chordFeedback: [{ measureIndex: 1, beatIndex: 2, expectedChord: "C", detectedChord: "Am", confidence: 61 }] }] });
assert.equal(migrated.recordings[0].chordFeedback[0].detectedChord, "Am", "bounded chord evidence survives library migration");
assert.equal(migrated.sourceHealth[0].metadataHistory[1].changedFields[0], "title", "metadata history survives migration");

state = {
  ...state,
  songs: [song],
  collections: [{ id: "collection", name: "Road songs", description: "campfire practice", songIds: [song.id], createdAt: now, updatedAt: now }],
  setlists: [{ id: "setlist", name: "Friday set", targetDurationMinutes: 30, entries: [{ songId: song.id, variationId: "v1", changeNotes: "Hold the last chord" }], createdAt: now, updatedAt: now }],
  practiceQueues: [{ id: "queue", name: "Evening queue", songIds: [song.id], createdAt: now, updatedAt: now }],
  journalEntries: [{ id: "journal", songId: song.id, sectionId: "verse", createdAt: now, improvement: "cleaner bridge entrance", breakdown: "G to C change", nextStep: "slow down" }],
  sectionBookmarks: [{ id: "bookmark", songId: song.id, sectionId: "verse", label: "late lyric", note: "watch the pickup", marker: { measure: 4 }, createdAt: now, updatedAt: now }],
  comments: [{ id: "private-thread", songId: song.id, body: "teacher confidential phrase", authorId: "teacher-1", role: "teacher", visibility: "teacher-only", createdAt: now }],
  libraryCare: { songs: [{ songId: song.id, fields: {}, tags: [], locked: false, privateNote: "private care note", sharedNote: "shared care note", updatedAt: now }], attendance: [], changes: [], events: [], healthAcknowledgements: [] },
};
const index = buildSongLibraryEntityIndex(state, [song]);
assert.ok(searchSongLibraryEntities(index, "cleaner bridge").some((item) => item.kind === "journal"), "search finds journal notes across the library");
assert.ok(searchSongLibraryEntities(index, "hold last chord").some((item) => item.kind === "setlist"), "search indexes setlist transition notes");
assert.ok(searchSongLibraryEntities(index, "late lyric").some((item) => item.kind === "bookmark"), "search locates exact measure bookmarks");
assert.equal(searchSongLibraryEntities(index, "teacher confidential").length, 0, "viewers do not get teacher-only comment text in global search");
assert.equal(searchSongLibraryEntities(index, "private care note").length, 0, "global search never indexes private care notes");

const inboxState = {
  ...state,
  comments: [{ id: "new-comment", songId: song.id, body: "Please check the bridge", authorId: "bandmate", role: "editor", visibility: "shared", createdAt: now }],
  assignments: [{ id: "assignment", songId: song.id, assigneeId: "student", assignedBy: "teacher", dueAt: "2026-12-03T18:00:00.000Z", createdAt: now, updatedAt: now }],
  scheduledItems: [{ id: "reminder", kind: "song", resourceId: song.id, dueAt: "2026-12-02T20:00:00.000Z", notificationOptIn: true, createdAt: now }],
  pendingSyncOps: [{ id: "sync", kind: "practice", description: "Review pending library changes", createdAt: now }],
};
const inbox = buildSongLibraryActionInbox(inboxState, "2026-12-01T00:00:00.000Z", Date.parse(now));
assert.ok(inbox.some((item) => item.kind === "comment" && item.unread), "new collaborator comments appear as unread actions");
assert.ok(inbox.some((item) => item.kind === "assignment"), "upcoming assignment deadlines appear in the inbox");
assert.ok(inbox.some((item) => item.kind === "reminder"), "opted-in reminders appear in the inbox");
assert.ok(inbox.some((item) => item.kind === "sync"), "pending sync review is summarized as one action");

const largeCatalog = Array.from({ length: 1000 }, (_, index) => ({ ...song, id: `large-${index}`, title: `Practice song ${index}`, sourceUrl: undefined, sections: [{ id: "verse", title: "Verse", blocks: [{ type: "lyrics", text: `bounded searchable lyrics ${index} `.repeat(100) }] }] }));
const indexStartedAt = performance.now();
const largeIndex = buildSongLibraryEntityIndex({ ...emptySongLibraryState(), songs: largeCatalog }, largeCatalog);
for (let index = 0; index < 20; index += 1) searchSongLibraryEntities(largeIndex, `Practice song ${index}`);
assert.ok(performance.now() - indexStartedAt < 2500, "bounded 1000-song entity index and repeated queries stay responsive");

const scoreSong = {
  ...song,
  composition: { version: 1, key: "C", bpm: 96, timeSignature: "4/4", subdivision: 4, tracks: [{ id: "guitar", name: "Guitar", instrument: "guitar", tuning: [40, 45, 50, 55, 59, 64], tuningLabel: "Standard", capo: 0 }], sections: [{ id: "verse", title: "Verse", kind: "verse", repeats: 1, measuresByTrack: { guitar: [{ id: "bar1", events: [{ id: "c1", kind: "chord", chord: "C", startBeat: 0, durationBeats: 4 }] }, { id: "bar2", events: [{ id: "c2", kind: "chord", chord: "G", startBeat: 0, durationBeats: 4 }] }] } }] },
};
assert.deepEqual(expectedChordProgressionForSection(scoreSong, "verse"), { chords: ["C", "G"], source: "score-bars" });
assert.deepEqual(expectedChordProgressionForSection(song, "verse"), { chords: ["C", "G"], source: "text-progression" });
assert.equal(expectedChordProgressionForSection(song, "missing").source, "unavailable");

const ui = readFileSync(new URL("../../components/SongLibraryRehearsalHub.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/song-library/page.tsx", import.meta.url), "utf8");
assert.match(ui, /GuidedSessionFlow/, "guided session is part of the existing rehearsal workshop");
assert.match(ui, /Open current song in practice focus/, "guided setlist entries launch into practice");
assert.match(ui, /Set up shared count-in/, "guided session exposes the synchronized count-in");
assert.match(page, /dynamic\(\(\) => import\("\.\.\/\.\.\/components\/SongLibraryDiscoveryTools"\)\.then\(\(module\) => module\.SongLibraryEntitySearch\)/, "global search code is loaded only when the panel opens");

console.log(`Song Library discovery/rehearsal checks passed · 1000-entity index and 20 queries ${(performance.now() - indexStartedAt).toFixed(1)} ms.`);
