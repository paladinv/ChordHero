import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildTrainerSequence,
  buildColdTransferRoute,
  shuffleTrainerRoute,
  shiftedTrainerBeatIndex,
  trainerEvidenceStrength
} from "../../lib/trainerRoundQuality.ts";
import { addTrainerTransitionExclusion, normalizeTrainerTransitionExclusions, removeTrainerTransitionExclusion } from "../../lib/trainerTransitionExclusions.ts";

const chords = ["A", "B", "C"].map((name) => ({ name }));
const balanced = buildTrainerSequence(chords, 7, {}, null, { balanceTransitions: true, repeatLimit: 1, random: () => 0 });
const directed = balanced.slice(1).map((chord, index) => `${balanced[index].name} → ${chord.name}`);
assert.deepEqual(balanced.map((chord) => chord.name), ["A", "B", "A", "C", "A", "B", "C"]);
assert.equal(directed.filter((transition) => transition === "A → B").length, 2);
assert.equal(directed.filter((transition) => transition === "A → C").length, 1);
const excluded = new Set(["A → B", "B → A"]);
const relevant = buildTrainerSequence(chords, 8, {}, null, { random: () => 0, excludedTransitions: excluded });
assert.equal(relevant.slice(1).every((chord, index) => !excluded.has(`${relevant[index].name} → ${chord.name}`)), true, "adaptive routes skip transitions marked not relevant");
const onlyFallback = buildTrainerSequence(chords.slice(0, 2), 3, {}, null, { random: () => 0, excludedTransitions: new Set(["A → B", "B → A"]) });
assert.equal(onlyFallback.slice(1).every((chord, index) => !new Set(["A → B", "B → A"]).has(`${onlyFallback[index].name} → ${chord.name}`)), true, "when all changes are excluded, an unchanged chord is safer than resurfacing one");
assert.deepEqual(buildTrainerSequence(chords, 5, {}, [chords[0], chords[1]]).map((chord) => chord.name), ["A", "B", "A", "B", "A"]);

const original = [chords[0], chords[1], chords[2], chords[0]];
const shuffled = shuffleTrainerRoute(original, () => 0);
assert.notDeepEqual(shuffled, original);
assert.deepEqual(shuffled.map((chord) => chord.name).sort(), original.map((chord) => chord.name).sort());
assert.equal(shiftedTrainerBeatIndex(890, 1000, -120), 1, "negative offset advances the beat grid");
assert.equal(shiftedTrainerBeatIndex(1000, 1000, 120), 0, "positive offset delays the beat grid");
assert.equal(trainerEvidenceStrength(2).startsWith("Provisional"), true);
assert.equal(trainerEvidenceStrength(7).startsWith("Developing"), true);
assert.equal(trainerEvidenceStrength(15).startsWith("Established"), true);
assert.deepEqual(buildColdTransferRoute([chords[0], chords[1], chords[0], chords[2]]).map((chord) => chord.name), ["C", "B", "A"]);
assert.deepEqual(buildColdTransferRoute([chords[0], chords[0]]), []);
const chordNames = new Map(["A", "B", "C"].map((name) => [name, true]));
assert.deepEqual(normalizeTrainerTransitionExclusions(["A → B", "A → missing", "A → B"], chordNames), ["A → B"]);
assert.deepEqual(addTrainerTransitionExclusion(["A → B"], "B → C", chordNames), ["B → C", "A → B"]);
assert.deepEqual(removeTrainerTransitionExclusion(["A → B", "B → C"], "A → B"), ["B → C"]);

const root = process.cwd();
const page = readFileSync(`${root}/app/trainer/page.tsx`, "utf8");
const preview = readFileSync(`${root}/components/TrainerRoundPreview.tsx`, "utf8");
const metronome = readFileSync(`${root}/components/TrainerMetronomeControls.tsx`, "utf8");
const feedback = readFileSync(`${root}/components/TrainerRatingControls.tsx`, "utf8");
const evidence = readFileSync(`${root}/components/TrainerEvidenceComparisons.tsx`, "utf8");
const experiments = readFileSync(`${root}/components/TrainerExperimentPanel.tsx`, "utf8");
const launcher = readFileSync(`${root}/components/Trainer3DLauncher.tsx`, "utf8");
const comfort = readFileSync(`${root}/components/TrainerInstrumentSetupCheck.tsx`, "utf8");
const enhancementPanel = readFileSync(`${root}/components/TrainerEnhancementPanel.tsx`, "utf8");
const transitionMap = readFileSync(`${root}/components/TrainerTransitionMap.tsx`, "utf8");
const css = readFileSync(`${root}/app/globals.css`, "utf8");
assert.match(page, /Unscored preview/);
assert.match(page, /Enlarge current diagram/);
assert.match(page, /low E string on the (left|right)/);
assert.match(preview, /No audio, metronome, timer, or ratings during this pass/);
assert.match(metronome, /Click timing offset/);
assert.match(metronome, /manual phase adjustment, not a device-latency measurement/);
assert.match(feedback, /Why the pace changed/);
assert.match(feedback, /Keep this pace · stop auto-adjusting/);
assert.match(feedback, /Skip without rating/);
assert.match(page, /experimentArm: experimental \? experimentArm/);
assert.match(page, /onRepeatRoute=\{startMatchedExperimentRoute\}/);
assert.match(page, /coldTransferRound \? null/);
assert.match(launcher, /aria-label="Choose chord fingering view"/);
assert.match(launcher, /Scrub transition finger placement/);
assert.match(page, /ignoredTransitions/);
assert.match(transitionMap, /Not relevant to my practice/);
assert.match(enhancementPanel, /Preview session difficulty/);
assert.match(enhancementPanel, /instrumentSetupOpen && <TrainerInstrumentSetupCheck \/>/);
assert.match(comfort, /self-reported/);
assert.match(experiments, /Repeat same route as Arm/);
assert.match(evidence, /trainerEvidenceStrength\(current\.attempts\)/);
assert.match(css, /\.trainer-transport \.btn \{ min-height:44px; \}/);
assert.match(css, /\.trainer-sequence-options/);
console.log("Trainer route balance, timing adjustment, evidence, preview, and control coverage passed.");
