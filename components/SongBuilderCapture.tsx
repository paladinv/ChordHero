"use client";

import { useEffect, useRef, useState } from "react";
import type { SongComposition, SongCompositionTrack } from "@/lib/songLibrary";
import { analyzeSongAudio, estimateSongPitch, estimateSongPitchWithConfidence, estimateSongPitches, songPitchName, suggestAudioReferenceArrangement, type AudioReferenceSection, type AudioSongAnalysis } from "@/lib/songBuilderPitch";
import { songBuilderDrumName } from "@/lib/songBuilder";

type MidiMessage = { data: Uint8Array };
type MidiInputPort = { id: string; name?: string; onmidimessage: ((event: MidiMessage) => void) | null };
type MidiAccessLike = { inputs: { values: () => IterableIterator<MidiInputPort> }; onstatechange: (() => void) | null };
export type CapturedSongNote = { pitch: number | number[]; startBeat: number; durationBeats: number; velocity: number; sectionId: string; trackId: string; measureIndex: number };
export type CapturedSongChord = { chord: string; startBeat: number; durationBeats: number; confidence: number };
type Props = {
  composition: SongComposition;
  sectionId: string;
  track: SongCompositionTrack;
  measureIndex: number;
  startBeat: number;
  onCapture: (note: CapturedSongNote) => void;
  onChordSuggestions: (chords: CapturedSongChord[]) => void;
  onAudioAnalysis: (analysis: Pick<AudioSongAnalysis, "key" | "meter"> & { bpm: number }) => void;
  onMessage: (message: string) => void;
  onTempoDetected?: (bpm: number) => void;
  onTempoMapDetected?: (map: Array<{ startSeconds: number; bpm: number }>, baseBpm: number) => void;
  onReferenceArrangement?: (sections: AudioReferenceSection[], key: string, meter: string) => void;
};

type TranscribedNote = { pitch: number; startSeconds: number; durationSeconds: number; confidence?: number; stability?: number };
type MidiDraftNote = { id: string; pitch: number; startBeat: number; durationBeats: number; velocity: number; sectionId: string; trackId: string; measureIndex: number };
type QuantizeChoice = "off" | "composition" | "quarter" | "eighth" | "triplet" | "sixteenth";

function estimateTempoFromEnvelope(energies: number[], frameSeconds: number) {
  if (energies.length < 24 || frameSeconds <= 0) return null;
  const flux = energies.map((value, index) => Math.max(0, value - (energies[index - 1] ?? 0)));
  let best = { bpm: 0, score: 0 };
  for (let bpm = 50; bpm <= 200; bpm += 1) {
    const lag = Math.round(60 / bpm / frameSeconds);
    if (lag < 2 || lag >= flux.length / 2) continue;
    let score = 0;
    let energy = 0;
    for (let index = lag; index < flux.length; index += 1) {
      score += flux[index] * flux[index - lag];
      energy += flux[index] * flux[index];
    }
    const normalized = score / Math.max(1e-9, energy);
    if (normalized > best.score) best = { bpm, score: normalized };
  }
  return best.score >= 0.08 ? best.bpm : null;
}

function quantizeBeat(value: number, choice: QuantizeChoice, subdivision: number) {
  if (choice === "off") return Math.max(0, Number(value.toFixed(3)));
  const step = choice === "composition" ? 4 / subdivision : choice === "quarter" ? 1 : choice === "eighth" ? 0.5 : choice === "triplet" ? 1 / 3 : 0.25;
  return Math.max(0, Number((Math.round(value / step) * step).toFixed(3)));
}

export default function SongBuilderCapture({ composition, sectionId, track, measureIndex, startBeat, onCapture, onChordSuggestions, onAudioAnalysis, onMessage, onTempoDetected, onTempoMapDetected, onReferenceArrangement }: Props) {
  const [inputs, setInputs] = useState<Array<{ id: string; name: string }>>([]);
  const [inputId, setInputId] = useState("");
  const [midiReady, setMidiReady] = useState(false);
  const [midiArmed, setMidiArmed] = useState(false);
  const [midiDraft, setMidiDraft] = useState<MidiDraftNote[]>([]);
  const [midiStatus, setMidiStatus] = useState("Connect a MIDI keyboard or controller to record a part.");
  const [micActive, setMicActive] = useState(false);
  const [micStatus, setMicStatus] = useState("Microphone is off.");
  const [micMode, setMicMode] = useState<"melody" | "chords">("melody");
  const [micTranscription, setMicTranscription] = useState<TranscribedNote[]>([]);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreview, setAudioPreview] = useState("");
  const [waveform, setWaveform] = useState<number[]>([]);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioPosition, setAudioPosition] = useState(0);
  const [audioRegionStart, setAudioRegionStart] = useState(0);
  const [audioRegionEnd, setAudioRegionEnd] = useState(0);
  const [previewingRegion, setPreviewingRegion] = useState(false);
  const [detectedTempo, setDetectedTempo] = useState<number | null>(null);
  const [tempoMapSuggestions, setTempoMapSuggestions] = useState<Array<{ startSeconds: number; bpm: number }>>([]);
  const [referenceArrangement, setReferenceArrangement] = useState<AudioReferenceSection[]>([]);
  const [audioAnalysis, setAudioAnalysis] = useState<AudioSongAnalysis | null>(null);
  const [transcription, setTranscription] = useState<TranscribedNote[]>([]);
  const [transcriptionMode, setTranscriptionMode] = useState<"melody" | "polyphonic" | "bass" | "vocals" | "drums">("melody");
  const [quantize, setQuantize] = useState<QuantizeChoice>("composition");
  const [transcribing, setTranscribing] = useState(false);
  const [transcriptionStatus, setTranscriptionStatus] = useState("Choose a recording up to four minutes to suggest a full-song map, chords, key, meter, and tempo.");
  const selectedRegionSeconds = Math.max(0, (audioRegionEnd > audioRegionStart ? audioRegionEnd : audioDuration) - audioRegionStart);
  const accessRef = useRef<MidiAccessLike | null>(null);
  const activeNotes = useRef(new Map<number, { at: number; velocity: number }>());
  const captureStart = useRef({ at: 0, beat: 0, sectionId, trackId: track.id, measureIndex });
  const onCaptureRef = useRef(onCapture);
  const beatSecondsRef = useRef(60 / composition.bpm);
  const subdivisionRef = useRef(composition.subdivision);
  const quantizeRef = useRef(quantize);
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const micTranscriptionRef = useRef<TranscribedNote[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const currentMicNote = useRef<{ pitch: number; at: number; velocity: number } | null>(null);
  const candidatePitch = useRef<{ pitch: number | null; count: number } | null>(null);
  const candidateChordPitches = useRef(new Map<number, number>());
  const activeChordPitches = useRef(new Map<number, { at: number; frames: number }>());

  onCaptureRef.current = onCapture;
  beatSecondsRef.current = 60 / (composition.bpm || 90);
  subdivisionRef.current = composition.subdivision;
  quantizeRef.current = quantize;

  const commit = (pitch: number, at: number, end: number, velocity: number) => {
    const rawStart = captureStart.current.beat + (at - captureStart.current.at) / 1000 / beatSecondsRef.current;
    const rawEnd = captureStart.current.beat + (end - captureStart.current.at) / 1000 / beatSecondsRef.current;
    const choice = quantizeRef.current;
    const start = quantizeBeat(rawStart, choice, subdivisionRef.current);
    const finish = quantizeBeat(rawEnd, choice, subdivisionRef.current);
    const minimum = choice === "off" ? 0.0625 : choice === "composition" ? 4 / subdivisionRef.current : choice === "quarter" ? 1 : choice === "eighth" ? 0.5 : choice === "triplet" ? 1 / 3 : 0.25;
    setMidiDraft((current) => [...current, { id: crypto.randomUUID(), pitch, startBeat: start, durationBeats: Math.max(minimum, finish - start), velocity: Math.max(0.05, Math.min(1, velocity)), sectionId: captureStart.current.sectionId, trackId: captureStart.current.trackId, measureIndex: captureStart.current.measureIndex }].slice(-256));
  };

  useEffect(() => () => { if (audioPreview) URL.revokeObjectURL(audioPreview); }, [audioPreview]);

  function chooseAudio(file?: File) {
    if (audioPreview) URL.revokeObjectURL(audioPreview);
    setAudioFile(file ?? null);
    setTranscription([]);
    setWaveform([]);
    setDetectedTempo(null);
    setTempoMapSuggestions([]);
    setReferenceArrangement([]);
    setAudioAnalysis(null);
    setAudioDuration(0);
    setAudioPosition(0);
    setAudioRegionStart(0);
    setAudioRegionEnd(0);
    setPreviewingRegion(false);
    setAudioPreview(file ? URL.createObjectURL(file) : "");
    setTranscriptionStatus(file ? `${file.name} selected. Audio will be analyzed locally in this browser.` : "Choose a recording up to four minutes to suggest a full-song map, chords, key, meter, and tempo.");
  }

  async function analyzeAudio() {
    if (!audioFile) return;
    if (audioFile.size > 25_000_000) { setTranscriptionStatus("Choose an audio file smaller than 25 MB."); return; }
    if (typeof AudioContext === "undefined") { setTranscriptionStatus("Audio analysis is unavailable in this browser."); return; }
    setTranscribing(true);
    setTranscriptionStatus("Analyzing pitch locally…");
    let context: AudioContext | undefined;
    try {
      context = new AudioContext();
      const decoded = await context.decodeAudioData(await audioFile.arrayBuffer());
      if (decoded.duration > 240) throw new Error("Choose a recording up to four minutes long for full-song analysis.");
      const channel = decoded.getChannelData(0);
      const regionStart = Math.max(0, Math.min(decoded.duration, audioRegionStart));
      const regionEnd = audioRegionEnd > regionStart ? Math.min(decoded.duration, audioRegionEnd) : decoded.duration;
      if (regionEnd - regionStart < 0.12) throw new Error("Choose an analysis region at least 0.12 seconds long.");
      const firstSample = Math.floor(regionStart * decoded.sampleRate);
      const lastSample = Math.floor(regionEnd * decoded.sampleRate);
      const regionSamples = lastSample - firstSample;
      const windowSize = Math.min(8192, 2 ** Math.floor(Math.log2(regionSamples)));
      if (windowSize < 1024) throw new Error("Choose a recording at least a fraction of a second long.");
      const hop = Math.max(1024, Math.floor(windowSize / 2));
      const frame = new Float32Array(windowSize);
      const candidates: Array<{ pitch: number | null; confidence: number; pitches: number[]; at: number; energy: number; drumPitch: number }> = [];
      const frameStride = decoded.duration > 30 ? Math.max(1, Math.round(0.36 * decoded.sampleRate / hop)) : 1;
      for (let offset = firstSample; offset + windowSize <= lastSample; offset += hop * frameStride) {
        frame.set(channel.subarray(offset, offset + windowSize));
        let energy = 0;
        for (const sample of frame) energy += sample * sample;
        const fullSongPass = regionEnd - regionStart > 30;
        const shouldEstimatePitch = !fullSongPass && ["melody", "bass", "vocals"].includes(transcriptionMode);
        const estimate = shouldEstimatePitch ? estimateSongPitchWithConfidence(frame, decoded.sampleRate) : null;
        const spectrumPitches = transcriptionMode === "polyphonic" || fullSongPass ? estimateSongPitches(frame, decoded.sampleRate) : [];
        let low = 0; let mid = 0; let lowEnergy = 0; let midEnergy = 0; let highEnergy = 0;
        const lowAlpha = 1 - Math.exp(-2 * Math.PI * 150 / decoded.sampleRate);
        const midAlpha = 1 - Math.exp(-2 * Math.PI * 1800 / decoded.sampleRate);
        for (const sample of frame) { low += lowAlpha * (sample - low); mid += midAlpha * (sample - mid); lowEnergy += low * low; midEnergy += (mid - low) ** 2; highEnergy += (sample - mid) ** 2; }
        const drumPitch = lowEnergy > midEnergy * 1.15 && lowEnergy > highEnergy * 0.8 ? 36 : highEnergy > midEnergy * 1.1 ? 42 : 38;
        const pitch = estimate?.pitch ?? null;
        const inRange = transcriptionMode === "bass" ? pitch !== null && pitch >= 28 && pitch <= 67 : transcriptionMode === "vocals" ? pitch !== null && pitch >= 48 && pitch <= 88 : true;
        candidates.push({ pitch: inRange ? pitch : null, confidence: estimate?.confidence ?? 0, pitches: spectrumPitches, at: offset / decoded.sampleRate, energy: Math.sqrt(energy / frame.length), drumPitch });
      }
      const buckets = 180;
      const points = Array.from({ length: buckets }, (_, index) => {
        const from = Math.floor(index * channel.length / buckets);
        const to = Math.max(from + 1, Math.floor((index + 1) * channel.length / buckets));
        let peak = 0;
        for (let sample = from; sample < Math.min(channel.length, to); sample += 1) peak = Math.max(peak, Math.abs(channel[sample]));
        return peak;
      });
      setWaveform(points);
      setAudioDuration(decoded.duration);
      const frameSeconds = hop * frameStride / decoded.sampleRate;
      const tempoEstimate = estimateTempoFromEnvelope(candidates.map((item) => item.energy), frameSeconds);
      setDetectedTempo(tempoEstimate);
      const tempoWindows: Array<{ startSeconds: number; bpm: number }> = [];
      let previousWindowTempo: number | null = null;
      for (let windowStart = 0; windowStart < regionEnd - regionStart; windowStart += 4) {
        const windowEnd = Math.min(regionEnd, regionStart + windowStart + 4);
        const windowCandidates = candidates.filter((item) => item.at >= regionStart + windowStart && item.at < windowEnd);
        const estimate = estimateTempoFromEnvelope(windowCandidates.map((item) => item.energy), frameSeconds);
        if (estimate && (previousWindowTempo === null || Math.abs(estimate - previousWindowTempo) >= 5)) {
          tempoWindows.push({ startSeconds: Number(windowStart.toFixed(2)), bpm: estimate });
          previousWindowTempo = estimate;
        }
      }
      setTempoMapSuggestions(tempoWindows);
      const analysis = transcriptionMode !== "drums" && tempoEstimate ? analyzeSongAudio(candidates.map((item) => ({ at: item.at - regionStart, pitches: item.pitches.length ? item.pitches : item.pitch === null ? [] : [item.pitch], energy: item.energy })), tempoEstimate) : null;
      setAudioAnalysis(analysis);
      setReferenceArrangement(analysis ? suggestAudioReferenceArrangement({ analysis, durationSeconds: regionEnd - regionStart, bpm: tempoEstimate ?? composition.bpm, tempoMap: tempoWindows }) : []);
      const notes: TranscribedNote[] = [];
      if (transcriptionMode === "polyphonic") {
        const active = new Map<number, { startSeconds: number; frames: number }>();
        const finish = (pitch: number, end: number) => { const note = active.get(pitch); if (note && note.frames >= 2 && end - note.startSeconds >= 0.09) notes.push({ pitch, startSeconds: note.startSeconds, durationSeconds: end - note.startSeconds, stability: note.frames }); active.delete(pitch); };
        for (const frameCandidate of candidates) {
          const present = new Set(frameCandidate.pitches);
          for (const pitch of [...active.keys()]) if (!present.has(pitch)) finish(pitch, frameCandidate.at);
          for (const pitch of present) {
            const note = active.get(pitch);
            if (note) note.frames += 1;
            else active.set(pitch, { startSeconds: frameCandidate.at, frames: 1 });
          }
        }
        for (const pitch of [...active.keys()]) finish(pitch, regionEnd);
      } else if (transcriptionMode === "drums") {
        const baseline = candidates.map((item) => item.energy).sort((left, right) => left - right)[Math.floor(candidates.length * 0.55)] ?? 0;
        let lastOnset = -1;
        for (let index = 1; index < candidates.length - 1; index += 1) {
          const previous = candidates[index - 1]; const current = candidates[index]; const next = candidates[index + 1];
          if (current.energy < Math.max(0.006, baseline * 1.25) || current.energy < previous.energy * 1.28 || current.energy < next.energy || current.at - lastOnset < 0.08) continue;
          notes.push({ pitch: current.drumPitch, startSeconds: current.at, durationSeconds: Math.max(0.08, hop / decoded.sampleRate), stability: Math.round(current.energy / Math.max(0.001, baseline)) });
          lastOnset = current.at;
        }
      } else {
        const state: { active: { pitch: number; startSeconds: number; frames: number; confidenceTotal: number } | null } = { active: null };
        const finish = (end: number) => { const active = state.active; if (active && active.frames >= 2 && end - active.startSeconds >= 0.09) notes.push({ pitch: active.pitch, startSeconds: active.startSeconds, durationSeconds: end - active.startSeconds, confidence: active.confidenceTotal / active.frames }); state.active = null; };
        for (let index = 0; index < candidates.length; index += 1) {
          const current = candidates[index];
          const next = candidates[index + 1];
          const stable = current.pitch !== null && next?.pitch === current.pitch ? current.pitch : null;
          const active = state.active;
          const activePitch: number | undefined = active?.pitch;
          if (stable !== null && activePitch !== stable) { finish(current.at); state.active = { pitch: stable, startSeconds: current.at, frames: 1, confidenceTotal: current.confidence }; }
          else if (stable !== null && active) { active.frames += 1; active.confidenceTotal += current.confidence; }
          else if (active && current.pitch !== active.pitch) finish(current.at);
        }
        finish(regionEnd);
      }
      notes.sort((left, right) => left.startSeconds - right.startSeconds || left.pitch - right.pitch);
      setTranscription(regionEnd - regionStart > 30 ? [] : notes);
      const tempoText = tempoEstimate;
      setTranscriptionStatus(regionEnd - regionStart > 30 ? `Full-song analysis is ready. Review the chord and section map below.${tempoText ? ` Beat estimate: about ${tempoText} BPM.` : ""}` : notes.length ? `${notes.length} ${transcriptionMode === "polyphonic" ? "pitch" : transcriptionMode === "drums" ? "drum hit" : "note"} suggestions found. Review pitch and timing before adding them.${tempoText ? ` Beat estimate: about ${tempoText} BPM.` : ""}` : `No clear ${transcriptionMode === "polyphonic" ? "pitches" : transcriptionMode === "drums" ? "drum transients" : "single-note line"} detected. Try a cleaner recording or the other analysis mode.`);
    } catch (error) {
      setTranscriptionStatus(error instanceof Error ? error.message : "Could not decode this audio file.");
    } finally {
      await context?.close().catch(() => undefined);
      setTranscribing(false);
    }
  }

  function importTranscription() {
    const beatSeconds = 60 / (composition.bpm || 90);
    const groups: TranscribedNote[][] = [];
    for (const note of transcription) {
      const current = groups.at(-1);
      if (transcriptionMode === "polyphonic" && current && Math.abs(current[0].startSeconds - note.startSeconds) <= 0.09) current.push(note);
      else groups.push([note]);
    }
    for (const group of groups) {
      const note = group[0];
      const alignedStartSeconds = Math.max(0, note.startSeconds - audioRegionStart - (audioAnalysis?.downbeatSeconds ?? 0));
      const noteStartBeat = quantizeBeat(startBeat + alignedStartSeconds / beatSeconds, quantize, composition.subdivision);
      const noteEndBeat = quantizeBeat(startBeat + (alignedStartSeconds + note.durationSeconds) / beatSeconds, quantize, composition.subdivision);
      const minimum = quantize === "off" ? 0.0625 : quantize === "composition" ? 4 / composition.subdivision : quantize === "quarter" ? 1 : quantize === "eighth" ? 0.5 : quantize === "triplet" ? 1 / 3 : 0.25;
      onCapture({ pitch: group.length > 1 ? group.map((item) => item.pitch) : note.pitch, startBeat: noteStartBeat, durationBeats: Math.max(minimum, noteEndBeat - noteStartBeat), velocity: 0.72, sectionId, trackId: track.id, measureIndex });
    }
    setTranscriptionStatus(`${transcription.length} note suggestions added to ${track.name}.`);
    setTranscription([]);
  }

  function importChordSuggestions() {
    if (!audioAnalysis?.chords.length || !detectedTempo) return;
    const beatSeconds = 60 / detectedTempo;
    onChordSuggestions(audioAnalysis.chords.map((item) => ({ chord: item.chord, startBeat: startBeat + Math.max(0, item.startSeconds - (audioAnalysis.downbeatSeconds ?? 0)) / beatSeconds, durationBeats: Math.max(.25, item.durationSeconds / beatSeconds), confidence: item.confidence })));
    setTranscriptionStatus(`${audioAnalysis.chords.length} chord suggestions added to ${track.name}. Review the voicings and timing.`);
  }

  function updateMidiDraft(id: string, patch: Partial<Omit<MidiDraftNote, "id">>) {
    setMidiDraft((current) => current.map((note) => note.id !== id ? note : {
      ...note,
      ...patch,
      pitch: Math.max(0, Math.min(127, Math.round(patch.pitch ?? note.pitch))),
      startBeat: Math.max(0, Number((patch.startBeat ?? note.startBeat).toFixed(3))),
      durationBeats: Math.max(0.0625, Number((patch.durationBeats ?? note.durationBeats).toFixed(3))),
      velocity: Math.max(0.05, Math.min(1, patch.velocity ?? note.velocity)),
    }));
  }

  function addMidiTake() {
    if (!midiDraft.length) return;
    for (const note of midiDraft) onCaptureRef.current({ pitch: note.pitch, startBeat: note.startBeat, durationBeats: note.durationBeats, velocity: note.velocity, sectionId: note.sectionId, trackId: note.trackId, measureIndex: note.measureIndex });
    const count = midiDraft.length;
    setMidiDraft([]);
    setMidiStatus(`${count} reviewed MIDI ${count === 1 ? "note" : "notes"} added to ${track.name}.`);
  }

  function previewSuggestion(atSeconds: number) {
    const player = audioRef.current;
    if (!player) return;
    player.currentTime = Math.max(0, Math.min(audioDuration, atSeconds));
    setAudioPosition(player.currentTime);
    void player.play().catch(() => setTranscriptionStatus("Audio preview could not start. Use the player controls to try again."));
  }

  function previewAudioRegion() {
    const player = audioRef.current;
    if (!player) return;
    const end = audioRegionEnd > audioRegionStart ? Math.min(audioDuration, audioRegionEnd) : audioDuration;
    player.currentTime = Math.max(0, Math.min(audioRegionStart, end));
    setAudioPosition(player.currentTime);
    setPreviewingRegion(true);
    void player.play().catch(() => { setPreviewingRegion(false); setTranscriptionStatus("Audio preview could not start. Use the player controls to try again."); });
  }

  function clearAudioResults(message: string) {
    setAudioAnalysis(null);
    setDetectedTempo(null);
    setTempoMapSuggestions([]);
    setReferenceArrangement([]);
    setTranscription([]);
    setTranscriptionStatus(message);
  }

  function importMicTranscription() {
    const beatSeconds = 60 / (composition.bpm || 90);
    const groups: TranscribedNote[][] = [];
    for (const note of [...micTranscription].sort((left, right) => left.startSeconds - right.startSeconds || left.pitch - right.pitch)) {
      const current = groups.at(-1);
      if (micMode === "chords" && current && Math.abs(current[0].startSeconds - note.startSeconds) <= 0.11) current.push(note);
      else groups.push([note]);
    }
    for (const group of groups) {
      const note = group[0];
      const noteStartBeat = quantizeBeat(startBeat + note.startSeconds / beatSeconds, quantize, composition.subdivision);
      const noteEndBeat = quantizeBeat(startBeat + (note.startSeconds + note.durationSeconds) / beatSeconds, quantize, composition.subdivision);
      const minimum = quantize === "off" ? 0.0625 : quantize === "composition" ? 4 / composition.subdivision : quantize === "quarter" ? 1 : quantize === "eighth" ? 0.5 : quantize === "triplet" ? 1 / 3 : 0.25;
      onCapture({ pitch: group.length > 1 ? group.map((item) => item.pitch) : note.pitch, startBeat: noteStartBeat, durationBeats: Math.max(minimum, noteEndBeat - noteStartBeat), velocity: 0.72, sectionId, trackId: track.id, measureIndex });
    }
    const count = micTranscription.length;
    setMicTranscription([]);
    micTranscriptionRef.current = [];
    setMicStatus(`${count} reviewed ${micMode === "chords" ? "pitch tones" : "notes"} added to ${track.name}.`);
  }

  async function connectMidi() {
    const request = (navigator as Navigator & { requestMIDIAccess?: (options?: { sysex: boolean }) => Promise<MidiAccessLike> }).requestMIDIAccess;
    if (!request) { onMessage("This browser does not support MIDI input. Try a Chromium-based browser over HTTPS or localhost."); return; }
    try {
      const access = await request.call(navigator, { sysex: false });
      accessRef.current = access;
      const refresh = () => {
        const next = [...access.inputs.values()].map((input) => ({ id: input.id, name: input.name || "MIDI device" }));
        setInputs(next);
        setInputId((current) => next.some((input) => input.id === current) ? current : next[0]?.id ?? "");
      };
      access.onstatechange = refresh;
      refresh();
      setMidiReady(true);
      onMessage("MIDI input is ready. Arm capture, then play notes on your connected device.");
    } catch {
      onMessage("MIDI access was unavailable. Check browser permission and the connected device.");
    }
  }

  useEffect(() => {
    const input = [...(accessRef.current?.inputs.values() ?? [])].find((item) => item.id === inputId);
    if (!input) return;
    input.onmidimessage = ({ data }) => {
      if (!midiArmed || data.length < 3) return;
      const command = data[0] & 0xf0;
      const pitch = data[1];
      const velocity = data[2] / 127;
      const now = performance.now();
      if (command === 0x90 && velocity > 0) {
        activeNotes.current.set(pitch, { at: now, velocity });
      } else if (command === 0x80 || command === 0x90 && velocity === 0) {
        const active = activeNotes.current.get(pitch);
        if (active) { commit(pitch, active.at, now, active.velocity); activeNotes.current.delete(pitch); }
      }
    };
    return () => { input.onmidimessage = null; };
  }, [inputId, midiArmed, startBeat, composition.bpm, composition.subdivision]);

  function endMidiCapture() {
    const now = performance.now();
    activeNotes.current.forEach((note, pitch) => commit(pitch, note.at, now, note.velocity));
    activeNotes.current.clear();
    setMidiArmed(false);
    setMidiStatus("MIDI capture stopped. Review the staged notes, then add or discard this take.");
  }

  function armMidiCapture() {
    activeNotes.current.clear();
    captureStart.current = { at: performance.now(), beat: startBeat, sectionId, trackId: track.id, measureIndex };
    setMidiArmed(true);
    setMidiStatus(`Capturing into ${track.name} from beat ${startBeat + 1}. Any previously staged notes remain in this review.`);
  }

  function finishMicNote(at = performance.now()) {
    const current = currentMicNote.current;
    if (current && at - current.at >= 70) {
      const startSeconds = Math.max(0, (current.at - captureStart.current.at) / 1000);
      const durationSeconds = Math.max(0.08, (at - current.at) / 1000);
      const next = [...micTranscriptionRef.current, { pitch: current.pitch, startSeconds, durationSeconds }].slice(-256);
      micTranscriptionRef.current = next;
      setMicTranscription(next);
    }
    currentMicNote.current = null;
  }

  function finishChordMicPitch(pitch: number, at: number) {
    const active = activeChordPitches.current.get(pitch);
    if (active && active.frames >= 2 && at - active.at >= 70) {
      const next = [...micTranscriptionRef.current, { pitch, startSeconds: Math.max(0, (active.at - captureStart.current.at) / 1000), durationSeconds: Math.max(0.08, (at - active.at) / 1000) }].slice(-256);
      micTranscriptionRef.current = next;
      setMicTranscription(next);
    }
    activeChordPitches.current.delete(pitch);
  }

  async function startMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") { setMicStatus("Microphone capture is unavailable in this browser."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      streamRef.current = stream;
      contextRef.current = context;
      analyserRef.current = analyser;
      captureStart.current = { at: performance.now(), beat: startBeat, sectionId, trackId: track.id, measureIndex };
      currentMicNote.current = null;
      activeChordPitches.current.clear();
      micTranscriptionRef.current = [];
      setMicTranscription([]);
      candidatePitch.current = null;
      candidateChordPitches.current.clear();
      setMicActive(true);
      setMicStatus(`Listening for ${micMode === "chords" ? "simultaneous chord tones" : "a single-note melody"}. Stop within 15 seconds to review the captured pitches before adding them. Audio stays in this browser and is not saved.`);
      const samples = new Float32Array(analyser.fftSize);
      micTimerRef.current = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const now = performance.now();
        if (now - captureStart.current.at >= 15_000) { stopMicrophone(); return; }
        if (micMode === "chords") {
          const detected = estimateSongPitches(samples, context.sampleRate, 6);
          const present = new Set(detected);
          for (const pitch of [...activeChordPitches.current.keys()]) if (!present.has(pitch)) finishChordMicPitch(pitch, now - 40);
          for (const pitch of [...candidateChordPitches.current.keys()]) if (!present.has(pitch)) candidateChordPitches.current.delete(pitch);
          for (const pitch of present) {
            const frames = (candidateChordPitches.current.get(pitch) ?? 0) + 1;
            candidateChordPitches.current.set(pitch, frames);
            if (frames < 2) continue;
            const active = activeChordPitches.current.get(pitch);
            if (active) active.frames += 1;
            else activeChordPitches.current.set(pitch, { at: now - 80, frames: 2 });
          }
          const activeLabels = [...activeChordPitches.current.keys()].map(songPitchName);
          if (activeLabels.length) setMicStatus(`Hearing ${activeLabels.join(" · ")} · keep the chord steady, then release. Review the grouped notes before adding them.`);
          return;
        }
        const detected = estimateSongPitch(samples, context.sampleRate);
        const previous = candidatePitch.current;
        candidatePitch.current = { pitch: detected, count: previous?.pitch === detected ? (previous.count + 1) : 1 };
        const stable = candidatePitch.current.count >= 2 ? detected : null;
        const active = currentMicNote.current;
        if (stable !== null && active?.pitch !== stable) {
          finishMicNote(now);
          currentMicNote.current = { pitch: stable, at: now - 80, velocity: 0.72 };
          setMicStatus(`Detected ${songPitchName(stable)} · play one note at a time.`);
        } else if (stable === null && active && now - active.at > 180) {
          finishMicNote(now - 100);
        }
      }, 80);
    } catch {
      setMicStatus("Microphone permission was denied or the input device could not be opened.");
    }
  }

  function stopMicrophone() {
    if (micTimerRef.current !== null) window.clearInterval(micTimerRef.current);
    micTimerRef.current = null;
    finishMicNote();
    for (const pitch of [...activeChordPitches.current.keys()]) finishChordMicPitch(pitch, performance.now());
    const count = micTranscriptionRef.current.length;
    streamRef.current?.getTracks().forEach((item) => item.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    analyserRef.current = null;
    setMicActive(false);
    setMicStatus(count ? `${count} live note suggestions ready for review. They have not been added to the composition yet.` : "Microphone is off. No clear notes were captured.");
  }

  useEffect(() => () => {
    const now = performance.now();
    activeNotes.current.clear();
    currentMicNote.current = null;
    accessRef.current && (accessRef.current.onstatechange = null);
    if (micTimerRef.current !== null) window.clearInterval(micTimerRef.current);
    streamRef.current?.getTracks().forEach((item) => item.stop());
    void contextRef.current?.close();
  }, []);

  return <details className="builder-capture" data-tool="compose">
      <summary>Enter notes from an instrument or microphone</summary>
    <p>MIDI capture records note timing, pitch, and velocity. Audio-file analysis can suggest a melody or several simultaneous pitches. Captured notes are added to {track.name} starting at the selected beat.</p>
    <div className="builder-capture-settings">
      <label>Capture timing<select value={quantize} onChange={(event) => setQuantize(event.target.value as QuantizeChoice)}><option value="composition">Snap to composition grid</option><option value="quarter">Quarter notes</option><option value="eighth">Eighth notes</option><option value="triplet">Triplets</option><option value="sixteenth">Sixteenth notes</option><option value="off">Keep detected timing</option></select></label>
      <p className="song-builder-muted">This affects MIDI capture and imported audio suggestions. You can change it before adding a transcription.</p>
    </div>
    <div className="song-builder-fields">
      <div className="builder-capture-control">
        <strong>Keyboard or MIDI instrument</strong>
        <p className="song-builder-muted">Capture a pass at the selected beat, then review and edit it before adding it to the score.</p>
        <div className="builder-inline-actions"><button className="btn" type="button" onClick={() => void connectMidi()}>{midiReady ? "Refresh MIDI devices" : "Connect MIDI"}</button>
          {inputs.length ? <label>MIDI input<select value={inputId} onChange={(event) => setInputId(event.target.value)}>{inputs.map((input) => <option value={input.id} key={input.id}>{input.name}</option>)}</select></label> : <span className="song-builder-muted">{midiReady ? "No MIDI devices found." : "Not connected"}</span>}
          <button className="btn primary" type="button" disabled={!inputs.length} aria-pressed={midiArmed} onClick={() => midiArmed ? endMidiCapture() : armMidiCapture()}>{midiArmed ? "Stop MIDI capture" : "Arm MIDI capture"}</button>
        </div>
        <span className="song-builder-muted" role="status" aria-live="polite">{midiStatus}</span>
        {midiDraft.length ? <><ol className="builder-transcription-list" aria-label="Staged MIDI notes">{midiDraft.slice(0, 64).map((note, index) => <li key={note.id}>
          <label>Pitch<input aria-label={`MIDI note ${index + 1} pitch`} type="number" min={0} max={127} value={note.pitch} onChange={(event) => updateMidiDraft(note.id, { pitch: Number(event.target.value) || 0 })} /><span>{songPitchName(note.pitch)}</span></label>
          <label>Onset · beat<input aria-label={`MIDI note ${index + 1} onset beat`} type="number" min={0} step={0.0625} value={note.startBeat} onChange={(event) => updateMidiDraft(note.id, { startBeat: Number(event.target.value) || 0 })} /></label>
          <label>Length · beats<input aria-label={`MIDI note ${index + 1} duration beats`} type="number" min={0.0625} step={0.0625} value={note.durationBeats} onChange={(event) => updateMidiDraft(note.id, { durationBeats: Math.max(0.0625, Number(event.target.value) || 0.0625) })} /></label>
          <label>Velocity<input aria-label={`MIDI note ${index + 1} velocity`} type="range" min={0.05} max={1} step={0.01} value={note.velocity} onChange={(event) => updateMidiDraft(note.id, { velocity: Number(event.target.value) })} /></label>
          <button className="text-button" type="button" aria-label={`Remove MIDI ${songPitchName(note.pitch)}`} onClick={() => setMidiDraft((current) => current.filter((item) => item.id !== note.id))}>Remove</button>
        </li>)}</ol><div className="builder-inline-actions"><button className="btn primary" type="button" disabled={midiArmed} onClick={addMidiTake}>Add {midiDraft.length} MIDI {midiDraft.length === 1 ? "note" : "notes"}</button><button className="text-button" type="button" disabled={midiArmed} onClick={() => { setMidiDraft([]); setMidiStatus("MIDI take discarded. The composition was not changed."); }}>Discard take</button></div></> : null}
      </div>
      <div className="builder-capture-control">
        <strong>Transcribe an audio clip</strong>
        <p className="song-builder-muted">Analysis stays in this browser. Recordings up to four minutes can produce a full-song chord and section outline; shorter selections provide denser note suggestions. Pitched modes can also estimate key, meter, and tempo. Review every suggestion before adding it.</p>
        <label>Analysis mode<select value={transcriptionMode} onChange={(event) => setTranscriptionMode(event.target.value as typeof transcriptionMode)}><option value="melody">Melody line</option><option value="bass">Bass line</option><option value="vocals">Vocal range</option><option value="drums">Drum transients</option><option value="polyphonic">Multiple simultaneous notes</option></select></label>
        <label>Reference audio · up to 4 minutes / 25 MB<input type="file" accept="audio/*,.wav,.mp3,.ogg,.m4a" onChange={(event) => chooseAudio(event.target.files?.[0])} /></label>
        {audioPreview ? <>
          <audio ref={audioRef} controls preload="metadata" src={audioPreview} onLoadedMetadata={(event) => setAudioDuration(event.currentTarget.duration || audioDuration)} onTimeUpdate={(event) => {
            const position = event.currentTarget.currentTime;
            setAudioPosition(position);
            if (previewingRegion && audioRegionEnd > audioRegionStart && position >= audioRegionEnd) { event.currentTarget.pause(); setPreviewingRegion(false); }
          }} onEnded={() => { setAudioPosition(0); setPreviewingRegion(false); }}>Audio preview is unavailable.</audio>
          <div className="song-builder-fields builder-audio-region">
            <label>Analyze from · sec<input aria-label="Analysis region start seconds" type="number" min={0} max={audioDuration || 240} step={0.05} value={audioRegionStart} onChange={(event) => { const nextStart = Math.max(0, Math.min(audioDuration || 240, Number(event.target.value) || 0)); setAudioRegionStart(nextStart); if (audioRegionEnd && audioRegionEnd <= nextStart) setAudioRegionEnd(0); clearAudioResults("Analysis region changed. Analyze again to refresh note and chord suggestions."); }} /></label>
            <label>Through · sec<input aria-label="Analysis region end seconds" type="number" min={audioRegionStart + 0.12} max={audioDuration || 240} step={0.05} value={audioRegionEnd || audioDuration || ""} placeholder="End of recording" onChange={(event) => { const nextEnd = Math.max(audioRegionStart + 0.12, Math.min(audioDuration || 240, Number(event.target.value) || audioDuration || 240)); setAudioRegionEnd(nextEnd >= audioDuration ? 0 : nextEnd); clearAudioResults("Analysis region changed. Analyze again to refresh note and chord suggestions."); }} /></label>
            <span className="song-builder-muted">Choose a phrase in the waveform or analyze the full clip.</span>
            <button className="btn" type="button" disabled={!audioDuration} onClick={previewingRegion ? () => { audioRef.current?.pause(); setPreviewingRegion(false); } : previewAudioRegion}>{previewingRegion ? "Stop region preview" : "Preview selected region"}</button>
          </div>
          {waveform.length ? <div className="builder-audio-waveform">
            <svg viewBox="0 0 900 72" role="img" aria-label="Waveform overview of the selected audio"><title>Audio waveform with analysis region and note markers</title>
              <rect className="builder-audio-region-highlight" x={audioDuration ? audioRegionStart / audioDuration * 900 : 0} y="0" width={audioDuration ? ((audioRegionEnd > audioRegionStart ? audioRegionEnd : audioDuration) - audioRegionStart) / audioDuration * 900 : 0} height="72" />
              <line x1="0" y1="36" x2="900" y2="36" /><polyline points={waveform.map((peak, index) => `${Math.round(index / Math.max(1, waveform.length - 1) * 900)},${Math.round(36 - peak * 31)}`).join(" ")} /><polyline className="builder-audio-waveform-negative" points={waveform.map((peak, index) => `${Math.round(index / Math.max(1, waveform.length - 1) * 900)},${Math.round(36 + peak * 31)}`).join(" ")} />
              {transcription.map((note, index) => <line key={`${note.pitch}-${note.startSeconds}-${index}`} className="builder-audio-note-marker" x1={audioDuration ? note.startSeconds / audioDuration * 900 : 0} x2={audioDuration ? note.startSeconds / audioDuration * 900 : 0} y1="4" y2="68"><title>{transcriptionMode === "drums" ? songBuilderDrumName(note.pitch) : songPitchName(note.pitch)} at {note.startSeconds.toFixed(2)} seconds</title></line>)}
              {audioAnalysis?.chords.map((item, index) => { const x = audioDuration ? (audioRegionStart + item.startSeconds) / audioDuration * 900 : 0; return <line key={`${item.chord}-${index}`} className="builder-audio-chord-marker" x1={x} x2={x} y1="4" y2="68"><title>{item.chord} at {item.startSeconds.toFixed(2)} seconds</title></line>; })}
            </svg>
            <label>Audio position · {audioPosition.toFixed(1)} / {audioDuration.toFixed(1)} sec<input aria-label="Seek audio preview" type="range" min={0} max={audioDuration || 1} step={0.05} value={Math.min(audioPosition, audioDuration || 0)} onChange={(event) => { const position = Number(event.target.value); if (audioRef.current) audioRef.current.currentTime = position; setAudioPosition(position); }} /></label>
          </div> : null}
        </> : null}
        <div className="builder-inline-actions"><button className="btn" type="button" disabled={!audioFile || transcribing} onClick={() => void analyzeAudio()}>{transcribing ? "Analyzing…" : "Analyze audio"}</button><button className="btn" type="button" disabled={!transcription.length || selectedRegionSeconds > 30 || transcriptionMode === "drums" && track.instrument !== "percussion"} onClick={importTranscription}>{selectedRegionSeconds > 30 ? "Select ≤30 sec to add notes" : `Add ${transcription.length || "suggested"} ${transcriptionMode === "drums" ? "drum hits" : "notes"}`}</button><button className="btn" type="button" disabled={!audioAnalysis?.chords.length || selectedRegionSeconds > 30} onClick={importChordSuggestions}>{selectedRegionSeconds > 30 ? "Use full-song map below" : `Add ${audioAnalysis?.chords.length || "suggested"} chords`}</button></div>
        {referenceArrangement.length ? <div className="builder-reference-arrangement"><strong>Review the full-song section map · {referenceArrangement.reduce((sum, item) => sum + item.measures.length, 0)} bars</strong><p>Repeated four-bar chord patterns are grouped as chorus candidates. This is an editable estimate, not a transcription of the full recording.</p>{referenceArrangement.map((item, index) => <div className="builder-reference-arrangement-row" key={`${item.title}-${index}`}><label>Section<input aria-label={`Reference section ${index + 1} name`} maxLength={80} value={item.title} onChange={(event) => setReferenceArrangement((current) => current.map((section, position) => position === index ? { ...section, title: event.target.value } : section))} /></label><label>Chord outline<input aria-label={`${item.title} chord outline`} value={item.measures.map((measure) => measure.chord).join(" ")} onChange={(event) => { const chords = event.target.value.trim().split(/[\s,]+/).filter(Boolean).slice(0, 32); setReferenceArrangement((current) => current.map((section, position) => position !== index ? section : { ...section, measures: section.measures.map((measure, measureIndex) => ({ ...measure, chord: chords[measureIndex] ?? measure.chord })) })); }} /></label><label>Start BPM<input aria-label={`${item.title} tempo`} type="number" min={40} max={240} value={item.measures[0]?.bpm ?? composition.bpm} onChange={(event) => { const bpm = Math.max(40, Math.min(240, Number(event.target.value) || composition.bpm)); setReferenceArrangement((current) => current.map((section, position) => position !== index ? section : { ...section, measures: section.measures.map((measure) => ({ ...measure, bpm })) })); }} /></label></div>)}<button className="btn primary" type="button" onClick={() => { onReferenceArrangement?.(referenceArrangement, audioAnalysis?.key ?? composition.key, audioAnalysis?.meter ?? composition.timeSignature); setTranscriptionStatus("Applied the reviewed full-song outline. Edit its sections, chords, and tempo marks in the arrangement workspace."); }}>Create arrangement from reference</button></div> : null}
        {transcriptionMode === "drums" && track.instrument !== "percussion" ? <p className="song-builder-muted">Select a percussion track to add these drum-hit suggestions.</p> : null}
        {detectedTempo ? <p className="builder-tempo-detection">Beat estimate: <strong>about {detectedTempo} BPM</strong>. {detectedTempo === composition.bpm ? "This matches the current tempo." : <button className="text-button" type="button" onClick={() => { onTempoDetected?.(detectedTempo); setTranscriptionStatus(`Composition tempo set to ${detectedTempo} BPM. Review the note timing again before adding it.`); }}>Use {detectedTempo} BPM</button>}</p> : null}
        {tempoMapSuggestions.length ? <div className="builder-audio-analysis"><strong>Measure-level tempo suggestions</strong><p>Short windows can suggest tempo changes. Adjust them, then apply to the selected section; the resulting bar marks stay editable in the measure controls.</p><ol className="builder-tempo-map">{tempoMapSuggestions.map((mark, index) => <li key={`${mark.startSeconds}-${index}`}><label>Clip time · sec<input aria-label={`Tempo change ${index + 1} clip time`} type="number" min={0} max={audioRegionEnd > audioRegionStart ? audioRegionEnd - audioRegionStart : Math.max(0, audioDuration - audioRegionStart)} step={0.25} value={mark.startSeconds} onChange={(event) => setTempoMapSuggestions((current) => current.map((item, position) => position === index ? { ...item, startSeconds: Math.max(0, Number(event.target.value) || 0) } : item))} /></label><label>Tempo · BPM<input aria-label={`Tempo change ${index + 1} BPM`} type="number" min={50} max={200} value={mark.bpm} onChange={(event) => setTempoMapSuggestions((current) => current.map((item, position) => position === index ? { ...item, bpm: Math.max(50, Math.min(200, Number(event.target.value) || item.bpm)) } : item))} /></label><button className="text-button" type="button" aria-label={`Remove tempo suggestion ${index + 1}`} onClick={() => setTempoMapSuggestions((current) => current.filter((_, position) => position !== index))}>Remove</button></li>)}</ol><button className="btn" type="button" disabled={!tempoMapSuggestions.length} onClick={() => { onTempoMapDetected?.(tempoMapSuggestions, tempoMapSuggestions[0]?.bpm ?? detectedTempo ?? composition.bpm); setTranscriptionStatus("Tempo map added to the selected section. Review measure placement and adjust each bar marker as needed."); }}>Apply tempo map to section</button></div> : null}
        {audioAnalysis ? <div className="builder-audio-analysis" aria-label="Audio analysis suggestions"><strong>Reviewable audio estimates</strong><span>Key: {audioAnalysis.key} · {Math.round(audioAnalysis.keyConfidence * 100)}% confidence</span><span>Meter: {audioAnalysis.meter} · {Math.round(audioAnalysis.meterConfidence * 100)}% confidence · downbeat near {audioAnalysis.downbeatSeconds.toFixed(2)} sec</span><span>Chord map: {audioAnalysis.chords.length ? audioAnalysis.chords.slice(0, 12).map((item) => `${item.chord} ${item.startSeconds.toFixed(1)}s`).join(" · ") : "No clear chord changes found"}</span>{audioAnalysis.chords.length ? <div className="builder-inline-actions" aria-label="Preview detected chords">{audioAnalysis.chords.slice(0, 12).map((item, index) => <button className="text-button" key={`${item.chord}-${index}`} type="button" onClick={() => previewSuggestion(audioRegionStart + item.startSeconds)}>{item.chord} · {item.startSeconds.toFixed(1)}s</button>)}</div> : null}<button className="text-button" type="button" onClick={() => { onAudioAnalysis({ key: audioAnalysis.key, meter: audioAnalysis.meter, bpm: detectedTempo ?? composition.bpm }); setTranscriptionStatus(`Applied ${audioAnalysis.key}, ${audioAnalysis.meter}, and the tempo estimate. Review the transcription before adding notes.`); }}>Use key, meter, and tempo estimates</button></div> : null}
        <span className="song-builder-muted" role="status" aria-live="polite">{transcriptionStatus}</span>
        {transcription.length ? <ol className="builder-transcription-list">{transcription.slice(0, 48).map((note, index) => <li key={`${note.startSeconds}-${note.pitch}-${index}`}>
          <label>{transcriptionMode === "drums" ? "Suggested hit" : "Pitch"}<input aria-label={`Suggestion ${index + 1} pitch`} type="number" min={transcriptionMode === "drums" ? 36 : transcriptionMode === "bass" ? 28 : transcriptionMode === "vocals" ? 48 : 28} max={transcriptionMode === "drums" ? 42 : transcriptionMode === "bass" ? 67 : transcriptionMode === "vocals" ? 88 : 96} value={note.pitch} onChange={(event) => setTranscription((current) => current.map((item, position) => position === index ? { ...item, pitch: Math.max(transcriptionMode === "drums" ? 36 : 28, Math.min(96, Number(event.target.value) || item.pitch)) } : item))} /><span>{transcriptionMode === "drums" ? songBuilderDrumName(note.pitch) : songPitchName(note.pitch)} · {note.confidence !== undefined ? `${Math.round(note.confidence * 100)}% confidence` : `${note.stability ?? 1} stable windows`}</span></label>
          <label>Onset · sec<input aria-label={`Suggestion ${index + 1} onset seconds`} type="number" min={0} max={audioDuration || 30} step={0.01} value={Number(note.startSeconds.toFixed(2))} onChange={(event) => setTranscription((current) => current.map((item, position) => position === index ? { ...item, startSeconds: Math.max(0, Math.min(audioDuration || 30, Number(event.target.value) || 0)) } : item))} /></label>
          <label>Length · sec<input aria-label={`Suggestion ${index + 1} length seconds`} type="number" min={0.05} max={audioDuration || 30} step={0.01} value={Number(note.durationSeconds.toFixed(2))} onChange={(event) => setTranscription((current) => current.map((item, position) => position === index ? { ...item, durationSeconds: Math.max(0.05, Math.min(audioDuration || 30, Number(event.target.value) || 0.05)) } : item))} /></label>
          <button className="text-button" type="button" onClick={() => previewSuggestion(note.startSeconds)} aria-label={`Preview ${transcriptionMode === "drums" ? songBuilderDrumName(note.pitch) : songPitchName(note.pitch)} suggestion`}>Hear</button><button className="text-button" type="button" aria-label={`Remove ${transcriptionMode === "drums" ? songBuilderDrumName(note.pitch) : songPitchName(note.pitch)} suggestion`} onClick={() => setTranscription((current) => current.filter((_, position) => position !== index))}>Remove</button>
        </li>)}</ol> : null}
      </div>
      <div className="builder-capture-control">
        <strong>Record and review from the microphone</strong>
        <p className="song-builder-muted">Capture a melody one note at a time or detect simultaneous chord tones. Notes stay in this browser until you review and add them.</p>
        <label>Live capture mode<select value={micMode} disabled={micActive} onChange={(event) => setMicMode(event.target.value as "melody" | "chords")}><option value="melody">Single-note melody</option><option value="chords">Chord tones · polyphonic</option></select></label>
        <div className="builder-inline-actions"><button className={`btn ${micActive ? "primary" : ""}`} type="button" aria-pressed={micActive} onClick={() => micActive ? stopMicrophone() : void startMicrophone()}>{micActive ? "Stop and review" : "Record up to 15 seconds"}</button>{micTranscription.length ? <><button className="btn" type="button" onClick={importMicTranscription}>Add {micTranscription.length} reviewed pitch suggestions</button><button className="text-button" type="button" onClick={() => { setMicTranscription([]); micTranscriptionRef.current = []; setMicStatus("Live note suggestions cleared."); }}>Clear suggestions</button></> : null}</div>
        <span className="song-builder-muted" role="status" aria-live="polite">{micStatus}</span>
        {micTranscription.length ? <ol className="builder-transcription-list" aria-label="Live microphone note suggestions">{micTranscription.slice(0, 48).map((note, index) => <li key={`${note.startSeconds}-${note.pitch}-${index}`}><label>Pitch<input aria-label={`Live suggestion ${index + 1} pitch`} type="number" min={28} max={96} value={note.pitch} onChange={(event) => setMicTranscription((current) => { const next = current.map((item, position) => position === index ? { ...item, pitch: Math.max(28, Math.min(96, Number(event.target.value) || item.pitch)) } : item); micTranscriptionRef.current = next; return next; })} /><span>{songPitchName(note.pitch)}</span></label><label>Onset · sec<input aria-label={`Live suggestion ${index + 1} onset seconds`} type="number" min={0} max={15} step={0.01} value={Number(note.startSeconds.toFixed(2))} onChange={(event) => setMicTranscription((current) => { const next = current.map((item, position) => position === index ? { ...item, startSeconds: Math.max(0, Math.min(15, Number(event.target.value) || 0)) } : item); micTranscriptionRef.current = next; return next; })} /></label><label>Length · sec<input aria-label={`Live suggestion ${index + 1} length seconds`} type="number" min={0.05} max={15} step={0.01} value={Number(note.durationSeconds.toFixed(2))} onChange={(event) => setMicTranscription((current) => { const next = current.map((item, position) => position === index ? { ...item, durationSeconds: Math.max(0.05, Math.min(15, Number(event.target.value) || 0.05)) } : item); micTranscriptionRef.current = next; return next; })} /></label><button className="text-button" type="button" aria-label={`Remove live ${songPitchName(note.pitch)} suggestion`} onClick={() => setMicTranscription((current) => { const next = current.filter((_, position) => position !== index); micTranscriptionRef.current = next; return next; })}>Remove</button></li>)}</ol> : null}
      </div>
    </div>
  </details>;
}
