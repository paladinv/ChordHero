import assert from "node:assert/strict";
import { chordOcrTextToChordPro } from "../../lib/chordChartScan.ts";

const result = chordOcrTextToChordPro("VERSE\nC   G   Am  F\nA bright morning\nD/F#");
assert.equal(result.chordCount, 5);
assert.equal(result.text, "VERSE\n[C] [G] [Am] [F]\nA bright morning\n[D/F#]");
assert.deepEqual(chordOcrTextToChordPro("A long line of lyrics").chordCount, 0);
assert.ok(chordOcrTextToChordPro("C G Am".repeat(10000)).text.length <= 40000);

console.log("Chord chart scan text: conservative, bounded OCR conversion passed.");
