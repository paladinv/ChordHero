import assert from "node:assert/strict";
import test from "node:test";
import { deserializeArrangement, expandArrangementSequence, filterArrangementByBarRange, normalizeArrangement, paginateArrangementItems, serializeArrangement, tempoPulsesPerBar } from "../../lib/chordChartArrangement.ts";
import { rehearsalDelayMs } from "../../lib/chordChartImprovements.ts";
import { normalizeCustomChordFormulas, removeCustomChordFormula, upsertCustomChordFormula } from "../../lib/chordChartCustomFormulas.ts";
import { buildChordChartPdf } from "../../lib/chordChartPdf.ts";
import { parseChordProDocument } from "../../lib/chordChartWorkflow.ts";

test("tempo units and per-occurrence tempo/fermata are reflected in elapsed time", () => {
  const sequence = expandArrangementSequence({ sections: [{ title: "6/8", meter: "6/8", bpm: 120, tempoUnit: "eighth", occurrences: [
    { chord: "C", beats: 6 }, { chord: "G", beats: 6, tempoBpm: 60, fermataQuarterBeats: 1.5 },
  ] }] });
  assert.equal(sequence[0].endMs, 3000, "six eighth pulses at eighth-note BPM 120 take three seconds");
  assert.equal(sequence[1].bpm, 60, "bar/occurrence override is used for the map");
  assert.equal(sequence[1].endMs - sequence[1].startMs, 9000, "six eighths plus a 1.5-quarter fermata at 60 eighth BPM take nine seconds");
  assert.equal(rehearsalDelayMs(3, 120, "dotted-quarter"), 1000);
  assert.equal(tempoPulsesPerBar("6/8", "quarter"), 3);
  assert.equal(tempoPulsesPerBar("6/8", "eighth"), 6);
  assert.equal(tempoPulsesPerBar("6/8", "dotted-quarter"), 2);
});

test("lyric lanes, occurrence maps, pickup, and print breaks survive arrangement round-trip", () => {
  const source = { songId: "local", songTitle: "Song", key: "C", sections: [{ id: "verse", title: "Verse", meter: "6/8", bpm: 90, tempoUnit: "dotted-quarter", pickupBeats: 2, manualPageBreakBefore: true, occurrences: [{ chord: "C", beats: 6, tempoBpm: 72, fermataQuarterBeats: 1.5, lyricLanes: { lead: "lead words", harmony: "ooh", backing: "response" } }] }] };
  const normalized = normalizeArrangement(source);
  const event = expandArrangementSequence(normalized)[0];
  assert.equal(event.tempoUnit, "dotted-quarter");
  assert.equal(event.pickupBeats, 2);
  assert.equal(event.manualPageBreakBefore, true);
  assert.deepEqual(event.lyricLanes, { lead: "lead words", harmony: "ooh", backing: "response" });
  assert.deepEqual(deserializeArrangement(serializeArrangement(normalized)), normalized);
});

test("bar-range loops are inclusive and manual page breaks split without exceeding page size", () => {
  const sequence = expandArrangementSequence({ sections: [{ title: "A", meter: "4/4", bpm: 80, occurrences: [
    { chord: "C", beats: 4 }, { chord: "F", beats: 4 }, { chord: "G", beats: 4 },
  ] }] });
  assert.deepEqual(filterArrangementByBarRange(sequence, 2, 2).map((event) => event.chord), ["F"]);
  const pages = paginateArrangementItems([{ id: 1 }, { id: 2 }, { id: 3, manualPageBreakBefore: true }, { id: 4 }, { id: 5 }], 3);
  assert.deepEqual(pages.map((page) => page.map((item) => item.id)), [[1, 2], [3, 4, 5]]);
});

test("ChordPro semantic directives retain section, meter, tempo, capo, comments, and lyrics", () => {
  const doc = parseChordProDocument("{title: Demo}\n{key: D}\n{time: 6/8}\n{tempo: 92}\n{capo: 2}\n{repeat: 3}\n{start_of_verse}\n[C]hello world\n{comment: Hold for the singer}\n{end_of_verse}\n{start_of_chorus}\n[G]back again", "4/4");
  assert.deepEqual([doc.title, doc.key, doc.meter, doc.tempo, doc.capo], ["Demo", "D", "6/8", 92, 2]);
  assert.equal(doc.lines.find((line) => line.occurrences.length)?.section, "Verse");
  assert.equal(doc.lines.find((line) => line.comment)?.comment, "Hold for the singer");
  assert.equal(doc.lines.find((line) => line.occurrences.some((item) => item.symbol === "C"))?.repeats, 3);
  assert.equal(doc.lines.find((line) => line.occurrences.at(-1)?.symbol === "G")?.section, "Chorus");
  const roundTrip = parseChordProDocument("{start_of_chorus: Chorus}\n[G]back again\n{comment: Harmony: ooh}\n{end_of_chorus}");
  assert.equal(roundTrip.lines.find((line) => line.occurrences.length)?.lyricLanes?.harmony, "ooh");
});

test("custom formulas stay bounded and can be saved, loaded, removed", () => {
  const first = upsertCustomChordFormula([], { id: "altered", name: "Altered", root: "C", tokens: "1 3 b5 b7" });
  const replaced = upsertCustomChordFormula(first, { id: "altered", name: "Updated", root: "D", tokens: "1 3 5 b7" });
  assert.equal(replaced.length, 1);
  assert.equal(replaced[0].root, "D");
  assert.equal(normalizeCustomChordFormulas([...replaced, { id: "bad", name: "Bad", root: "C", tokens: "1 2 2" }]).length, 1);
  assert.deepEqual(removeCustomChordFormula(replaced, "altered"), []);
});

test("direct PDF export is a bounded multi-page vector PDF with valid cross-reference offsets", () => {
  const bytes = buildChordChartPdf({ title: "Practice chart", subtitle: "Standard tuning", cards: Array.from({ length: 5 }, (_, index) => ({ name: `Chord ${index + 1}`, detail: "open shape", tones: "C E G", frets: [-1, 3, 2, 0, 1, 0], baseFret: 1 })) });
  const pdf = new TextDecoder().decode(bytes);
  assert.ok(pdf.startsWith("%PDF-1.4\n"));
  assert.match(pdf, /\/Count 2/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
  assert.match(pdf, /Chord 5/);
  assert.ok(bytes.length < 100_000);
  const a4 = new TextDecoder().decode(buildChordChartPdf({ title: "Compact", cards: Array.from({ length: 7 }, (_, index) => ({ name: `Card ${index}`, frets: [0, 1, 2, 3] })), paperSize: "a4", columns: 3, compact: true, margin: "narrow" }));
  assert.match(a4, /\/MediaBox \[0 0 595 842\]/);
  assert.match(a4, /\/Count 1/);
});
