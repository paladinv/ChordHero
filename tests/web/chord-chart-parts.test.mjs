import assert from "node:assert/strict";
import { MAX_SAVED_INSTRUMENT_PARTS, normalizeSavedInstrumentParts } from "../../lib/chordChartParts.ts";

const normalized = normalizeSavedInstrumentParts([
  { id: "ukulele-rhythm", name: "Rhythm uke", instrument: "ukulele", tuning: ["g", "C", "E", "A"], capo: 3, section: "Verse", chords: "C G7 Am F" },
  { id: "seven-string", name: "Low part", instrument: "seven-string", tuning: ["B", "E", "A", "D", "G", "B", "E"], capo: 99, section: "Bridge", chords: "Em7" },
  { id: "bad", instrument: "guitar", tuning: ["E", "A", "D", "G", "B", "H"], chords: "C" },
]);

assert.equal(normalized.length, 2);
assert.deepEqual(normalized[0].tuning, ["G", "C", "E", "A"]);
assert.equal(normalized[0].capo, 3);
assert.equal(normalized[1].capo, 24);
assert.equal(normalized[0].chords, "C G7 Am F");
assert.equal(normalizeSavedInstrumentParts(Array.from({ length: 10 }, (_, index) => ({
  id: `part-${index}`, instrument: "guitar", tuning: ["E", "A", "D", "G", "B", "E"], chords: "",
}))).length, MAX_SAVED_INSTRUMENT_PARTS);
assert.deepEqual(normalizeSavedInstrumentParts({ parts: [] }), []);

console.log("Chord chart saved parts: instrument, tuning, capo, progression, and bounds passed.");
