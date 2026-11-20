import assert from "node:assert/strict";
import test from "node:test";
import {
  INSTRUMENT_TUNINGS,
  DEFAULT_PERSONAL_COMFORT,
  CHORD_FAMILY_QUALITIES,
  buildSyntheticStrumPlan,
  analyzeVoicingCoverage,
  analyzeVoicingBass,
  chartShapeEvidence,
  chordFamilyDifferential,
  compareChartVersions,
  summarizeChartHistoryChange,
  explainVoicingChoice,
  explainOpenStringResonance,
  fingeringReviewHints,
  estimateFrettingEffort,
  formatLocalVoicingReviewReport,
  generateInstrumentVoicings,
  generateSyntheticPluckSamples,
  matchedVoicingNoteGain,
  matchesPersonalComfort,
  mapShapeContacts,
  mapIdentityVoicings,
  neckChordTones,
} from "../../lib/chordChartDeepTools.ts";
import { identifyChordNotes } from "../../lib/chordChartShape.ts";
import { chordCatalogPackToChordPro, exportChordCatalogPack, formulaNoteNames, importChordCatalogPack, matchingChordQuality, normalizeFormulaIntervals, parseChordProSymbols } from "../../lib/chordLibraryNewTools.ts";
import { analyzeChordSpectrum, expectedChordMidi } from "../../lib/chordAcousticAnalysis.ts";
import { chordChartTextDescription } from "../../lib/chordAccessibility.ts";

const item = (id, root, quality, position, frets, name = root) => ({ id, root, quality, position, chord: { name, frets }, practiceFocus: "Keep it relaxed." });
const pitch = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };

test("alternate-instrument generator returns only complete chord-formula voicings", () => {
  for (const instrument of ["ukulele", "baritone-guitar", "seven-string"]) {
    const results = generateInstrumentVoicings("C", "major", instrument, 5);
    assert(results.length > 0 && results.length <= 5, `${instrument} should have bounded results`);
    for (const result of results) {
      const actual = new Set(result.notes.filter((note) => note !== "×").map((note) => pitch[note]));
      assert.deepEqual([...actual].sort((a, b) => a - b), [0, 4, 7]);
      assert.equal(result.frets.length, INSTRUMENT_TUNINGS[instrument].notes.length);
      assert.deepEqual(result.coverage, ["R", "3", "5"]);
    }
  }
});

test("voicing constraints can target a top melody note and avoid likely barre shapes", () => {
  const topG = generateInstrumentVoicings("C", "major", "guitar", 5, { targetTopPitchClass: pitch.G });
  assert(topG.length > 0);
  assert(topG.every((voicing) => voicing.topNote === "G"));
  assert(topG.every((voicing) => Number.isFinite(voicing.effort)));
  const noLikelyBarres = generateInstrumentVoicings("C", "major", "guitar", 5, { avoidLikelyBarre: true });
  assert(noLikelyBarres.every((voicing) => !voicing.likelyBarre));
});

test("fingering effort stays an observable ergonomic hint, not a hand-size verdict", () => {
  const easy = estimateFrettingEffort([-1, 0, 0, 0, 1, 0]);
  const barre = estimateFrettingEffort([3, 3, 3, 3, -1, -1]);
  assert.equal(easy.label, "easier");
  assert.equal(barre.likelyBarre, true);
  assert(barre.score > easy.score);
  assert(barre.hints.some((hint) => hint.includes("barre may be involved")));
});

test("synthetic strum plan applies direction, articulation, alternating strokes, and tone", () => {
  const down = buildSyntheticStrumPlan([40, 45, 50], { direction: "down", articulation: "ring", tone: "triangle" });
  assert.deepEqual(down.map((event) => event.midi), [40, 45, 50]);
  assert.equal(down[0].duration, 1.35);
  assert.equal(down[0].oscillator, "triangle");
  const alternateUp = buildSyntheticStrumPlan([40, 45, 50], { direction: "alternate", articulation: "muted", tone: "sawtooth" }, 1);
  assert.deepEqual(alternateUp.map((event) => event.midi), [50, 45, 40]);
  assert.equal(alternateUp[0].duration, 0.28);
  assert.equal(alternateUp[0].oscillator, "sawtooth");
  assert(alternateUp[1].offset > alternateUp[0].offset);
});

test("procedural pluck mode uses a bounded short synthetic tone, not sampled audio", () => {
  const pluck = buildSyntheticStrumPlan([40, 45, 50, 55], { direction: "down", articulation: "ring", tone: "pluck" });
  assert.equal(pluck.length, 4); assert(pluck.every((event) => event.duration <= 0.42 && event.oscillator === "triangle"));
  const samples = generateSyntheticPluckSamples(44100, 60);
  assert(samples.length <= 22_050 && samples.some((sample) => sample !== 0));
  assert.deepEqual(samples, generateSyntheticPluckSamples(44100, 60));
  assert.notDeepEqual(samples, generateSyntheticPluckSamples(44100, 61));
});

test("interval coverage identifies doubled and missing formula tones", () => {
  const complete = analyzeVoicingCoverage([-1, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], "C", "major");
  assert.deepEqual(complete.missing, []);
  assert.match(complete.summary, /R×2/);
  const partial = analyzeVoicingCoverage([-1, 3, -1, -1, -1, -1], ["E", "A", "D", "G", "B", "E"], "C", "major");
  assert.deepEqual(partial.missing, ["3", "5"]);
});

test("neck view is bounded and marks roots", () => {
  const tones = neckChordTones("C", "major", ["E", "A", "D", "G", "B", "E"], 12);
  assert(tones.some((tone) => tone.root && tone.fret === 8 && tone.string === 0));
  assert(tones.every((tone) => tone.fret >= 0 && tone.fret <= 12));
  const capoTones = neckChordTones("C", "major", ["E", "A", "D", "G", "B", "E"], 12, 2);
  assert(capoTones.every((tone) => tone.fret >= 2));
  assert(capoTones.some((tone) => tone.root));
});

test("identity map links matching quality and respects explicit CAGED metadata", () => {
  const open = item("open", "C", "major", "Open shape", [-1, 3, 2, 0, 1, 0]);
  const barre = item("barre", "C", "major", "A-shape barre", [-1, 3, 5, 5, 5, 3]);
  const wrong = item("minor", "C", "minor", "Open shape", [-1, 3, 1, 0, 1, -1]);
  const mapped = mapIdentityVoicings([open, barre, wrong], open);
  assert.deepEqual(mapped.map((entry) => entry.id), [open.id, barre.id]);
  assert.equal(mapped[1].form, "A-form");
});

test("family differential reports formula changes from major and selectable extensions", () => {
  const family = chordFamilyDifferential("C", ["major", "minor", "dominant7"]);
  assert.deepEqual(family[0].formula, ["R", "3", "5"]);
  assert.deepEqual(family[1].added, ["♭3"]);
  assert.deepEqual(family[1].removed, ["3"]);
  assert.deepEqual(family[2].added, ["♭7"]);
  const extended = chordFamilyDifferential("C", ["major", "major9", "dominant9", "minor9", "add11"], "major");
  assert.deepEqual(extended.find((item) => item.quality === "major9").added, ["7", "2/9"]);
  assert.deepEqual(extended.find((item) => item.quality === "dominant9").added, ["♭7", "2/9"]);
  assert.deepEqual(extended.find((item) => item.quality === "add11").added, ["4/11"]);
  assert(CHORD_FAMILY_QUALITIES.includes("halfDiminished7"));
  assert.equal(chordFamilyDifferential("C", ["major", "minor"], "minor")[0].added.includes("3"), true);
});

test("voicing explanation uses observable shape and pitch facts", () => {
  const open = { ...item("c", "C", "major", "Open shape", [-1, 3, 2, 0, 1, 0]), difficultyTags: ["beginner"] };
  const reasons = explainVoicingChoice(open, "match");
  assert(reasons.some((reason) => /Open-position.*2 open strings/.test(reason)));
  assert(reasons.some((reason) => /span 3 frets/.test(reason)));
  assert(reasons.some((reason) => /beginner/.test(reason)));
  assert(reasons.some((reason) => /All required chord tones match/.test(reason)));
  assert.match(explainVoicingChoice(open, "mismatch").at(-1), /Review the pitch warning/);
});

test("source evidence and bass degree reflect tuning and capo pitches", () => {
  assert.equal(chartShapeEvidence(true), "Library · pitch match");
  assert.equal(chartShapeEvidence(false, true), "Library · partial");
  assert.equal(chartShapeEvidence(false), "Library · check notes");
  const rootBass = analyzeVoicingBass([-1, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], "C", "major");
  assert.equal(rootBass?.note, "C3");
  assert.equal(rootBass?.degree, "root position");
  const firstInversion = analyzeVoicingBass([-1, 7, 5, 5, 5, -1], ["E", "A", "D", "G", "B", "E"], "C", "major", 1);
  assert.equal(firstInversion?.note, "F3");
  assert.equal(firstInversion?.degree, "3rd in bass");
  const wrongBass = analyzeVoicingBass([1, -1, -1, -1, -1, -1], ["E", "A", "D", "G", "B", "E"], "C", "major");
  assert.equal(wrongBass?.isChordTone, false);
  assert.equal(wrongBass?.degree, "non-chord bass tone");
});

test("shape contact map is bounded and distinguishes played contacts", () => {
  const contacts = mapShapeContacts([-1, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], "C");
  assert.equal(contacts.length, 5);
  assert(contacts.some((contact) => contact.root));
  assert(contacts.every((contact) => contact.fret <= 12));
  assert.deepEqual(mapShapeContacts([20], ["E"], "C").map((item) => item.fret), []);
});

test("open-string resonance explanation names the conflicting pitch", () => {
  const conflicts = explainOpenStringResonance([0, -1, -1, -1, -1, -1], ["E", "A", "D", "G", "B", "E"], "D", "major");
  assert.equal(conflicts.length, 1);
  assert.match(conflicts[0].reason, /sounds E.*outside/i);
  assert.deepEqual(explainOpenStringResonance([-1, -1, 0, -1, -1, -1], ["E", "A", "D", "G", "B", "E"], "D", "major", 2), []);
});

test("note lookup groups duplicate shapes and preserves genuinely ambiguous labels", () => {
  const c = item("c", "C", "major6", "Open", [-1, 3, 2, 2, 1, 0], "C6");
  const cAlt = item("c-alt", "C", "major6", "Barre", [-1, 3, 5, 5, 5, 5], "C6 alternate");
  const am7 = item("am7", "A", "minor7", "Open", [-1, 0, 2, 0, 1, 0]);
  const result = identifyChordNotes(["C", "E", "G", "A"], [c, cAlt, am7]);
  assert.equal(result.valid, true);
  assert.equal(result.ambiguous, true);
  assert.equal(result.matches.find((match) => match.root === "C")?.shapeCount, 2);
  assert.equal(result.matches.find((match) => match.root === "C")?.names.length, 2);
  assert.match(result.message, /distinct local chord identities/);
  const bassA = identifyChordNotes(["C", "E", "G", "A"], [c, cAlt, am7], "A");
  assert.equal(bassA.matches[0].root, "A");
  assert.equal(bassA.matches[0].bassRole, "root");
  assert.equal(bassA.matches[1].bassRole, "sixth");
  assert.equal(bassA.matches[0].shapeCount, 1);
  const malformed = identifyChordNotes(["C", "E", "G", "H"], [c, cAlt, am7]);
  assert.equal(malformed.valid, false);
  assert.deepEqual(malformed.invalidTokens, ["H"]);
  assert.equal(identifyChordNotes(["C", "E", "G"], [c], "Bb").valid, false);
  assert.equal(identifyChordNotes(["H", "E"], [c]).valid, false);
});

test("A/B amplitude scales inversely with square root of voicing note count", () => {
  const gainOne = matchedVoicingNoteGain(1);
  const gainSix = matchedVoicingNoteGain(6);
  assert.equal(gainOne, 0.055);
  assert(Math.abs(gainOne ** 2 - 6 * gainSix ** 2) < 0.000001);
  assert.equal(matchedVoicingNoteGain(0), 0);
  assert(matchedVoicingNoteGain(99) <= matchedVoicingNoteGain(12));
});

test("comfort profile applies explicit bounded shape constraints", () => {
  const open = item("open", "C", "major", "Open", [-1, 3, 2, 0, 1, 0]);
  const barre = { ...item("barre", "F", "major", "Barre", [1, 3, 3, 2, 1, 1]), chord: { name: "F", frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, from: 0, to: 5 }, fingers: [1, 3, 4, 2, 1, 1] } };
  assert.equal(matchesPersonalComfort(open, DEFAULT_PERSONAL_COMFORT), true);
  assert.equal(matchesPersonalComfort(open, { maxFretSpan: 1, avoidBarre: false, avoidPinky: false }), false);
  assert.equal(matchesPersonalComfort({ chord: { ...open.chord, frets: [15, 17, 17, 16, 15, 15] } }, { maxFretSpan: 7, maxFretPosition: 12, avoidBarre: false, avoidPinky: false }), false);
  assert.equal(matchesPersonalComfort({ chord: { ...open.chord, frets: [5, 7, 7, 6, 5, 5] } }, { maxFretSpan: 7, maxFretPosition: 7, avoidBarre: false, avoidPinky: false }), true);
  assert.equal(matchesPersonalComfort(barre, { maxFretSpan: 7, avoidBarre: true, avoidPinky: false }), false);
  assert.equal(matchesPersonalComfort(barre, { maxFretSpan: 7, avoidBarre: false, avoidPinky: true }), false);
});

test("fingering review only returns conservative heuristic prompts", () => {
  const suspicious = { chord: { name: "test", frets: [1, 2, 3, -1, -1, -1], fingers: [1, 1, 4, null, null, null] } };
  assert(fingeringReviewHints(suspicious).some((hint) => /multiple frets/i.test(hint)));
  const markedBarre = { chord: { ...suspicious.chord, barre: { fret: 1, from: 0, to: 1 } } };
  assert.equal(fingeringReviewHints(markedBarre).some((hint) => /multiple frets/i.test(hint)), false);
});

test("local review report includes pitch and fingering diagnostics without delivery language", () => {
  const c = { ...item("review-c", "C", "major", "Open", [-1, 3, 2, 0, 1, 0], "C major"), chord: { name: "C major", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null] } };
  const report = formatLocalVoicingReviewReport(c, ["E", "A", "D", "G", "B", "E"], 2);
  assert.match(report, /Local chord-voicing review report/);
  assert.match(report, /Entry ID: review-c/);
  assert.match(report, /Tuning \(low to high\): E A D G B E · capo: 2/);
  assert.match(report, /Frets \(low to high\): x 3 2 0 1 0/);
  assert.match(report, /Pitch check doubled tones: .*R \(D×2\)/);
  assert.match(report, /not sent anywhere/);
});

test("visual version diff reports cards, order, settings, tags, and notes", () => {
  const diff = compareChartVersions(
    { selectedIds: ["c", "g"], practiceBpm: 80, rhythmPattern: "D D", flashcards: "off", annotations: { notes: "old" }, tags: ["verse"] },
    { selectedIds: ["g", "am"], practiceBpm: 92, rhythmPattern: "D U", flashcards: "front", annotations: { notes: "new" }, tags: ["chorus"] },
  );
  assert.deepEqual(diff.added, ["am"]);
  assert.deepEqual(diff.removed, ["c"]);
  assert.deepEqual(diff.moved, [{ id: "g", from: 2, to: 1 }]);
  assert.equal(diff.changedSettings.length, 3);
  assert.equal(diff.notesChanged, true);
  assert.deepEqual(diff.tagAdded, ["chorus"]);
  const settingsDiff = compareChartVersions(
    { selectedIds: ["c"], settings: { capo: 0, tuning: "standard", layout: "full" } },
    { selectedIds: ["c"], settings: { capo: 2, tuning: "drop-d", layout: "compact" } },
  );
  assert.deepEqual(settingsDiff.changedSettings.map((item) => item.key), ["capo", "tuning", "layout"]);
});

test("formula workbench validates custom formulas and recognizes catalog qualities", () => {
  assert.deepEqual(normalizeFormulaIntervals([0, 4, 7, 12]), [0, 4, 7]);
  assert.equal(normalizeFormulaIntervals([1, 4, 7]), null);
  assert.equal(normalizeFormulaIntervals([0, 4]), null);
  assert.equal(matchingChordQuality([0, 3, 7, 10])?.id, "minor7");
  assert.equal(matchingChordQuality([0, 2, 6]), null);
  assert.deepEqual(formulaNoteNames("C", [0, 4, 7]), ["C", "E", "G"]);
  const generated = generateInstrumentVoicings("C", "major", "guitar", 3, { formulaIntervals: [0, 2, 6], maxFretPosition: 10, maxFretSpan: 5 });
  assert.ok(generated.length > 0);
  assert.ok(generated.every((shape) => shape.notes.filter((note) => note !== "×").every((note) => ["C", "D", "F#"].includes(note))));
});

test("new instrument presets produce bounded voicings at their native string counts", () => {
  for (const instrument of ["mandolin", "banjo", "bass", "five-string-bass"]) {
    const preset = INSTRUMENT_TUNINGS[instrument];
    const generated = generateInstrumentVoicings("G", "major", instrument, 2, { tuningNotes: preset.notes, maxFretPosition: 12, maxFretSpan: 5 });
    assert.ok(generated.length > 0, `${instrument} should return candidates`);
    assert.ok(generated.every((shape) => shape.frets.length === preset.notes.length));
  }
});

test("portable chart packs validate and preserve chart, source, license, and capo metadata", () => {
  const entry = { name: "C", root: "C", quality: "major", qualityLabel: "Major", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null], tuning: ["E", "A", "D", "G", "B", "E"], capo: 2, contributor: "Ada", source: "Practice notebook", sourceUrl: "https://example.test/charts/c", license: "Self-authored" };
  const pack = exportChordCatalogPack([entry], "2026-01-01T00:00:00.000Z");
  const imported = importChordCatalogPack(JSON.parse(JSON.stringify(pack)));
  assert.equal(imported.pack.entries[0].contributor, "Ada");
  assert.equal(imported.pack.entries[0].capo, 2);
  assert.equal(imported.pack.entries[0].sourceUrl, entry.sourceUrl);
  assert.equal(importChordCatalogPack({ ...pack, entries: [{ ...entry, sourceUrl: "javascript:alert(1)" }] }).pack.entries[0].sourceUrl, undefined);
  assert.equal(importChordCatalogPack({ ...pack, entries: [{ ...entry, frets: [99] }] }).pack, null);
  const chordpro = chordCatalogPackToChordPro([entry], "C practice");
  assert.ok(chordpro.includes("{define: C base-fret 1 frets x32010"));
  assert.deepEqual(parseChordProSymbols("{title: Test}\n[C] [Am] [G7]"), ["C", "Am", "G7"]);
});

test("chart narration provides a detailed nonvisual string and fingering summary", () => {
  const description = chordChartTextDescription({ name: "C", frets: [-1, 3, 2, 0, 1, 0], fingers: [null, 3, 2, null, 1, null] }, ["E", "A", "D", "G", "B", "E"], 2);
  assert.match(description, /String 6: muted/);
  assert.match(description, /finger 3/);
  assert.match(description, /capo 2/);
  assert.match(description, /sounding/);
});

test("acoustic analysis returns broad pitch evidence without storing samples", () => {
  const sampleRate = 44100, fftSize = 8192;
  const spectrum = new Float32Array(fftSize / 2).fill(-100);
  for (const midi of [48, 52, 55]) spectrum[Math.round((440 * 2 ** ((midi - 69) / 12)) * fftSize / sampleRate)] = -18;
  const match = analyzeChordSpectrum(spectrum, sampleRate, fftSize, [48, 52, 55]);
  assert.equal(match.status, "match");
  assert.equal(match.confidence, 100);
  assert.equal(analyzeChordSpectrum(new Float32Array(fftSize / 2).fill(-110), sampleRate, fftSize, [48, 52, 55]).status, "no-signal");
  assert.deepEqual(expectedChordMidi([-1, 3, 2, 0, 1, 0], ["E", "A", "D", "G", "B", "E"], 0), [48, 52, 55, 60, 64]);
});

test("history summary includes arrangement changes before restore", () => {
  const diff = summarizeChartHistoryChange(
    { selectedIds: ["c"], arrangement: { sections: [{ id: "verse", title: "Verse", chords: ["C", "G"] }] } },
    { selectedIds: ["c", "am"], arrangement: { sections: [{ id: "verse", title: "Verse", chords: ["C", "Am", "G"] }, { id: "chorus", title: "Chorus", chords: ["F"] }] } },
  );
  assert.deepEqual(diff.sectionsAdded, ["chorus"]);
  assert.deepEqual(diff.sectionsChanged, ["verse"]);
  assert.equal(diff.occurrenceDelta, 2);
  assert.ok(diff.summary.some((line) => /Added sections: chorus/.test(line)));
});
