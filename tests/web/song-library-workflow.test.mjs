import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { emptySongLibraryState, migrateSongLibraryState, explainPracticePriority } = require("../../lib/songLibrary.ts");
const { applyBulkSongTags, libraryHealth, mergeDuplicateSongs, normalizeLibraryCare, parseSongLibraryTags, previewBulkSongTags, suggestSongLibraryTags, unresolvedLibraryHealth } = require("../../lib/songLibraryCare.ts");
const { buildSongSearchIndex, rankSongSearch } = require("../../lib/songLibrarySearch.ts");
const { assessSongVoicingCompatibility, auditSongArrangement, deriveChordVocabularyInsights, deriveRepertoireCoverage, recommendQuickPractice } = require("../../lib/songLibraryLearning.ts");
const { reviewSongPresetRoundTrip } = require("../../lib/songLibraryExportReview.ts");
const { createOfflineLibraryPack, parseOfflineRehearsalPack } = require("../../lib/songLibraryOffline.ts");
const { matchesQuickSongFilter } = require("../../lib/songLibraryQuickFilter.ts");
const bundled = require("../../shared/content/v1/songs.json").songs;

assert.deepEqual(parseSongLibraryTags("  Campfire, summer gig; CAMPFIRE\npractice  "), ["Campfire", "summer gig", "practice"], "personal tags are trimmed and deduplicated without changing their display spelling");
assert.equal(parseSongLibraryTags(Array.from({ length: 24 }, (_, index) => `tag-${index}`).join(",")).length, 20, "personal tag parsing stays bounded");
assert.deepEqual(suggestSongLibraryTags(["Warm-up", "Campfire", "warm-up"], "warm up"), ["Warm-up"], "tag suggestions reuse the saved canonical spelling when punctuation differs");
assert.deepEqual(suggestSongLibraryTags(["Campfire", "Acoustic", "Camp"], "camp"), ["Campfire"], "tag suggestions exclude the exact input and rank other prefix matches");

const song = bundled[0];
const state = emptySongLibraryState();
assert.throws(() => mergeDuplicateSongs(state, song, { ...song, id: "other" }), /Bundled catalogue songs cannot be merged/, "a bundled record cannot be silently duplicated or removed by a merge");
const firstLocal = { ...song, id: "first-local", origin: "manual", sections: [], variations: [], composition: undefined };
const secondLocal = { ...firstLocal, id: "second-local" };
const mergeState = { ...state, songs: [firstLocal, secondLocal], favorites: [secondLocal.id], libraryCare: { songs: [{ songId: secondLocal.id, recommendationFeedback: "more" }] } };
for (const [keep, remove] of [[firstLocal, secondLocal], [secondLocal, firstLocal]]) {
  const merged = mergeDuplicateSongs(mergeState, keep, remove);
  assert.deepEqual(merged.songs.map(item => item.id), [keep.id], "either local duplicate can be retained");
  assert.ok(merged.favorites.includes(keep.id), "favorites follow the chosen canonical record");
  assert.equal(merged.libraryCare.songs[0].recommendationFeedback, "more", "feedback is retained when either duplicate is selected");
}
const health = libraryHealth([{ ...song, id: "invalid-health", source: "", license: "", timeSignature: "invalid", sections: [], variations: [] }], new Set());
assert.ok(health[0].issues.includes("Missing source or license attribution"));
assert.ok(health[0].issues.includes("Empty or missing section"));
assert.ok(health[0].issues.includes("Invalid time signature"));
assert.ok(health[0].issues.includes("Missing variation or tuning"));
assert.ok(libraryHealth([{ ...song, timeSignature: "0/4" }], new Set())[0].issues.includes("Invalid time signature"), "zero-beat meters are not treated as valid");
const tagged = applyBulkSongTags(state, [song.id, song.id], "campfire, acoustic", "add");
assert.deepEqual(tagged.libraryCare.songs[0].tags, ["campfire", "acoustic"], "bulk tagging deduplicates song IDs and records both tags");
assert.equal(tagged.libraryCare.changes.length, 1, "the bulk transaction writes one audit change per changed song");
assert.equal(previewBulkSongTags(state, [song], [song.id], "campfire, acoustic", "add").changedCount, 1, "bulk preview counts the song that will change without mutating state");
assert.equal(previewBulkSongTags(tagged, [song], [song.id], "CAMPFIRE", "add").unchangedCount, 1, "bulk preview recognizes case-insensitive no-ops");
const overlay = { ...song, tags: [...new Set([...song.tags, ...tagged.libraryCare.songs[0].tags])] };
assert.ok(rankSongSearch(buildSongSearchIndex([overlay]), "campfire").has(song.id), "personal tags are discoverable through normal search indexing");
const grooveSong = { ...song, id: "groove-search", variations: [{ ...song.variations[0], name: "Fingerstyle shuffle", technique: "fingerpicking", arrangementKind: "fingerstyle", feel: "shuffle blues", pattern: "alternating bass", timeSignature: "6/8" }] };
const grooveIndex = buildSongSearchIndex([grooveSong]);
assert.ok(rankSongSearch(grooveIndex, "groove:shuffle fingerpicking 6/8").has(grooveSong.id), "groove search matches feel, technique, and meter on one variation");
assert.ok(rankSongSearch(grooveIndex, "arrangement:fingerstyle").has(grooveSong.id), "arrangement search finds a named version within its canonical song");
const removed = applyBulkSongTags(tagged, [song.id], "CAMPFIRE", "remove");
assert.deepEqual(removed.libraryCare.songs[0].tags, ["acoustic"], "tag removal is case-insensitive");
assert.equal(applyBulkSongTags(removed, [song.id], "missing", "remove"), removed, "a no-op bulk edit preserves referential identity");
assert.equal(applyBulkSongTags(removed, [song.id], "", "add"), removed, "empty tag edits do not mutate the library");

const oldCare = normalizeLibraryCare({ songs: [{ songId: "legacy", fields: {}, privateNote: "private" }] });
assert.deepEqual(oldCare.songs[0].tags, [], "existing care records migrate with an empty personal-tag list");
const oversizedCare = normalizeLibraryCare({ songs: [{ songId: "large", tags: Array.from({ length: 24 }, (_, index) => `tag-${index}`) }] });
assert.equal(oversizedCare.songs[0].tags.length, 20, "restored personal tags are capped");

const savedSearch = migrateSongLibraryState({ ...emptySongLibraryState(), savedSearches: [{ id: "legacy-view", name: "Legacy view", filters: { technique: "strumming" } }] }).savedSearches[0];
assert.equal(savedSearch.filters.libraryTagFilter, "All", "old saved views receive the neutral personal-tag filter");
assert.equal(savedSearch.filters.quickFilter, "all", "old saved views do not unexpectedly apply a quick filter");
const filteredSavedSearch = migrateSongLibraryState({ ...emptySongLibraryState(), savedSearches: [{ id: "due-view", name: "Due", filters: { quickFilter: "due" } }] }).savedSearches[0];
assert.equal(filteredSavedSearch.filters.quickFilter, "due", "quick filters survive migration and saved searches");
const feedbackState = migrateSongLibraryState({ ...state, libraryCare: { songs: [{ songId: song.id, recommendationFeedback: "too-easy" }] } });
assert.equal(feedbackState.libraryCare.songs[0].recommendationFeedback, "too-easy", "recommendation feedback survives local migration");
const neutralScore = explainPracticePriority([], [song])[0].score;
const downranked = explainPracticePriority([], [song], Date.now(), 5, "balanced", new Map([[song.id, "too-easy"]]))[0];
assert.equal(downranked.score, Math.max(0, neutralScore - 20));
assert.match(downranked.reasons[0], /too easy/, "the reason explains feedback's ranking effect");
const quickSong = { ...song, sections: [{ id: "verse", title: "Verse", blocks: [] }] };
const quickProgress = { songId: song.id, confidence: 85, sectionMastery: { verse: 80 }, sectionReviews: { verse: { sectionId: "verse", dueAt: "2026-01-01T00:00:00Z" } } };
const testTime = Date.parse("2026-10-26T00:00:00Z");
assert.equal(matchesQuickSongFilter(quickSong, quickProgress, new Set([song.id]), "recent", testTime), true);
assert.equal(matchesQuickSongFilter(quickSong, quickProgress, new Set(), "due", testTime), true);
assert.equal(matchesQuickSongFilter(quickSong, quickProgress, new Set(), "ready", testTime), true);
assert.equal(matchesQuickSongFilter(quickSong, { ...quickProgress, sectionMastery: {} }, new Set(), "ready", testTime), false, "missing mastery never implies readiness");
assert.equal(matchesQuickSongFilter(quickSong, { ...quickProgress, sectionReviews: { missing: { sectionId: "missing", dueAt: "2026-01-01T00:00:00Z" } } }, new Set(), "due", testTime), false, "orphaned reviews are not due sections");

const vocabularyBase = { ...song, id: "vocabulary-base", title: "Vocabulary base", sections: [{ id: "vocabulary-base-verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "G"] }] }] };
const vocabularySong = { ...song, id: "vocabulary-step", title: "Vocabulary step", sections: [{ id: "vocabulary-verse", title: "Verse", blocks: [{ type: "chords", chords: ["C", "D", "Am"] }] }] };
const vocabulary = deriveChordVocabularyInsights([vocabularyBase, vocabularySong], ["C", "G"]);
assert.equal(vocabulary.coveragePercent, 50, "vocabulary insight reports familiar chord coverage across the library");
assert.ok(vocabulary.suggestions.some((item) => item.songId === vocabularySong.id && item.newChords.includes("D") && item.familiar.includes("C")), "vocabulary recommendation mixes known shapes and a small number of new chords");
assert.equal(assessSongVoicingCompatibility({ instrument: "guitar", tuningId: "standard" }, [{ frets: [-1, 0, 1, 2, 3, 0] }]).status, "verified", "standard guitar authored shapes are identified as compatible");
assert.equal(assessSongVoicingCompatibility({ instrument: "ukulele", tuningId: "ukulele" }, [{ frets: [-1, 0, 1, 2, 3, 0] }]).status, "reference-only", "unsupported instrument/tuning combinations are clearly marked as references");

const roundTripSong = {
  ...song,
  id: "round-trip-song",
  title: "Round Trip & Test",
  artist: "Writer <Example>",
  origin: "manual",
  rights: { status: "user-provided", evidence: "Created for a local test." },
  sections: [{ id: "verse", title: "Verse", blocks: [
    { type: "chords", chords: ["C", "G"] },
    { type: "lyrics", text: "Line one\nLine two" },
    { type: "tab", lines: ["e|--0--|", "B|--1--|", "G|--0--|", "D|--2--|", "A|--3--|", "E|--0--|"] },
  ] }],
  variations: [{ id: "round-trip-variation", name: "Standard", technique: "strumming", key: "C", timeSignature: "4/4", bpm: 90, tuningId: "standard", capo: 0, pattern: "D U", feel: "steady", instrument: "guitar" }],
};
const chordproReview = await reviewSongPresetRoundTrip(roundTripSong, "chordpro");
assert.equal(chordproReview.allowed, true);
assert.equal(chordproReview.faithful, true, "ChordPro round-trip retains title, artist, sections, chords, lyrics, and labeled tab lines");
assert.ok(chordproReview.warnings.some((warning) => warning.includes("Key, meter")), "round-trip review explains metadata omitted by text presets");
assert.ok((await reviewSongPresetRoundTrip(roundTripSong, "plain-tab")).faithful, "plain-text tab round-trip retains supported fields");
const musicXmlReview = await reviewSongPresetRoundTrip(roundTripSong, "musicxml", true);
assert.equal(musicXmlReview.faithful, true, "MusicXML round-trips the supported score and section fields");
assert.ok(musicXmlReview.text.includes("Round Trip &amp; Test") && musicXmlReview.text.includes("Writer &lt;Example&gt;"), "MusicXML metadata is XML-escaped");
const rightsBlocked = await reviewSongPresetRoundTrip({ ...roundTripSong, origin: "imported", rights: { status: "unknown" } }, "chordpro");
assert.equal(rightsBlocked.allowed, false, "unverified imported content cannot be exported as a preset");
const tabMismatch = auditSongArrangement({ ...roundTripSong, variations: [{ ...roundTripSong.variations[0], tuningId: "drop-d", tuningLabel: "Drop D" }] });
assert.ok(tabMismatch.some((issue) => issue.includes("do not match")), "arrangement audit flags labeled tab strings that conflict with the selected tuning");

const coverageSongs = [
  { ...roundTripSong, id: "coverage-one", key: "C", timeSignature: "4/4", variations: [{ ...roundTripSong.variations[0], key: "G", timeSignature: "4/4", instrument: "guitar", tuningId: "standard" }] },
  { ...roundTripSong, id: "coverage-two", key: "D", timeSignature: "3/4", variations: [{ ...roundTripSong.variations[0], key: "D", timeSignature: "3/4", technique: "fingerpicking", instrument: "ukulele", tuningId: "ukulele" }] },
];
const coverage = deriveRepertoireCoverage(coverageSongs);
assert.equal(coverage.songCount, 2, "coverage is based on the active catalogue size");
assert.equal(coverage.dimensions.keys.find((item) => item.label === "G").songs, 1, "alternate arrangement keys contribute to coverage without double-counting a song");
assert.equal(coverage.dimensions.meters.find((item) => item.label === "4/4").songs, 1, "a song appears once in each meter bucket even when multiple variations share it");
assert.ok(coverage.dimensions.instruments.some((item) => item.label === "ukulele"), "coverage shows alternate instrument arrangements");

const pickerSongs = [
  { ...roundTripSong, id: "picker-standard", title: "Standard setup", sections: roundTripSong.sections.slice(0, 2), variations: [{ ...roundTripSong.variations[0], id: "picker-standard-var", instrument: "guitar", tuningId: "standard" }] },
  { ...roundTripSong, id: "picker-drop-d", title: "Drop D setup", sections: roundTripSong.sections.slice(0, 2), variations: [{ ...roundTripSong.variations[0], id: "picker-drop-d-var", instrument: "guitar", tuningId: "drop-d" }] },
];
const quickPractice = recommendQuickPractice([], pickerSongs, { minutes: 5, instrument: "guitar", tuningId: "standard", focus: "balanced" }, Date.now());
assert.ok(quickPractice.picks.length > 0 && quickPractice.totalMinutes <= 5, "practice picker fills only the selected time budget");
assert.equal(quickPractice.picks[0].songId, "picker-standard", "practice picker prefers a matching current tuning when priorities are otherwise equal");

const collection = { id: "offline-collection", name: "Campfire", description: "A portable group", songIds: ["round-trip-song", "restricted-song"], createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString() };
const offlinePack = createOfflineLibraryPack(collection, [roundTripSong, { ...roundTripSong, id: "restricted-song", title: "Restricted", origin: "imported", sourceUrl: "https://example.org/restricted", rights: { status: "unknown" } }], new Date(0).toISOString());
const parsedPack = parseOfflineRehearsalPack(offlinePack);
assert.equal(parsedPack.library.name, "Campfire", "offline collection pack retains collection identity");
assert.deepEqual(parsedPack.setlist.entries.map((entry) => entry.songId), collection.songIds, "offline collection pack preserves song order and setlist membership");
assert.equal(parsedPack.songs.some((item) => item.id === "restricted-song"), false, "offline collection pack does not embed uncleared content");
assert.equal(parsedPack.sourceOnly[0].songId, "restricted-song", "uncleared imported material stays source-only in the pack");

const healthFindings = [{ songId: "health-song", title: "Health song", issues: ["No lyrics", "Unresolved chord"] }];
const unresolved = unresolvedLibraryHealth(healthFindings, [{ songId: "health-song", issue: "No lyrics", note: "Instrumental", acknowledgedAt: new Date().toISOString() }]);
assert.deepEqual(unresolved[0].issues, ["Unresolved chord"], "intentional acknowledged findings no longer appear as unresolved");

console.log("Song Library bulk-tag workflow and saved-view compatibility passed.");
