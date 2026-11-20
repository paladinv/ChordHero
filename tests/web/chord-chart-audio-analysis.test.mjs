import assert from "node:assert/strict";
import test from "node:test";
import { analyzeAudioProgression, matchTargetChordSpectrum, MAX_CHART_AUDIO_SECONDS } from "../../lib/chordChartAudioAnalysis.ts";

function addPeak(spectrum, sampleRate, fftSize, frequency, db = -12) {
  const bin = Math.round(frequency * fftSize / sampleRate);
  spectrum[bin - 1] = db - 8;
  spectrum[bin] = db;
  spectrum[bin + 1] = db - 8;
}

test("spectrum matcher reports chord tones and missing notes without claiming a probability", () => {
  const sampleRate = 48_000;
  const fftSize = 8192;
  const spectrum = new Float32Array(fftSize / 2).fill(-100);
  addPeak(spectrum, sampleRate, fftSize, 261.63);
  addPeak(spectrum, sampleRate, fftSize, 329.63);
  addPeak(spectrum, sampleRate, fftSize, 392);
  const complete = matchTargetChordSpectrum(spectrum, sampleRate, fftSize, "C", "major");
  assert.deepEqual(complete.matchedNotes.sort(), ["C", "E", "G"]);
  assert.deepEqual(complete.missingNotes, []);
  assert.deepEqual(complete.otherNotes, []);
  assert.equal(complete.score, 100);
  const partial = matchTargetChordSpectrum(spectrum, sampleRate, fftSize, "C", "minor");
  assert.deepEqual(partial.missingNotes, ["D#"]);
  assert(partial.score < complete.score);
  addPeak(spectrum, sampleRate, fftSize, 293.66);
  assert.deepEqual(matchTargetChordSpectrum(spectrum, sampleRate, fftSize, "C", "major").otherNotes, ["D"]);
});

test("local PCM analysis drafts a bounded chord segment and merges adjacent frames", () => {
  const sampleRate = 22_050;
  const duration = 2.4;
  const samples = new Float32Array(sampleRate * duration);
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / sampleRate;
    samples[index] = 0.22 * Math.sin(2 * Math.PI * 130.81 * time) + 0.2 * Math.sin(2 * Math.PI * 164.81 * time) + 0.18 * Math.sin(2 * Math.PI * 196 * time);
  }
  const result = analyzeAudioProgression(samples, sampleRate);
  assert(result.length > 0);
  assert(result.length <= 4);
  assert(result.some((item) => item.symbol === "C"));
  assert(result.every((item) => item.score >= 42 && item.toSeconds > item.fromSeconds));
});

test("audio analyzer refuses silence, invalid sample rates, and clips over its duration cap", () => {
  assert.deepEqual(analyzeAudioProgression(new Float32Array(8192), 11_025), []);
  assert.deepEqual(analyzeAudioProgression(new Float32Array(8192), 0), []);
  assert.deepEqual(analyzeAudioProgression(new Float32Array((MAX_CHART_AUDIO_SECONDS + 1) * 8_000), 8_000), []);
});
