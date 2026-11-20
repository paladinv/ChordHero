import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, filename);
const { createManualSong, serializeSongPreset } = require("../../lib/songLibrary.ts");
const { reviewSongPresetRoundTrip } = require("../../lib/songLibraryExportReview.ts");
const { parseSongMusicXML, serializeSongMusicXML } = require("../../lib/songLibraryMusicXML.ts");
const { exportSongCalendar, parseSongCalendar } = require("../../lib/songLibraryCalendar.ts");
const { reviewRehearsalPackPortability, parseOfflineRehearsalPack } = require("../../lib/songLibraryOffline.ts");
const { detectChordFromSpectrum, sameChordQuality } = require("../../lib/songLibraryChordDetection.ts");

const song = createManualSong({ title: "Practice & Play", artist: "Traditional", key: "G", timeSignature: "3/4", bpm: 72, chords: ["G", "C"], lyrics: "A little song" });
song.rights = { status: "licensed", evidence: "Test fixture licensed for format verification." };
song.license = "Licensed test fixture";
song.sections = [{ id: "verse-1", title: "Verse & refrain", kind: "verse", blocks: [{ type: "lyrics", text: "Line one, line two" }, { type: "chords", chords: ["G", "C"] }, { type: "tab", lines: ["e|--3--"] }] }];
song.lyricSheets = [{ id: "verse-es", name: "Spanish", kind: "sing-along", languageCode: "es-MX", transliteration: true, sections: [{ ...song.sections[0], title: "Verso", blocks: [{ type: "lyrics", text: "Una línea" }] }] }];
song.composition = {
  version: 1, key: "G", bpm: 72, timeSignature: "3/4", subdivision: 4,
  tracks: [{ id: "guitar", name: "Acoustic guitar", instrument: "guitar", tuning: [40, 45, 50, 55, 59, 64], tuningLabel: "Standard", capo: 2 }],
  sections: [{ id: "verse-1", title: "Verse & refrain", kind: "verse", repeats: 1, timeSignature: "3/4", lyrics: "Line one", measuresByTrack: { guitar: [{ id: "bar-1", beats: 3, events: [{ id: "note-a", kind: "note", midiPitches: [67, 71], startBeat: 0, durationBeats: 1, string: 1, fret: 3, lyric: "Line" }, { id: "chord-a", kind: "chord", chord: "G", startBeat: 1, durationBeats: 2 }] }] } }],
};

const xml = serializeSongMusicXML(song);
assert.match(xml, /<score-partwise version="4\.0">/);
assert.match(xml, /<harmony>/);
assert.match(xml, /<staff-tuning/);
assert.match(xml, /<transpose><chromatic>2<\/chromatic><\/transpose>/);
const parsed = parseSongMusicXML(xml);
assert.equal(parsed.title, song.title);
assert.equal(parsed.artist, song.artist);
assert.equal(parsed.composition.key, "G");
assert.equal(parsed.composition.timeSignature, "3/4");
assert.equal(parsed.composition.bpm, 72);
assert.equal(parsed.composition.tracks[0].capo, 2);
assert.equal(parsed.composition.sections[0].measuresByTrack.guitar[0].events.find((event) => event.id === "note-a").midiPitches.length, 2);
assert.equal(parsed.sections[0].blocks.find((block) => block.type === "lyrics").text, "Line one, line two");
assert.equal(parsed.lyricSheets[0].languageCode, "es-MX");
assert.equal((await reviewSongPresetRoundTrip(song, "musicxml", true)).faithful, true);
assert.throws(() => serializeSongPreset(song, "musicxml", false), /requires confirmation/);
assert.throws(() => parseSongMusicXML(xml.replace("<score-partwise", "<!DOCTYPE score-partwise [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><score-partwise")), /external entities/);
assert.throws(() => parseSongMusicXML("<score-timewise/>"), /score-partwise/);
assert.throws(() => parseSongMusicXML(" ".repeat(5 * 1024 * 1024 + 1)), /5 MB/);

const calendarNote = "Bring capo\ncheck tuning — " + "listen ".repeat(10);
const calendar = exportSongCalendar([{ id: "gig-1", externalUid: "external@example.test", kind: "gig", date: "2026-12-05T18:30:00.000Z", title: "Café, encore; finale", note: calendarNote }], new Date("2026-11-17T00:00:00.000Z"));
assert.match(calendar, /BEGIN:VCALENDAR/);
assert.match(calendar, /\r\n /);
const events = parseSongCalendar(calendar);
assert.equal(events[0].externalUid, "external@example.test");
assert.equal(events[0].kind, "gig");
assert.equal(events[0].title, "Café, encore; finale");
assert.equal(events[0].note, calendarNote);
assert.throws(() => parseSongCalendar("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20260231T100000Z\r\nSUMMARY:Bad date\r\nEND:VEVENT\r\nEND:VCALENDAR"), /No valid dated events/);
assert.throws(() => parseSongCalendar("x".repeat(2 * 1024 * 1024 + 1)), /2 MB/);

const golden = JSON.parse(readFileSync(new URL("../../shared/content/v1/song-library-advanced-portability.json", import.meta.url), "utf8"));
const webPack = parseOfflineRehearsalPack(golden);
const portability = reviewRehearsalPackPortability(webPack);
assert.deepEqual(portability.targets.map((target) => target.platform), ["web", "iOS", "Android"]);
assert.equal(portability.targets[0].status, "full-pack");
assert.equal(portability.targets[1].status, "core-data");
assert.equal(portability.targets[2].status, "core-data");
assert(portability.targets[1].omitted.includes("alternate language/transliteration lyric sheets"));
assert(portability.targets[2].omitted.includes("MusicXML-style composition events"));
assert.equal(webPack.songs[0].lyricSheets[0].languageCode, "es");

const fftSize = 4096;
const spectrum = new Float32Array(fftSize / 2).fill(-120);
for (const midi of [60, 64, 67]) {
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  for (const [harmonic, db] of [[1, -16], [2, -30], [3, -36]]) {
    const bin = Math.round(frequency * harmonic * fftSize / 44100);
    spectrum[bin] = db;
  }
}
const chord = detectChordFromSpectrum(spectrum, 44100, fftSize);
assert(chord && chord.confidence > 0);
assert(sameChordQuality("F♯", "Gb"));
assert(!sameChordQuality("C", "Cm"));

console.log("MusicXML, calendar exchange, live chord analysis, and cross-platform portability checks passed.");
