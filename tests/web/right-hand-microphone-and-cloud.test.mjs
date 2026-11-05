import assert from "node:assert/strict";
import { inspectRightHandMicrophoneSamples, measureRightHandMicrophoneSample, RIGHT_HAND_MIC_PREFLIGHT_NOISE_RMS } from "../../lib/rightHandMicrophonePreflight.ts";
import { isRightHandCloudConflict, rightHandServerLibraryID, validateRightHandCloudSyncConfig } from "../../lib/rightHandCloudSyncValidation.ts";
import { feedbackAttachmentFromInput, timestampedTeacherMediaURL } from "../../lib/rightHandTeacher.ts";

const quiet = inspectRightHandMicrophoneSamples([0.004, -0.004, 0.004]);
assert.equal(quiet.readiness, "too-quiet");
assert.equal(inspectRightHandMicrophoneSamples([0, 0, 0]).readiness, "no-signal");
const clipping = inspectRightHandMicrophoneSamples([0.2, 0.99, -0.995, 0.1]);
assert.equal(clipping.readiness, "clipping");
const usable = inspectRightHandMicrophoneSamples(Array.from({ length: 100 }, (_, index) => index % 2 ? 0.02 : -0.02));
assert.equal(usable.readiness, "ready");
const advisoryNoise = inspectRightHandMicrophoneSamples(Array.from({ length: 100 }, (_, index) => index % 2 ? RIGHT_HAND_MIC_PREFLIGHT_NOISE_RMS + 0.005 : -(RIGHT_HAND_MIC_PREFLIGHT_NOISE_RMS + 0.005)));
assert.equal(advisoryNoise.readiness, "noisy", "ambient noise threshold is conservative and advisory");
assert.equal(measureRightHandMicrophoneSample([]).sampleCount, 0);

const config = validateRightHandCloudSyncConfig({ serviceURL: "https://sync.example.test/base/", libraryID: "practice-room", accountID: "learner_1", accessToken: "x".repeat(32), passphrase: "safe-passphrase" });
assert.equal(config.serviceURL, "https://sync.example.test/base");
assert.equal(validateRightHandCloudSyncConfig({ ...config, serviceURL: "http://localhost:8787" }).serviceURL, "http://localhost:8787");
assert.throws(() => validateRightHandCloudSyncConfig({ ...config, serviceURL: "http://sync.example.test" }), /HTTPS/);
assert.throws(() => validateRightHandCloudSyncConfig({ ...config, accessToken: "short" }), /at least 32/);
assert.throws(() => validateRightHandCloudSyncConfig({ ...config, libraryID: "" }), /Library ID/);
assert.equal(isRightHandCloudConflict(Object.assign(new Error("Revision conflict"), { conflict: { revision: 2 } })), true);
assert.equal(isRightHandCloudConflict(new Error("Revision conflict")), false);
assert.equal(rightHandServerLibraryID("practice-room"), "rh-practice-room");
assert.equal(timestampedTeacherMediaURL("https://media.example.test/lesson.mp4?clip=1", 12.5), "https://media.example.test/lesson.mp4?clip=1#t=12.5");
assert.equal(feedbackAttachmentFromInput({ kind: "videoLink", label: "Bar 2", url: "https://media.example.test/lesson.mp4", timestampSeconds: 24, consent: "shared" })?.url, "https://media.example.test/lesson.mp4#t=24");
console.log("Right-hand microphone preflight thresholds and cloud sync validation passed.");
