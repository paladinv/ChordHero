import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, ".test-artifacts/trainer-enhancements");
mkdirSync(path.dirname(output), { recursive: true });
rmSync(output, { recursive: true, force: true });
try {
  const enhancementSource = readFileSync(path.join(root, "lib/trainerEnhancements.ts"), "utf8");
  const pitchSource = readFileSync(path.join(root, "lib/trainerPitchInterpretation.ts"), "utf8");
  const panelSource = readFileSync(path.join(root, "components/TrainerEnhancementPanel.tsx"), "utf8");
  const trainerPageSource = readFileSync(path.join(root, "app/trainer/page.tsx"), "utf8");
  assert.doesNotMatch(enhancementSource, /from ["']\.\/chordLab["']/);
  assert.doesNotMatch(enhancementSource, /from ["']\.\/chordQualities["']/);
  assert.match(pitchSource, /from ["']\.\/chordLab["']/);
  assert.match(pitchSource, /from ["']\.\/chordQualities["']/);
  assert.match(panelSource, /import\(["']\.\.\/lib\/trainerPitchInterpretation["']\)/);
  assert.doesNotMatch(panelSource, /^\s*import .*trainerPitchInterpretation/m);
  assert.doesNotMatch(trainerPageSource, /\?\? CHORD_LIBRARY\[0\]/);

  const require = createRequire(import.meta.url);
  const compile = spawnSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--outDir", output, "--rootDir", ".", "--noEmit", "false", "--module", "commonjs", "--target", "es2022", "--jsx", "react-jsx", "--resolveJsonModule", "--esModuleInterop", "lib/trainerEnhancements.ts", "lib/trainerPitchInterpretation.ts"], { cwd: root, encoding: "utf8" });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const { tuningChoice, trainerSetupPreflight, validateTrainerBackup } = require(path.join(output, "lib/trainerEnhancements.js"));
  const { interpretCatalogShape } = require(path.join(output, "lib/trainerPitchInterpretation.js"));
  const item = (frets) => ({ id: "test-c", root: "C", quality: "major", chord: { name: "C", frets }, position: "open" });
  const standard = tuningChoice("standard");
  assert.equal(interpretCatalogShape(item([-1, 3, 2, 0, 1, 0]), standard).verified, true);
  const custom = tuningChoice("custom", "E2 A2 D3 G3 B3 E4");
  const capoResult = interpretCatalogShape({ ...item([-1, 0, 2, 2, 2, 0]), root: "D", quality: "major", chord: { name: "D", frets: [-1, 0, 0, 2, 3, 2] } }, custom, 2);
  assert.ok(capoResult.soundingName.startsWith("E"));
  assert.equal(capoResult.verified, true);
  assert.equal(interpretCatalogShape(item([-1, 0, 2, 0, 1, 0]), standard).verified, false);
  assert.ok(trainerSetupPreflight({ availableShapes: 2, songMode: true, songShapes: 1 }).some((issue) => issue.code === "song-mode"));
  assert.equal(validateTrainerBackup({ version: 10, instrumentProfile: "acoustic" }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, history: [], notes: [] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, history: [{ junk: true }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, notes: [{ id: "n", date: "2026-01-01" }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, sessions: [{ id: "s", date: "2026-01-01" }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, completedRounds: [{ id: "r", date: "2026-01-01", drill: "pair", sequence: ["C"], ratings: { clean: "0", missed: "0", needsWork: "0" } }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, retentionQueue: [{ id: "q", due: "2026-01-01", label: "q", setup: {} }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, timeline: [{ id: "t", kind: "bogus", at: Date.now() }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, history: [{ date: "not-date", rounds: 1 }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, transitions: { "C → G": { clean: "1", missed: "0", needsWork: "0" } } }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, instrumentProfile: "acoustic", unrelated: true }).rejected, 1);
  assert.equal(validateTrainerBackup({ version: 99, history: [{ date: "2026-01-01", rounds: 1 }] }).compatible, false);
  assert.equal(validateTrainerBackup({ version: 10, history: [{ date: "2026-01-01", rounds: 1 }] }).compatible, true);
  console.log("Trainer tuning, preflight, and backup validation passed.");
} finally {
  rmSync(output, { recursive: true, force: true });
}
