class TrainerLoopbackOnsetProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.lastDetectionMs = -1000;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    let peak = 0;
    for (let index = 0; index < channel.length; index += 1) peak = Math.max(peak, Math.abs(channel[index]));
    const timeMs = currentFrame / sampleRate * 1000;
    if (peak >= 0.022 && timeMs - this.lastDetectionMs >= 140) {
      this.lastDetectionMs = timeMs;
      this.port.postMessage({ timeMs, peak });
    }
    return true;
  }
}

registerProcessor("trainer-loopback-onset", TrainerLoopbackOnsetProcessor);
