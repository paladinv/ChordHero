import assert from "node:assert/strict";
import { parseChordChartMusicXml, serializeChordChartMusicXml } from "../../lib/chordChartMusicXml.ts";

const chart = {
  version: 7,
  id: "saved-1",
  name: "Morning & Evening",
  selectedIds: ["c-open", "g-open"],
  annotations: { student: "Sam", dueDate: "2026-11-25", notes: "Keep the verse soft." },
  arrangement: {
    songId: "local-song", songTitle: "Morning & Evening", key: "C",
    sections: [{ id: "verse", title: "Verse", meter: "6/8", bpm: 90, repeats: 2, chords: ["C", "G7"], beatDurations: [6, 3], lyrics: "Walk in the morning", occurrenceLyrics: [{ before: "Walk in", after: "the morning", syllables: ["Walk", "in"] }, { before: "the", after: "morning", syllables: ["the", "morn", "ing"] }] }],
    progression: [{ role: "I", played: "C", sounded: "C" }, { role: "V", played: "G7", sounded: "G7" }],
  },
  timingAnchors: [{ sectionId: "verse", bar: 1, occurrence: 1, audioSeconds: 0 }],
  occurrenceRhythm: [{ sectionId: "verse", bar: 1, occurrence: 1, actions: ["down", "up"] }],
  intentionalHarmonyKeys: ["verse:1"],
  instrumentParts: [{ id: "uke-rhythm", name: "Rhythm uke", instrument: "ukulele", tuning: ["G", "C", "E", "A"], capo: 1, section: "Verse", chords: "C G7 Am F" }],
};

const xml = serializeChordChartMusicXml({
  chart,
  title: "Morning & Evening",
  key: "C",
  sections: [{ title: "Verse", meter: "6/8", bpm: 90, repeats: 2, lyrics: "Walk in the morning", occurrences: [{ chord: "C", beats: 6, lyricBefore: "Walk in the morning" }, { chord: "G7", beats: 3 }] }],
});
assert.match(xml, /<score-partwise version="4.0">/);
assert.match(xml, /<work-title>Morning &amp; Evening<\/work-title>/);
assert.match(xml, /<root-step>G<\/root-step>/);
assert.match(xml, /<kind text="G7">dominant<\/kind>/);
assert.match(xml, /<key><fifths>0<\/fifths><mode>major<\/mode><\/key>/);
assert.match(xml, /<rehearsal>Verse<\/rehearsal>/);
assert.match(xml, /<text>Walk in the morning<\/text>/);
const parsedOwn = parseChordChartMusicXml(xml);
assert.deepEqual(parsedOwn.embeddedChart, chart, "the application extension restores all saved chart fields exactly");
assert.deepEqual(parsedOwn.symbols, ["C", "G7"]);
assert.equal(parsedOwn.sections[0].meter, "6/8");
assert.deepEqual(parsedOwn.sections[0].occurrences.map((item) => item.beats), [6, 3]);

const sharpMinor = serializeChordChartMusicXml({ chart: {}, title: "Sharp minor", key: "F#m", symbols: ["F#m", "C#7"] });
assert.match(sharpMinor, /<key><fifths>3<\/fifths><mode>minor<\/mode><\/key>/);
assert.equal(parseChordChartMusicXml(sharpMinor).key, "F#m");

const ordinary = `<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>External</work-title></work><part-list/><part id="P1"><measure number="1"><attributes><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><direction-type><rehearsal>Chorus</rehearsal></direction-type></direction><harmony><root><root-step>A</root-step></root><kind>minor</kind></harmony><harmony><root><root-step>D</root-step><root-alter>1</root-alter></root><kind text="D#7">dominant</kind></harmony></measure></part></score-partwise>`;
const parsedExternal = parseChordChartMusicXml(ordinary);
assert.equal(parsedExternal.title, "External");
assert.deepEqual(parsedExternal.symbols, ["Am", "D#7"]);
assert.equal(parsedExternal.sections[0].title, "Chorus");
assert.equal(parsedExternal.key, "C", "missing key metadata uses a neutral default");
assert.equal(parseChordChartMusicXml("not xml").symbols.length, 0);

console.log("Chord chart MusicXML: readable harmony and complete app round-trip passed.");
