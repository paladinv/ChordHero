import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const output = path.join(root, ".test-artifacts/trainer-features");
mkdirSync(path.dirname(output), { recursive: true });
rmSync(output, { recursive: true, force: true });
try {
  const require = createRequire(import.meta.url);
  const compile = spawnSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--outDir", output, "--rootDir", ".", "--noEmit", "false", "--module", "commonjs", "--target", "es2022", "--jsx", "react-jsx", "lib/trainerFeatures.ts", "lib/trainerLocalData.ts"], { cwd: root, encoding: "utf8" });
  assert.equal(compile.status, 0, compile.stdout + compile.stderr);
  const { buildWeeklyPlans, sanitizeFingeringChoices, writeFingeringChoice, cleanRatingInterval } = require(path.join(output, "lib/trainerFeatures.js"));
  const { sanitizeChartIssueReport, buildRecommendationSignals, buildScreenReaderAnnouncement } = require(path.join(output, "lib/trainerLocalData.js"));
  assert.deepEqual(sanitizeFingeringChoices({ ok: "alternate-text", no: "geometry", ["x".repeat(101)]: "diagrammed" }), { ok: "alternate-text" });
  const memory = new Map();
  const storage = { setItem: (key, value) => memory.set(key, value) };
  const saved = writeFingeringChoice(storage, {}, "shape-1", "alternate-text");
  assert.equal(saved["shape-1"], "alternate-text");
  assert.equal(memory.size, 1);
  assert.deepEqual(buildWeeklyPlans({ weakTransitions: 2, recentCleanRate: 0.5, fatigue: true }).map((plan) => plan.style), ["comfort", "challenge"]);
  assert.ok(cleanRatingInterval(8, 10).low < 0.8);
  assert.equal(cleanRatingInterval(0, 0), null);
  const issue = sanitizeChartIssueReport({ id: "issue-1", shapeId: "shape-c", harmony: "C major", frets: [0, 1, 0, 2, 3, 0, 99], fingers: [null, 1, null, 2, 3, null, 4], tuning: "standard", capo: 3, instrumentProfile: "acoustic", handedness: "right", category: "wrong-fingering", note: "  check this  " });
  assert.deepEqual(issue?.frets, [0, 1, 0, 2, 3, 0]);
  assert.deepEqual(issue?.fingers, [null, 1, null, 2, 3, null]);
  assert.equal(issue?.note, "check this");
  assert.equal(sanitizeChartIssueReport({ id: "bad", shapeId: "shape-c", harmony: "C", frets: [0], fingers: [1], category: "wrong-fingering" }), null);
  assert.deepEqual(buildRecommendationSignals([{ ratings: { clean: 2, needsWork: 1, missed: 1 }, effort: "working" }], [{ tension: "wrist fatigue" }]), ["Recent self-ratings: 2/4 clean changes (50%).", "Recent effort note: working; the suggested pace stays gentle.", "1 recent fatigue/tension note was recorded."]);
  assert.equal(buildScreenReaderAnnouncement("chords", "running", "Benchmark 59s", 3, "G", "C"), "Current chord G. Next chord C.");
  assert.equal(buildScreenReaderAnnouncement("status", "running", "Benchmark 58s", 3, "G", "C"), "Round live. Current chord G.");
  assert.equal(buildScreenReaderAnnouncement("status", "countIn", "Count-in 2", 2, null, null), "Count-in beat 2.");
  console.log("Trainer local preference, weekly plan, and interval logic passed.");
} finally {
  rmSync(output, { recursive: true, force: true });
}
