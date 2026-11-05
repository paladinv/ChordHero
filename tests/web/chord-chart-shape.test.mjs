import assert from "node:assert/strict";
import test from "node:test";
import { chordQualityPitchClasses, filterVoicingsByBass, filterVoicingsByTopNote, identifyChordShape, parseCompactFretPattern, soundingShapeBassPitchClass, soundingShapePitchClasses, soundingShapeTopPitchClass, spellChordName } from "../../lib/chordChartShape.ts";
import { normalizeNoteSpelling, spellPitchClass } from "../../lib/noteSpelling.ts";

const item = (id, root, quality, name = root) => ({ id, root, quality, qualityLabel: quality, inversion: "standard", position: "Open shape", chord: { name, frets: [] }, difficultyTags: [], summary: "", recommendedVariant: "", alternateFingerings: [], functionContexts: [], mutingNotes: [], avoidStrings: [], nearbyAlternatives: [], practiceFocus: "" });

test("shape identity recognizes a capo-transposed open C shape", () => {
  const c = item("c", "C", "major");
  const report = identifyChordShape([-1, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], 2, [c]);
  assert.equal(report.matches[0].entry.id, "c");
  assert.deepEqual(report.actualNotes, ["D", "F#", "A"]);
  assert.equal(report.bass, "D");
  assert.match(report.message, /root position/i);
});

test("shape identity reports an inversion bass and uncertainty when candidates tie", () => {
  const c = item("c", "C", "major", "C/G");
  const cAlt = item("c-alt", "C", "major", "C alternate");
  const report = identifyChordShape([3, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], 0, [c, cAlt]);
  assert.equal(report.bass, "G");
  assert.equal(report.matches[0].bassRole, "fifth");
  assert.equal(report.uncertain, true);
});

test("sounding pitch helpers respect tuning and capo", () => {
  assert.deepEqual(soundingShapePitchClasses([0, 0, 0, 0, 0, 0], ["D", "A", "D", "G", "B", "E"], 2), [4, 11, 9, 1, 6]);
  assert.deepEqual(chordQualityPitchClasses("C", "major", 2), [2, 6, 9]);
});

test("spelling preference keeps key-aware default and can show both spellings", () => {
  assert.equal(spellChordName("A#", "F", "key-aware"), "Bb");
  assert.equal(spellChordName("Bb", "C", "sharp"), "A#");
  assert.equal(spellChordName("A#/C#", "C", "both"), "A#/C# (Bb/Db)");
});

test("note display preferences preserve German and fixed-Do enharmonic labels", () => {
  assert.equal(spellPitchClass(11, "german"), "H");
  assert.equal(spellPitchClass(10, "german"), "B");
  assert.equal(spellPitchClass(1, "german"), "Cis");
  assert.equal(spellPitchClass(0, "fixed-do"), "Do");
  assert.equal(spellPitchClass(1, "fixed-do"), "Di");
  assert.equal(spellPitchClass(11, "fixed-do"), "Ti");
  assert.equal(normalizeNoteSpelling("not-a-setting"), "current");
});

test("bass helper follows capo and returns only matching local voicings", () => {
  const c = { id: "c", chord: { frets: [-1, 3, 2, 0, 1, 0] } };
  const g = { id: "g", chord: { frets: [3, 2, 0, 0, 0, 3] } };
  assert.equal(soundingShapeBassPitchClass(c.chord.frets, ["E", "A", "D", "G", "B", "E"], 2), 2);
  assert.equal(soundingShapeBassPitchClass([0, 0, 0, 0, 0, 0], ["D", "A", "D", "G", "B", "E"], 0), 2, "the lowest string follows Drop D tuning");
  assert.deepEqual(filterVoicingsByBass([c, g], "D", ["E", "A", "D", "G", "B", "E"], 2).map((entry) => entry.id), ["c"]);
});

test("top-note helper selects the highest sounding pitch across tuning and capo", () => {
  const c = { id: "c", chord: { frets: [-1, 3, 2, 0, 1, 0] } };
  const g = { id: "g", chord: { frets: [3, 2, 0, 0, 0, 3] } };
  assert.equal(soundingShapeTopPitchClass(c.chord.frets, ["E", "A", "D", "G", "B", "E"]), 4);
  assert.equal(soundingShapeTopPitchClass(c.chord.frets, ["E", "A", "D", "G", "B", "E"], 2), 6);
  assert.equal(soundingShapeTopPitchClass([0, 0, 0, 0, 0, 0], ["D", "A", "D", "G", "B", "E"]), 4, "highest voice follows the actual highest MIDI pitch, not first/last active array index");
  assert.deepEqual(filterVoicingsByTopNote([c, g], "E", ["E", "A", "D", "G", "B", "E"]).map((entry) => entry.id), ["c"]);
  assert.deepEqual(filterVoicingsByTopNote([c, g], "F#", ["E", "A", "D", "G", "B", "E"], 2).map((entry) => entry.id), ["c"]);
  assert.deepEqual(filterVoicingsByTopNote([c], "H", ["E", "A", "D", "G", "B", "E"]), [], "unsupported note spellings fail closed");
});

test("compact fret parser validates exact strings and rejects malformed tokens", () => {
  assert.deepEqual(parseCompactFretPattern("x32010").frets, [-1, 3, 2, 0, 1, 0]);
  assert.deepEqual(parseCompactFretPattern("X,3,2,0,1,0").frets, [-1, 3, 2, 0, 1, 0]);
  assert.deepEqual(parseCompactFretPattern("x|3|2|0|1|0").frets, [-1, 3, 2, 0, 1, 0]);
  assert.equal(parseCompactFretPattern("x3201").valid, false);
  assert.equal(parseCompactFretPattern("x32z10").valid, false);
  assert.equal(parseCompactFretPattern("x3201-10").valid, false);
});

