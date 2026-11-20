import assert from "node:assert/strict";
import { createRightHandDemoBundle, normalizeRightHandDemoSource, parseRightHandDemoBundle } from "../../lib/rightHandDemoLibrary.ts";

const source = {
  id: "demo-1", technique: "fingerpicking", src: "https://media.example.test/fingerstyle.mp4", title: "Thumb and melody", creator: "Example Teacher", licence: "CC BY 4.0", attributionURL: "https://example.test/attribution", captionsURL: "https://example.test/captions.vtt", transcript: "Place the thumb on the bass string.", leftHandedSrc: "https://media.example.test/fingerstyle-left.mp4", rightsReviewed: true
};
assert.equal(normalizeRightHandDemoSource(source)?.rightsReviewed, true);
assert.equal(normalizeRightHandDemoSource({ ...source, src: "http://media.example.test/fingerstyle.mp4" }), null, "source media must use HTTPS");
assert.equal(normalizeRightHandDemoSource({ ...source, attributionURL: "javascript:alert(1)" }), null);
assert.equal(normalizeRightHandDemoSource({ ...source, transcript: "x".repeat(12_001) }), null);

const bundle = createRightHandDemoBundle([source], "2026-11-17T12:00:00.000Z");
const imported = parseRightHandDemoBundle(JSON.stringify(bundle));
assert.equal(imported[0].captionsURL, source.captionsURL);
assert.equal(imported[0].leftHandedSrc, source.leftHandedSrc);
assert.equal(imported[0].transcript, source.transcript);
assert.equal(JSON.stringify(bundle).includes("binary"), false, "metadata bundles do not include video bytes");
assert.throws(() => createRightHandDemoBundle([{ ...source, rightsReviewed: false }]), /Review at least one/);
assert.throws(() => parseRightHandDemoBundle(JSON.stringify({ ...bundle, sources: [{ ...source, rightsReviewed: false }] })), /explicit local rights-review/);
assert.throws(() => parseRightHandDemoBundle(JSON.stringify({ ...bundle, sources: [source, source] })), /duplicate IDs/);
assert.throws(() => parseRightHandDemoBundle("{"), /valid JSON/);

console.log("Right-hand demo metadata validation and portable accessibility fields passed.");
