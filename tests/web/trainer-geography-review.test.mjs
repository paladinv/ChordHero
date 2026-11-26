import assert from "node:assert/strict";
import { dueTrainerGeographyReviews, normalizeTrainerGeographyReviews, recordTrainerGeographyReview, trainerGeographyToday } from "../../lib/trainerGeographyReview.ts";

const item = { mode: "note", tuningId: "standard", customTuning: "", capo: 0, stringIndex: 2, relativeFret: 5, answer: "G" };
const start = new Date(2026, 0, 10, 13);
let queue = recordTrainerGeographyReview([], item, false, start);
assert.equal(queue.length, 1);
assert.equal(queue[0].due, "2026-01-11");
assert.equal(queue[0].lastResult, "missed");
assert.equal(dueTrainerGeographyReviews(queue, "2026-01-10").length, 0);
assert.equal(dueTrainerGeographyReviews(queue, "2026-01-11").length, 1);

queue = recordTrainerGeographyReview(queue, item, true, new Date(2026, 0, 11));
assert.equal(queue[0].streak, 1);
assert.equal(queue[0].intervalDays, 1);
assert.equal(queue[0].due, "2026-01-12");
queue = recordTrainerGeographyReview(queue, item, true, new Date(2026, 0, 12));
assert.equal(queue[0].streak, 2);
assert.equal(queue[0].intervalDays, 3);
assert.equal(queue[0].due, "2026-01-15");
queue = recordTrainerGeographyReview(queue, { ...item, mode: "interval", answer: 7, intervalSemitones: 7 }, false, new Date(2026, 0, 12));
assert.equal(queue.length, 2);
assert.equal(queue[1].mode, "interval");
assert.equal(queue[1].due, "2026-01-13");
assert.equal(normalizeTrainerGeographyReviews(queue).length, 2);
assert.equal(normalizeTrainerGeographyReviews([{ ...queue[0], capo: 99 }, null, { ...queue[1], intervalSemitones: 20 }]).length, 0);
assert.equal(trainerGeographyToday(new Date(2026, 0, 10)), "2026-01-10");

console.log("Trainer geography spaced-review checks passed");
