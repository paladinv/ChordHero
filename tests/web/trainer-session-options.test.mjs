import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trainerDifficultyOptions } from "../../lib/trainerSessionDifficulty.ts";
import { trainerInstrumentSetupAdvice } from "../../lib/trainerInstrumentSetup.ts";

const choices = trainerDifficultyOptions(5, 10, false);
assert.deepEqual(choices.map(({ id, length, pace, warmUp }) => ({ id, length, pace, warmUp })), [
  { id: "gentler", length: 5, pace: 7, warmUp: true },
  { id: "planned", length: 10, pace: 5, warmUp: false },
  { id: "stretch", length: 20, pace: 4, warmUp: false }
]);
assert.equal(trainerDifficultyOptions(8, 5, true)[0].pace, 8, "gentler tempo is capped at the slowest supported pace");
assert.equal(trainerDifficultyOptions(2, 20, false)[2].pace, 2, "stretch tempo is capped at the fastest supported pace");
assert.equal(trainerDifficultyOptions("manual", 5, false)[0].pace, "manual", "difficulty presets preserve manual pacing");
assert.match(trainerInstrumentSetupAdvice({ stringFeel: "veryHard", gauge: "heavy" }), /technician to check action/);
assert.match(trainerInstrumentSetupAdvice({ stringFeel: "hard", gauge: "heavy" }), /lighter string gauge/);
assert.match(trainerInstrumentSetupAdvice({ stringFeel: "unsure", gauge: "unsure" }), /self-report/);

const page = readFileSync("app/trainer/page.tsx", "utf8");
const panel = readFileSync("components/TrainerEnhancementPanel.tsx", "utf8");
const check = readFileSync("components/TrainerInstrumentSetupCheck.tsx", "utf8");
assert.match(page, /onStartDifficulty=\{/);
assert.match(panel, /trainerDifficultyOptions\(/);
assert.match(check, /chord-hero\.trainer\.instrument-setup\.v1/);
console.log("Trainer difficulty preview and instrument comfort guidance passed.");
