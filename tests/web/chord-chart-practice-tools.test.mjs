import assert from 'node:assert/strict';
import { compareFretPositions, findExactPlayableShapeDuplicates, findRehearsalCheckpointIndex, mergeSelectedCardAnnotations, normalizeChartPracticeGoals, normalizeRehearsalCheckpoint, recordChartPracticeGoalOutcome, recordTempoLadderOutcome, removeDuplicateShapeIds, summarizePracticeSkillDimensions } from '../../lib/chordChartPracticeTools.ts';
import { normalizeSpacedReviewSchedule, recordSpacedReviewOutcome, selectDueSpacedReviews } from '../../lib/chordChartSpacedReview.ts';

const state = { bpm: 80, cleanStreak: 0, cleanTarget: 2, step: 5, minimum: 40, maximum: 100 };
assert.deepEqual(recordTempoLadderOutcome(state, true), { ...state, cleanStreak: 1 });
assert.deepEqual(recordTempoLadderOutcome({ ...state, cleanStreak: 1 }, true), { ...state, bpm: 85, cleanStreak: 0 });
assert.deepEqual(recordTempoLadderOutcome({ ...state, bpm: 40 }, false), { ...state, bpm: 40, cleanStreak: 0 });
assert.equal(recordTempoLadderOutcome({ ...state, bpm: 99, cleanStreak: 1 }, true).bpm, 100);
assert.equal(recordTempoLadderOutcome({ ...state, bpm: 200, cleanStreak: 1, maximum: 240 }, true).bpm, 205);

const dimensions = summarizePracticeSkillDimensions(
  [{ reps: 4, hits: 3, misses: 1 }],
  [{ outcome: 'clean', durationMs: 800 }, { outcome: 'missed', durationMs: 1200 }, { outcome: 'clean' }],
  [3, 5],
);
assert.equal(dimensions.explicitHitRatePercent, 75);
assert.equal(dimensions.transitionAverageMs, 1000);
assert.equal(dimensions.comfortAverage, 4);
assert.equal(dimensions.rhythmTimingMeasured, false);
assert.equal(dimensions.cleanFrettingMeasured, false);
assert.equal(summarizePracticeSkillDimensions([], [], []).explicitHitRatePercent, null);

const duplicates = findExactPlayableShapeDuplicates([
  { id: 'c', chord: { name: 'C', frets: [-1, 3, 2, 0, 1, 0] } },
  { id: 'am7', chord: { name: 'Am7/C?', frets: [-1, 3, 2, 0, 1, 0] } },
  { id: 'g', chord: { name: 'G', frets: [3, 2, 0, 0, 0, 3] } },
]);
assert.equal(duplicates.length, 1);
assert.equal(duplicates[0].keeperId, 'c');
assert.deepEqual(duplicates[0].entries.map((item) => item.id), ['c', 'am7']);
assert.deepEqual(removeDuplicateShapeIds(['c', 'am7', 'g'], duplicates), ['c', 'g']);

const annotations = {
  c: { pivot: 'keep pivot', troublesome: '', substitute: '' },
  g: { pivot: '', troublesome: 'old string note', substitute: '' },
};
assert.deepEqual(mergeSelectedCardAnnotations(annotations, ['c', 'g'], { pivot: 'shared pivot', troublesome: 'B string', substitute: '' }), {
  c: { pivot: 'keep pivot', troublesome: 'B string', substitute: '' },
  g: { pivot: 'shared pivot', troublesome: 'old string note', substitute: '' },
});
assert.deepEqual(mergeSelectedCardAnnotations(annotations, ['c'], { pivot: 'updated', troublesome: '', substitute: '' }, true), {
  c: { pivot: 'updated', troublesome: '', substitute: '' },
  g: annotations.g,
});
assert.deepEqual(mergeSelectedCardAnnotations(annotations, ['c'], { pivot: '', troublesome: '', substitute: '' }, false, true), {
  g: annotations.g,
});

assert.deepEqual(compareFretPositions([-1, 0, 2, 0], [-1, 0, 3, -1]), [
  { stringIndex: 0, from: -1, to: -1, kind: 'held' },
  { stringIndex: 1, from: 0, to: 0, kind: 'held' },
  { stringIndex: 2, from: 2, to: 3, kind: 'move' },
  { stringIndex: 3, from: 0, to: -1, kind: 'mute' },
]);
assert.deepEqual(compareFretPositions([-1], [0]), [{ stringIndex: 0, from: -1, to: 0, kind: 'add' }]);
assert.equal(compareFretPositions([99], [99])[0].from, 36);

const checkpoint = normalizeRehearsalCheckpoint({ chartId: 'saved-1', entryId: 'g-shape', section: 'Chorus', bpm: 300, savedAt: '2026-01-01', sectionId: 'chorus', repeat: 20, occurrenceIndex: 600 });
assert.deepEqual(checkpoint, { chartId: 'saved-1', entryId: 'g-shape', section: 'Chorus', bpm: 240, savedAt: '2026-01-01', sectionId: 'chorus', repeat: 8, occurrenceIndex: 511 });
assert.equal(normalizeRehearsalCheckpoint({ chartId: '', entryId: 'x' }), null);
const repeated = [
  { id: 'g-shape', sectionId: 'verse', repeat: 1, occurrenceIndex: 0 },
  { id: 'g-shape', sectionId: 'chorus', repeat: 2, occurrenceIndex: 0 },
];
assert.equal(findRehearsalCheckpointIndex(repeated, { ...checkpoint, sectionId: 'chorus', repeat: 2, occurrenceIndex: 0 }), 1);
assert.equal(findRehearsalCheckpointIndex(repeated, { ...checkpoint, sectionId: 'missing', repeat: 2, occurrenceIndex: 0 }), 0);
assert.equal(findRehearsalCheckpointIndex([{ id: 'other-shape', sectionId: 'chorus', repeat: 2, occurrenceIndex: 0 }], { ...checkpoint, entryId: 'g-shape', sectionId: 'chorus', repeat: 2, occurrenceIndex: 0 }), -1);

assert.deepEqual(normalizeChartPracticeGoals({ a: { targetBpm: 500, cleanChanges: -3, requiredCleanChanges: 0 }, b: null }), {
  a: { targetBpm: 240, cleanChanges: 0, requiredCleanChanges: 8, updatedAt: '' },
});
assert.equal(Object.keys(normalizeChartPracticeGoals(Object.fromEntries(Array.from({ length: 25 }, (_, index) => [`chart-${index}`, {}])))).length, 20);
const goal = { targetBpm: 100, cleanChanges: 2, requiredCleanChanges: 3, updatedAt: '' };
assert.equal(recordChartPracticeGoalOutcome(goal, true, 99, 'test').cleanChanges, 2);
assert.equal(recordChartPracticeGoalOutcome(goal, true, 100, 'test').cleanChanges, 3);
assert.equal(recordChartPracticeGoalOutcome(goal, false, 100, 'test').cleanChanges, 0);

const reviewAt = '2026-01-01T00:00:00.000Z';
let schedule = recordSpacedReviewOutcome([], { key: 'chord:c', kind: 'chord', label: 'C major' }, 'clean', reviewAt);
assert.equal(schedule[0].intervalHours, 24);
assert.equal(schedule[0].dueAt, '2026-01-02T00:00:00.000Z');
schedule = recordSpacedReviewOutcome(schedule, { key: 'chord:c', kind: 'chord', label: 'C major' }, 'clean', schedule[0].dueAt);
assert.equal(schedule[0].intervalHours, 72);
assert.equal(schedule.length, 1, 'review outcomes update the existing schedule item');
schedule = recordSpacedReviewOutcome(schedule, { key: 'transition:c-g', kind: 'transition', label: 'C → G' }, 'missed', reviewAt);
assert.equal(schedule[1].intervalHours, 6);
assert.equal(schedule[1].lapses, 1);
assert.deepEqual(selectDueSpacedReviews(schedule, '2026-01-01T06:00:00.000Z').map((item) => item.key), ['transition:c-g']);
assert.equal(normalizeSpacedReviewSchedule(Array.from({ length: 250 }, (_, index) => ({ ...schedule[0], key: `chord:${index}` }))).length, 240);
assert.deepEqual(normalizeSpacedReviewSchedule([{ ...schedule[0], dueAt: 'not a date' }]), []);

console.log('Chord chart practice tools: tempo ladder, duplicate shapes, fret movement, and bounded goals passed.');
