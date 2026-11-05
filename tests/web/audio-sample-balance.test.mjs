import assert from "node:assert/strict";
import { audioSampleCompensationGains, estimateAudioBufferRms } from "../../lib/audioSampleBalance.ts";

const fakeBuffer = (channels, length = channels[0]?.length ?? 0) => {
  let reads = 0;
  return {
    buffer: {
      length,
      numberOfChannels: channels.length,
      getChannelData(index) {
        reads++;
        return channels[index];
      }
    },
    reads: () => reads
  };
};

const level = fakeBuffer([new Float32Array(20_000).fill(0.25)]);
assert.ok(Math.abs(estimateAudioBufferRms(level.buffer) - 0.25) < 1e-6, "RMS is estimated from a bounded sample of channel data");
const firstReadCount = level.reads();
assert.equal(estimateAudioBufferRms(level.buffer), 0.25, "cached RMS remains stable");
assert.equal(level.reads(), firstReadCount, "repeated RMS reads use the AudioBuffer WeakMap cache");

const quiet = fakeBuffer([new Float32Array(16).fill(0.0001)]).buffer;
const reference = fakeBuffer([new Float32Array(16).fill(0.1)]).buffer;
const loud = fakeBuffer([new Float32Array(16).fill(1)]).buffer;
assert.deepEqual(audioSampleCompensationGains([quiet, reference, loud]), [2, 1, 0.5], "compensation remains conservatively bounded while matching toward the median");

const low = fakeBuffer([new Float32Array(32).fill(0.04)]).buffer;
const high = fakeBuffer([new Float32Array(32).fill(0.16)]).buffer;
const [lowGain, highGain] = audioSampleCompensationGains([low, high]);
assert.ok(lowGain > 1 && highGain < 1, "different sample levels receive opposing partial compensation");
assert.ok(lowGain * 0.04 < highGain * 0.16, "square-root compensation preserves some velocity-layer dynamics");

const silent = fakeBuffer([new Float32Array(8)]).buffer;
const empty = fakeBuffer([], 0).buffer;
const invalid = { length: 8, numberOfChannels: 1, getChannelData() { throw new Error("decode failure"); } };
assert.equal(estimateAudioBufferRms(silent), 0, "silent samples are measured safely");
assert.equal(estimateAudioBufferRms(empty), null, "empty samples return no RMS measurement");
assert.equal(estimateAudioBufferRms(invalid), null, "invalid channel data returns no RMS measurement");
assert.deepEqual(audioSampleCompensationGains([silent, empty, invalid]), [1, 1, 1], "silent and invalid samples retain neutral gain");

console.log("Audio sample balance tests passed.");
