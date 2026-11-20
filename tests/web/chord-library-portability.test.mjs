import assert from "node:assert/strict";
import test from "node:test";
import { chordProgressionToMidi } from "../../lib/chordMidiExport.ts";
import { normalizeLocalInstrumentCharts, removeLocalInstrumentChart, saveLocalInstrumentChart } from "../../lib/chordInstrumentCatalog.ts";
import { exportChordCatalogPack, importChordCatalogPack } from "../../lib/chordLibraryNewTools.ts";
import { addChordTeacherAnnotation, annotationsForChartRevision, chordChartRevisionKey, normalizeChordTeacherAnnotations } from "../../lib/chordTeacherAnnotations.ts";

const guitarC = { name: "C", root: "C", quality: "major", qualityLabel: "Major", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null], tuning: ["E", "A", "D", "G", "B", "E"], capo: 0, instrument: "guitar" };
const mandolinG = { name: "G", root: "G", quality: "major", qualityLabel: "Major", frets: [0, 0, 2, 3], fingers: [null, null, 1, 2], tuning: ["G", "D", "A", "E"], capo: 0, instrument: "mandolin" };

test("instrument chart collection validates, deduplicates, and removes bounded native shapes", () => {
  const saved = saveLocalInstrumentChart([], "mandolin", mandolinG, "2026-11-19T12:00:00.000Z");
  assert.equal(saved.length, 1);
  assert.equal(saved[0].entry.instrument, "mandolin");
  assert.equal(saved[0].entry.frets.length, 4);
  assert.equal(saved[0].reviewStatus, "unreviewed");
  assert.equal(saveLocalInstrumentChart(saved, "mandolin", mandolinG).length, 1, "re-saving the same shape replaces its local record");
  assert.notEqual(saveLocalInstrumentChart([], "mandolin", { ...mandolinG, fingers: [1, 2, 3, 4] })[0].id, saved[0].id, "different recommended fingering variants retain separate identities");
  assert.doesNotThrow(() => saveLocalInstrumentChart([], "mandolin", mandolinG, "not-a-date"), "invalid imported timestamps are normalized safely");
  assert.equal(normalizeLocalInstrumentCharts([{ ...saved[0], instrument: "unknown" }]).length, 0);
  assert.equal(removeLocalInstrumentChart(saved, saved[0].id).length, 0);
  assert.equal(saveLocalInstrumentChart([], "banjo", { ...mandolinG, frets: [0, 0, 2, 3] }).length, 0, "wrong native string count is rejected");
});

test("portable chart packs retain instrument identity and reject unsupported instruments", () => {
  const pack = exportChordCatalogPack([mandolinG], "2026-11-19T12:00:00.000Z");
  assert.equal(importChordCatalogPack(pack).pack?.entries[0].instrument, "mandolin");
  const invalid = { ...pack, entries: [{ ...pack.entries[0], instrument: "harp" }] };
  assert.equal(importChordCatalogPack(invalid).rejectedEntries, 1);
});

test("teacher feedback is revision-anchored, bounded, and filters unsafe media links", () => {
  const chart = { id: "c-major-open", root: "C", quality: "major", chord: { frets: guitarC.frets, fingers: guitarC.fingers } };
  const revision = chordChartRevisionKey(chart);
  const note = { chartId: chart.id, revision, author: "Teacher", body: "Move finger 1 close to the fret wire.", string: 2, fret: 1, referenceUrl: "javascript:alert(1)", referenceTime: "1:24" };
  const first = addChordTeacherAnnotation([], note, "2026-11-19T12:00:00.000Z");
  assert.equal(annotationsForChartRevision(first, chart.id, revision).length, 1);
  assert.equal(first[0].referenceUrl, undefined, "unsafe protocols are dropped");
  assert.equal(first[0].string, 2);
  const changedShape = { ...chart, chord: { ...chart.chord, frets: [...chart.chord.frets.slice(0, -1), 3] } };
  assert.notEqual(chordChartRevisionKey(changedShape), revision, "a different fingering gets a distinct feedback anchor");
  assert.equal(annotationsForChartRevision(first, chart.id, chordChartRevisionKey(changedShape)).length, 0);
  assert.equal(normalizeChordTeacherAnnotations([{ ...first[0], fret: 99 }])[0].fret, undefined, "out-of-range fret pins are removed");
});

test("progression export writes a bounded MIDI file with tempo and selected voicing notes", () => {
  const midi = chordProgressionToMidi([guitarC, mandolinG], { bpm: 112, pattern: "eighth-strums", title: "Practice set" });
  assert.equal(String.fromCharCode(...midi.slice(0, 4)), "MThd");
  assert.deepEqual([...midi.slice(8, 14)], [0, 0, 0, 1, 1, 224], "one format-0 track uses 480 ticks per quarter note");
  assert.equal(String.fromCharCode(...midi.slice(14, 18)), "MTrk");
  assert.ok([...midi].includes(0xff) && [...midi].includes(0x51), "tempo metadata is embedded in the track");
  const timeSignatureIndex = [...midi].findIndex((value, index) => value === 0xff && midi[index + 1] === 0x58);
  assert.deepEqual([...midi.slice(timeSignatureIndex + 3, timeSignatureIndex + 7)], [4, 2, 24, 8], "four quarter-note beats export as 4/4");
  assert.ok([...midi].includes(0x90) && [...midi].includes(0x80), "chord notes have matching on/off events");
  assert.deepEqual([...midi.slice(-3)], [0xff, 0x2f, 0x00], "track ends with a valid end-of-track event");
  assert.throws(() => chordProgressionToMidi([{ ...mandolinG, instrument: "guitar" }]), /No playable chart entries/);
});
