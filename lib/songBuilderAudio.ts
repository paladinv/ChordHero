import { loadRecordedAudio } from "./recordedAudio";
import type { SongInstrument, SongCompositionTrack, SongCompositionEvent, SongCompositionMaster } from "./songLibrary";
import { defaultSongBuilderSoundFontProgram, parseSoundFont2, type ParsedSoundFont } from "./songBuilderSoundfont";

const SAMPLE_NOTES = [37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 69, 72, 75, 78, 81, 84, 86];
const sampleFor = (midi: number) => SAMPLE_NOTES.reduce((best, candidate) => Math.abs(candidate - midi) < Math.abs(best - midi) ? candidate : best, SAMPLE_NOTES[0]);

export type SongBuilderAudio = {
  context: AudioContext;
  loadSoundFont: (data: ArrayBuffer, revision?: number) => Promise<void>;
  prepare: (midiNotes: number[], percussion?: boolean, instruments?: SongInstrument[]) => Promise<void>;
  play: (midi: number, when: number, duration: number, instrument: SongInstrument, accent?: boolean, track?: SongCompositionTrack, technique?: SongCompositionEvent["technique"], expression?: SongCompositionEvent & { targetMidi?: number }) => void;
  click: (when: number, accent?: boolean) => void;
  updateMix: (tracks: SongCompositionTrack[], atTime?: number) => void;
  updateMaster: (master?: SongCompositionMaster, atTime?: number) => void;
  stop: () => void;
  close: () => void;
};

type OfflineSongBuilderAudio = Omit<SongBuilderAudio, "context"> & { context: OfflineAudioContext };
export function createSongBuilderAudio(): SongBuilderAudio;
export function createSongBuilderAudio(context: OfflineAudioContext): OfflineSongBuilderAudio;
export function createSongBuilderAudio(provided?: OfflineAudioContext): Omit<SongBuilderAudio, "context"> & { context: AudioContext | OfflineAudioContext } {
  const context = provided ?? new AudioContext();
  const buffers = new Map<number, AudioBuffer | null>();
  const soundFontBuffers = new Map<number, AudioBuffer>();
  const modelledStrings = new Map<string, AudioBuffer>();
  let soundFont: ParsedSoundFont | null = null;
  let soundFontRevision = 0;
  let mutedGuitarBuffer: AudioBuffer | null = null;
  let closedHatBuffer: AudioBuffer | null = null;
  const active = new Set<AudioScheduledSourceNode>();
  const mixers = new Map<string, { volume: GainNode; panner: StereoPannerNode; reverb: GainNode }>();
  const masterInput = context.createGain();
  const lowCut = context.createBiquadFilter(); lowCut.type = "highpass"; lowCut.Q.value = 0.707;
  const low = context.createBiquadFilter(); low.type = "lowshelf"; low.frequency.value = 140;
  const mid = context.createBiquadFilter(); mid.type = "peaking"; mid.frequency.value = 1100; mid.Q.value = 0.8;
  const high = context.createBiquadFilter(); high.type = "highshelf"; high.frequency.value = 6500;
  const compressor = context.createDynamicsCompressor(); compressor.attack.value = 0.012; compressor.release.value = 0.22; compressor.knee.value = 8;
  const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -1; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.08;
  const masterGain = context.createGain();
  masterInput.connect(lowCut); lowCut.connect(low); low.connect(mid); mid.connect(high); high.connect(compressor); compressor.connect(limiter); limiter.connect(masterGain); masterGain.connect(context.destination);
  const mixerFor = (track: SongCompositionTrack) => {
    let bus = mixers.get(track.id);
    if (!bus) {
      const volume = context.createGain(); const panner = context.createStereoPanner(); const convolver = context.createConvolver(); const reverb = context.createGain();
      const impulseLength = Math.max(1, Math.floor(context.sampleRate * 1.1));
      const impulse = context.createBuffer(2, impulseLength, context.sampleRate);
      for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
        const samples = impulse.getChannelData(channel);
        for (let i = 0; i < samples.length; i += 1) samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 2.8;
      }
      convolver.buffer = impulse; volume.connect(panner); volume.connect(convolver); convolver.connect(reverb); reverb.connect(panner); panner.connect(masterInput);
      bus = { volume, panner, reverb }; mixers.set(track.id, bus);
    }
    return bus;
  };
  const trackSource = (source: AudioScheduledSourceNode) => {
    active.add(source);
    source.addEventListener("ended", () => { active.delete(source); source.disconnect(); }, { once: true });
  };
  const load = async (sampleMidi: number) => {
    const cached = buffers.get(sampleMidi);
    if (cached !== undefined) return cached;
    const buffer = await loadRecordedAudio(context, `/samples/guitar/clean/${sampleMidi}.mp3`);
    buffers.set(sampleMidi, buffer);
    return buffer;
  };
  const pluckedString = (midi: number, instrument: SongInstrument, sound: SongCompositionTrack["sound"]) => {
    const key = `${instrument}:${sound ?? "default"}:${midi}`;
    const cached = modelledStrings.get(key);
    if (cached) return cached;
    const sampleRate = context.sampleRate;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const period = Math.max(2, Math.round(sampleRate / frequency));
    const seconds = instrument === "bass" ? 2.8 : 1.65;
    const buffer = context.createBuffer(1, Math.max(period + 2, Math.floor(sampleRate * seconds)), sampleRate);
    const samples = buffer.getChannelData(0);
    const decay = sound === "upright-bass" ? 0.994 : sound === "round-bass" ? 0.997 : 0.996;
    for (let index = 0; index < period; index += 1) samples[index] = (Math.random() * 2 - 1) * (index / period < 0.08 ? 0.72 : 1);
    for (let index = period; index < samples.length; index += 1) {
      const delayed = index - period;
      const previous = delayed === 0 ? period - 1 : delayed - 1;
      samples[index] = ((samples[delayed] + samples[previous]) * 0.5) * decay;
    }
    modelledStrings.set(key, buffer);
    return buffer;
  };
  const getSoundFontSample = (midi: number, instrument: SongInstrument, track?: SongCompositionTrack, velocity = 96) => {
    if (!soundFont || instrument === "percussion") return undefined;
    const program = Math.max(0, Math.min(127, Math.round(track?.soundfontProgram ?? defaultSongBuilderSoundFontProgram(instrument))));
    const zone = soundFont.zones.find((item) => item.program === program && midi >= item.keyLow && midi <= item.keyHigh && velocity >= item.velocityLow && velocity <= item.velocityHigh);
    if (!zone) return undefined;
    const sample = soundFont.samples[zone.sampleIndex];
    if (!sample) return undefined;
    let buffer = soundFontBuffers.get(zone.sampleIndex);
    if (!buffer) {
      const length = sample.end - sample.start;
      if (length <= 0) return undefined;
      buffer = context.createBuffer(1, length, sample.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) channel[index] = soundFont.pcm[sample.start + index] / 32768;
      soundFontBuffers.set(zone.sampleIndex, buffer);
    }
    const rootKey = zone.rootKey ?? sample.rootKey;
    const cents = zone.fineTune + sample.pitchCorrection;
    return { buffer, playbackRate: 2 ** ((midi - rootKey - zone.coarseTune - cents / 100) / 12), loop: (zone.sampleModes & 1) !== 0 && sample.loopEnd > sample.loopStart, loopStart: (sample.loopStart - sample.start) / sample.sampleRate, loopEnd: (sample.loopEnd - sample.start) / sample.sampleRate };
  };
  const playPercussion = (midi: number, when: number, accent: boolean, track?: SongCompositionTrack) => {
    const start = Math.max(context.currentTime, when);
    const output = track ? mixerFor(track).volume : context.destination;
    const level = accent ? 0.32 : 0.24;
    const isKick = midi === 35 || midi === 36;
    const isHat = midi === 42 || midi === 44 || midi === 46;
    const isCymbal = [49, 51, 52, 53, 55, 57, 59].includes(midi);
    const isTom = midi >= 45 && midi <= 50;
    if (midi === 42 && closedHatBuffer) {
      const source = context.createBufferSource();
      const envelope = context.createGain();
      source.buffer = closedHatBuffer;
      source.playbackRate.setValueAtTime(1, start);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(level, start + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);
      source.connect(envelope); envelope.connect(output);
      trackSource(source); source.start(start); source.stop(start + 0.14);
      return;
    }
    if (isKick || isTom) {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const baseFrequency = isKick ? (midi === 35 ? 105 : 130) : 80 + (midi - 45) * 22;
      const decay = isKick ? 0.22 : 0.16;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(baseFrequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(isKick ? 42 : 62, start + decay);
      envelope.gain.setValueAtTime(Math.max(0.0001, level), start);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      oscillator.connect(envelope); envelope.connect(output);
      trackSource(oscillator); oscillator.start(start); oscillator.stop(start + decay + 0.015);
      return;
    }
    const decay = isHat ? midi === 46 ? 0.42 : 0.075 : isCymbal ? 0.55 : 0.16;
    const noiseBuffer = context.createBuffer(1, Math.max(1, Math.floor(context.sampleRate * decay)), context.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) samples[index] = Math.random() * 2 - 1;
    const noise = context.createBufferSource(); noise.buffer = noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = isHat || isCymbal ? "highpass" : "bandpass";
    filter.frequency.value = isHat ? 6500 : isCymbal ? 4200 : midi === 39 ? 1500 : 1900;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(Math.max(0.0001, level * (isCymbal ? 0.65 : 0.85)), start);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
    noise.connect(filter); filter.connect(envelope); envelope.connect(output);
    trackSource(noise); noise.start(start); noise.stop(start + decay);
  };

  return {
    context,
    async loadSoundFont(data, revision = 0) {
      if (soundFont && revision !== 0 && soundFontRevision === revision) return;
      const parsed = parseSoundFont2(data);
      soundFont = parsed;
      soundFontRevision = revision;
      soundFontBuffers.clear();
    },
    updateMix(tracks, atTime = context.currentTime) {
      const solo = tracks.some((track) => track.solo);
      for (const track of tracks) {
        const existing = mixers.has(track.id);
        const bus = mixerFor(track);
        const value = track.muted || solo && !track.solo ? 0 : track.volume ?? 1;
        if(existing) bus.volume.gain.setTargetAtTime(value, atTime, 0.015);
        else bus.volume.gain.setValueAtTime(value, atTime);
        bus.panner.pan.setTargetAtTime(track.pan ?? 0, atTime, 0.015);
        const wet = Math.max(0, Math.min(.28, (track.reverb ?? 0) * .28));
        if (existing) bus.reverb.gain.setTargetAtTime(wet, atTime, .025);
        else bus.reverb.gain.setValueAtTime(wet, atTime);
      }
    },
    updateMaster(master, atTime = context.currentTime) {
      const settings = master ?? { lowCutHz: 20, lowDb: 0, midDb: 0, highDb: 0, compression: 0, limiter: false, outputDb: 0 };
      lowCut.frequency.setTargetAtTime(Math.max(20, Math.min(250, settings.lowCutHz)), atTime, 0.025);
      low.gain.setTargetAtTime(settings.lowDb, atTime, 0.025);
      mid.gain.setTargetAtTime(settings.midDb, atTime, 0.025);
      high.gain.setTargetAtTime(settings.highDb, atTime, 0.025);
      const amount = Math.max(0, Math.min(100, settings.compression)) / 100;
      compressor.threshold.setTargetAtTime(-3 - amount * 30, atTime, 0.025);
      compressor.ratio.setTargetAtTime(1 + amount * 7, atTime, 0.025);
      if (settings.limiter) {
        limiter.threshold.setTargetAtTime(-1, atTime, 0.025);
        limiter.ratio.setTargetAtTime(20, atTime, 0.025);
      } else {
        limiter.threshold.setTargetAtTime(0, atTime, 0.025);
        limiter.ratio.setTargetAtTime(1, atTime, 0.025);
      }
      masterGain.gain.setTargetAtTime(10 ** (settings.outputDb / 20), atTime, 0.025);
    },
    async prepare(midiNotes, percussion = false, instruments) {
      const needsGuitarSamples = !instruments || instruments.some((instrument) => instrument === "guitar" || instrument === "ukulele");
      const samples = needsGuitarSamples ? [...new Set(midiNotes.filter(Number.isFinite).map(sampleFor))] : [];
      await Promise.all([...samples.map(load), ...(needsGuitarSamples ? [loadRecordedAudio(context, "/samples/guitar/muted.mp3").then((buffer) => { mutedGuitarBuffer = buffer; })] : []), ...(percussion ? [loadRecordedAudio(context, "/audio/percussion/hi-hat-close.wav").then((buffer) => { closedHatBuffer = buffer; })] : [])]);
      if (context instanceof AudioContext && context.state === "suspended") await context.resume();
    },
    play(midi, when, duration, instrument, accent = false, track, technique, expression) {
      if (instrument === "percussion") {
        if (!track || !track.muted) playPercussion(midi, when, accent, track);
        return;
      }
      const start = Math.max(context.currentTime, when);
      const end = start + Math.max(0.09, Math.min(64, technique === "palm-mute" ? duration * 0.35 : expression?.articulation === "staccato" ? duration * 0.5 : duration));
      const sampleMidi = sampleFor(midi);
      const synthesized = ["synth", "electric", "organ", "bell", "round-bass", "upright-bass", "soft-piano", "nylon", "overdrive", "chorus", "marimba", "synth-bass"].includes(track?.sound ?? "") || ["violin", "cello", "flute", "clarinet", "trumpet", "alto-sax"].includes(instrument);
      const modeledBass = instrument === "bass" && !["synth-bass", "electric", "overdrive", "organ", "bell", "marimba"].includes(track?.sound ?? "");
      const modeledUkulele = instrument === "ukulele" && !["electric", "synth", "organ", "bell", "overdrive", "chorus", "marimba"].includes(track?.sound ?? "");
      const soundFontSample = getSoundFontSample(midi, instrument, track, Math.round((expression?.velocity ?? 0.75) * 127));
      const buffer = soundFontSample?.buffer ?? (modeledBass || modeledUkulele ? pluckedString(midi, instrument, track?.sound) : instrument === "bass" || instrument === "piano" || instrument === "vocals" || synthesized ? null : track?.sound === "muted" ? mutedGuitarBuffer : buffers.get(sampleMidi));
      const gain = context.createGain();
      const filter = context.createBiquadFilter();
      filter.type = instrument === "vocals" ? "bandpass" : "lowpass";
      const cutoff = track?.sound === "warm" ? 1800 : track?.sound === "bright" || track?.sound === "bell" || track?.sound === "picked" || track?.sound === "steel" ? 10000 : track?.sound === "electric" || track?.sound === "overdrive" ? 3600 : track?.sound === "round-bass" || track?.sound === "synth-bass" ? 520 : track?.sound === "upright-bass" ? 900 : track?.sound === "soft-piano" ? 2400 : track?.sound === "nylon" ? 2600 : track?.sound === "marimba" ? 4300 : track?.sound === "chorus" ? 6200 : track?.sound === "muted" ? 2100 : instrument === "bass" ? 620 : instrument === "ukulele" ? 7600 : instrument === "vocals" ? 1450 : 5400;
      filter.frequency.setValueAtTime(cutoff, start);
      gain.gain.setValueAtTime(0.0001, start);
      const dynamics = { pp: .3, p: .45, mp: .6, mf: .75, f: .9, ff: 1 };
      const intensity = (expression?.velocity ?? .75) / .75 * (expression?.dynamic ? dynamics[expression.dynamic] : 1);
      const target = expression?.targetMidi ?? (technique === "slide" && expression?.slideToFret !== undefined && track && expression.string ? track.tuning[track.tuning.length - expression.string] + track.capo + expression.slideToFret : midi + (expression?.bendSemitones ?? 2));
      const shift = (technique === "hammer-on" || technique === "pull-off") && expression?.targetMidi === undefined ? 0 : target - midi;
      const legato = technique === "hammer-on" || technique === "pull-off";
      const bassTone = track?.sound === "round-bass" || track?.sound === "upright-bass";
      const peak = (accent ? 0.26 : instrument === "bass" ? 0.22 : 0.2) * (legato ? 0.65 : 1) * intensity;
      gain.gain.exponentialRampToValueAtTime(peak, start + (legato ? 0.025 : track?.sound === "soft-piano" ? 0.035 : 0.012));
      if (instrument === "bass" || bassTone) gain.gain.exponentialRampToValueAtTime(0.0001, Math.min(end, start + Math.max(0.16, Math.min(track?.sound === "upright-bass" ? 0.62 : 0.42, duration * (track?.sound === "upright-bass" ? 0.8 : 0.55)))));
      else gain.gain.setTargetAtTime(0.0001, instrument === "piano" || track?.sound === "soft-piano" ? Math.min(end, start + 0.13) : Math.max(start + 0.025, end - 0.12), instrument === "piano" || track?.sound === "soft-piano" ? 0.22 : 0.045);
      filter.connect(gain);
      if (track) gain.connect(mixerFor(track).volume); else gain.connect(context.destination);
      const shaper = track?.sound === "overdrive" ? context.createWaveShaper() : null;
      if (shaper) {
        const curve = new Float32Array(512);
        for (let index = 0; index < curve.length; index += 1) { const x = index * 2 / (curve.length - 1) - 1; curve[index] = Math.max(-1, Math.min(1, x * 5)); }
        shaper.curve = curve; shaper.oversample = "4x"; filter.connect(shaper); shaper.connect(gain);
      } else filter.connect(gain);
      if (buffer) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        const sourceRoot = modeledBass || modeledUkulele ? midi : track?.sound === "muted" ? 69 : sampleMidi;
        source.playbackRate.setValueAtTime(soundFontSample?.playbackRate ?? 2 ** ((midi - sourceRoot) / 12), start);
        if (soundFontSample?.loop) { source.loop = true; source.loopStart = Math.max(0, soundFontSample.loopStart); source.loopEnd = Math.max(source.loopStart + 0.01, soundFontSample.loopEnd); }
        if (technique === "bend" || technique === "slide" || legato) source.playbackRate.exponentialRampToValueAtTime((soundFontSample?.playbackRate ?? 2 ** ((midi - sourceRoot) / 12)) * 2 ** (shift / 12), start + Math.min(0.25, duration / 2));
        if (technique === "vibrato" || track?.sound === "chorus") { const lfo = context.createOscillator(); const depth = context.createGain(); lfo.frequency.value = track?.sound === "chorus" ? 0.7 : 5; depth.gain.value = track?.sound === "chorus" ? 5 : 18; lfo.connect(depth); depth.connect(source.detune); trackSource(lfo); lfo.start(start); lfo.stop(end); }
        source.connect(filter);
        trackSource(source);
        source.start(start);
        source.stop(end + 0.2);
      } else {
        const source = context.createOscillator();
        source.type = track?.sound === "round-bass" || track?.sound === "soft-piano" || track?.sound === "nylon" || track?.sound === "marimba" ? "sine" : track?.sound === "upright-bass" ? "triangle" : track?.sound === "electric" || track?.sound === "overdrive" || track?.sound === "synth-bass" || instrument === "vocals" || instrument === "bass" ? "sawtooth" : track?.sound === "organ" ? "square" : track?.sound === "bell" ? "sine" : "triangle";
        source.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), start);
        if (technique === "bend" || technique === "slide" || legato) source.frequency.exponentialRampToValueAtTime(440 * 2 ** ((midi - 69 + shift) / 12), start + Math.min(0.25, duration / 2));
        if (technique === "vibrato" || track?.sound === "chorus") { const lfo = context.createOscillator(); const depth = context.createGain(); lfo.frequency.value = track?.sound === "chorus" ? 0.7 : 5; depth.gain.value = track?.sound === "chorus" ? 5 : 18; lfo.connect(depth); depth.connect(source.detune); trackSource(lfo); lfo.start(start); lfo.stop(end); }
        source.connect(filter);
        trackSource(source);
        source.start(start);
        source.stop(end + 0.03);
        if (instrument === "vocals") {
          const overtone = context.createOscillator();
          const overtoneGain = context.createGain();
          overtone.type = "triangle";
          overtone.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12) * 2, start);
          overtone.detune.setValueAtTime(7, start);
          overtoneGain.gain.setValueAtTime(0.0001, start);
          overtoneGain.gain.exponentialRampToValueAtTime(0.035 * intensity, start + 0.035);
          overtoneGain.gain.setTargetAtTime(0.0001, Math.max(start + 0.05, end - 0.12), 0.08);
          overtone.connect(filter);
          trackSource(overtone);
          overtone.start(start);
          overtone.stop(end + 0.03);
        }
        if (instrument === "piano" || track?.sound === "bell") {
          const overtone = context.createOscillator();
          const overtoneGain = context.createGain();
          overtone.type = "triangle";
          overtone.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12) * 2.01, start);
          overtoneGain.gain.setValueAtTime(0.0001, start);
          overtoneGain.gain.exponentialRampToValueAtTime(0.045 * intensity, start + 0.012);
          overtoneGain.gain.exponentialRampToValueAtTime(0.0001, Math.max(start + 0.02, Math.min(end, start + (track?.sound === "bell" ? .95 : .65))));
          overtone.connect(overtoneGain);
          overtoneGain.connect(track ? mixerFor(track).volume : context.destination);
          trackSource(overtone);
          overtone.start(start);
          overtone.stop(Math.max(start + 0.02, end));
        }
      }
    },
    click(when, accent = false) {
      const start = Math.max(context.currentTime, when);
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(accent ? 1180 : 820, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.13, start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.06);
      oscillator.connect(gain);
      gain.connect(context.destination);
      trackSource(oscillator);
      oscillator.start(start);
      oscillator.stop(start + 0.07);
    },
    stop() {
      active.forEach((source) => { try { source.stop(); } catch { /* already finished */ } });
      active.clear();
    },
    close() {
      active.forEach((source) => { try { source.stop(); } catch { /* already finished */ } });
      active.clear();
      if (context instanceof AudioContext) void context.close();
    },
  };
}
