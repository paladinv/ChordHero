import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const trainerPage = readFileSync("app/trainer/page.tsx", "utf8");
const companion = readFileSync("components/TrainerCompanionPanel.tsx", "utf8");
const storage = readFileSync("components/TrainerStorageControls.tsx", "utf8");
const timing = readFileSync("components/TrainerStrumTimingLab.tsx", "utf8");
const triads = readFileSync("components/TrainerTriadNavigator.tsx", "utf8");

assert.ok(trainerPage.includes('const LazyTrainerCompanionPanel = dynamic(() => import("../../components/TrainerCompanionPanel"), { ssr: false })'));
assert.ok(trainerPage.indexOf('summary={<>Rhythm <span>') < trainerPage.indexOf("<LazyTrainerCompanionPanel state={{"));
for (const [name, path] of [
  ["StrumTimingLab", "TrainerStrumTimingLab"],
  ["TriadNavigator", "TrainerTriadNavigator"],
  ["TuningVoicingCatalog", "TrainerTuningVoicingCatalog"],
]) {
  assert.ok(companion.includes(`const Lazy${name} = dynamic(() => import("./${path}"), { ssr: false })`));
}
assert.ok(companion.indexOf("summary={<>Strum timing check") < companion.indexOf("<LazyStrumTimingLab setup"));
assert.ok(companion.indexOf("summary={<>Triad &amp; neck-position lab") < companion.indexOf("<LazyTriadNavigator setup"));
assert.ok(companion.indexOf("summary={<>Tuning-specific voicing catalog") < companion.indexOf("<LazyTuningVoicingCatalog route"));
assert.match(timing, /getUserMedia\(\{ audio: true \}\)/);
assert.doesNotMatch(timing, /MediaRecorder/);
assert.match(triads, /buildTrainerTriadShapes\(root, quality, tuningNotes, capo\)/);
assert.equal((trainerPage.match(/removeItem\("chord-hero\.trainer\.geography-review\.v1"\)/g) ?? []).length, 2);
assert.match(storage, /clears Trainer progress, fretboard spaced reviews/);

console.log("Trainer optional tools remain lazy and opt-in");
