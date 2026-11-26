import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const camera = readFileSync(new URL("../../components/RightHandCameraReview.tsx", import.meta.url), "utf8");
const page = readFileSync(new URL("../../app/right-hand/page.tsx", import.meta.url), "utf8");
assert.match(camera, /checked=\{captureAudio\}/, "microphone recording requires an explicit opt-in");
assert.match(camera, /audio: captureAudio \?/, "video-only stays the default capture mode");
assert.match(camera, /recorder\.start\(500\)[\s\S]*?countInMs \+ MAX_TAKE_MS/, "the visual count-in and playing window share one recorded AV timeline");
assert.match(camera, /analyzePracticeRecording\(blob, \{[\s\S]*?expectedFirstOnsetMs: countInMs/, "timing analysis uses the captured AV blob and the count-in offset");
assert.match(camera, /seekToTiming\(beat\.observedMs \?\? beat\.expectedMs\)/, "a chart row jumps to its corresponding observed or target frame");
assert.match(page, /<RightHandCameraReview[\s\S]*?bpm=\{bpm\}[\s\S]*?pattern=\{\[\.\.\.selectedExercise\.pattern\]\}/, "camera review receives the active drill timing and pattern");
console.log("Synchronized camera/audio review wiring checks passed.");
