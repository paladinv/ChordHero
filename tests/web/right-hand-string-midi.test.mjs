import assert from "node:assert/strict";
import { rightHandStringMidiHit } from "../../lib/rightHandStringMidi.ts";

const mapping = { 6: 1, 5: 2, 4: 3, 3: 4, 2: 5, 1: 6 };
assert.deepEqual(rightHandStringMidiHit(1, 40, mapping, [6, 5], true), { channel: 1, note: 40, string: 6, matchesTarget: true });
assert.deepEqual(rightHandStringMidiHit(2, 45, mapping, [6], true), { channel: 2, note: 45, string: 5, matchesTarget: false });
assert.equal(rightHandStringMidiHit(9, 60, mapping, [1], false)?.matchesTarget, null, "outside a running round, show MIDI routing without scoring it");
assert.equal(rightHandStringMidiHit(0, 60, mapping, [1], true), null);
assert.equal(rightHandStringMidiHit(1, 200, mapping, [1], true), null);
assert.equal(rightHandStringMidiHit(3, 60, {}, [1], true)?.string, null, "never infer a string when the channel is unmapped");
console.log("Per-string MIDI mapping checks passed.");
