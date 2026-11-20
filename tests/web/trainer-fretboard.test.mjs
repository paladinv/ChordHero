import assert from "node:assert/strict";
import { trainerFretboardMidi, trainerFretboardNote, trainerInterval, trainerIntervalChoices, trainerNoteFrequency, trainerNoteMidi } from "../../lib/trainerFretboard.ts";

assert.equal(trainerNoteMidi("E2"), 40);
assert.equal(trainerNoteMidi("F♯3"), 54);
assert.equal(trainerNoteMidi("Bb4"), 70);
assert.equal(trainerNoteMidi("Cb2"), 35);
assert.equal(trainerNoteMidi("B#2"), 48);
assert.equal(trainerNoteMidi("H2"), null);
assert.equal(trainerFretboardNote("standard", "", 0, 0), "E");
assert.equal(trainerFretboardNote("standard", "", 0, 3), "G");
assert.equal(trainerFretboardNote("standard", "", 0, 1, 2), "G");
assert.equal(trainerFretboardNote("dropD", "", 0, 0), "D");
assert.equal(trainerFretboardNote("custom", "D A D G A D", 0, 0), "D");
assert.equal(trainerFretboardMidi("standard", "", 0, 0), 40);
assert.equal(trainerFretboardMidi("standard", "", 0, 3, 2), 45);
assert.equal(trainerFretboardNote("standard", "", -1, 0), null);
assert.equal(trainerFretboardNote("standard", "", 0, 13, 12), null);
assert.equal(trainerNoteFrequency(69), 440);
assert.equal(trainerNoteFrequency(132), null);
assert.equal(trainerInterval(7)?.name, "Perfect fifth");
assert.equal(trainerInterval(0), null);
assert.equal(trainerIntervalChoices(trainerInterval(3), () => 0.5).length, 4);

console.log("Trainer fretboard and interval helpers passed.");
