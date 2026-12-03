"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LibrarySong, SongBackingTrack, SongComposition, SongLibraryState } from "@/lib/songLibrary";
import type { SongTimeline } from "@/lib/songBuilder";
import { deleteRecording, loadRecording, saveRecording } from "@/lib/songRecording";
import { audioBufferToWavBlob, pitchShiftAudioBuffer, pitchShiftFactor } from "@/lib/songBuilderPitch";

type Props = {
  song: LibrarySong;
  composition: SongComposition;
  library: SongLibraryState;
  sectionId: string;
  playbackState: "idle" | "loading" | "count-in" | "playing" | "paused" | "finished";
  timeline: SongTimeline;
  position: { barIndex: number; sectionId: string; measureIndex: number; beat: number } | null;
  currentBpm: number;
  onApplyLibrary: (state: SongLibraryState) => void;
  onMessage: (message: string) => void;
};

type WaveformData = { peaks: number[]; duration: number; transients: number[]; error?: string };

async function analyzeWaveform(blob: Blob): Promise<WaveformData> {
  if (blob.size > 30_000_000) throw new Error("Waveform preview is limited to audio files under 30 MB to keep memory use reasonable.");
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) throw new Error("Waveform display is unavailable in this browser.");
  const context = new AudioContextConstructor();
  try {
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const binCount = 1600;
    const peaks = Array.from({ length: binCount }, (_, bin) => {
      const start = Math.floor(bin * buffer.length / binCount);
      const end = Math.max(start + 1, Math.floor((bin + 1) * buffer.length / binCount));
      let peak = 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
        const samples = buffer.getChannelData(channel);
        for (let index = start; index < Math.min(end, buffer.length); index += 1) peak = Math.max(peak, Math.abs(samples[index]));
      }
      return peak;
    });
    const maximum = Math.max(...peaks, 0.001);
    const normalized = peaks.map((peak) => Math.max(0.025, peak / maximum));
    const transients: number[] = [];
    for (let index = 5; index < normalized.length - 5; index += 1) {
      if (normalized[index] < 0.58 || normalized[index] < normalized[index - 1] || normalized[index] <= normalized[index + 1]) continue;
      if (!transients.length || index - transients[transients.length - 1] >= 12) transients.push(index);
    }
    return { peaks: normalized, duration: buffer.duration, transients: transients.slice(0, 100) };
  } finally { await context.close().catch(() => undefined); }
}

function referenceTempo(track: SongBackingTrack, measure: number, fallback: number) {
  return [...(track.tempoMap ?? [])].filter((point) => point.measure <= measure).sort((left, right) => left.measure - right.measure).at(-1)?.bpm ?? track.alignmentBpm ?? fallback;
}

function referenceElapsedAtPosition(track: SongBackingTrack, timeline: SongTimeline, position: Props["position"], composition: SongComposition) {
  if (!position || track.sectionId && position.sectionId !== track.sectionId) return undefined;
  const startIndex = timeline.bars.findIndex((bar) => (!track.sectionId || bar.sectionId === track.sectionId) && (!track.measure || bar.measureIndex + 1 === track.measure));
  if (startIndex < 0 || position.barIndex < startIndex) return undefined;
  let elapsed = 0;
  for (let index = startIndex; index <= position.barIndex; index += 1) {
    const bar = timeline.bars[index];
    if (!bar || track.sectionId && bar.sectionId !== track.sectionId) continue;
    const tempo = referenceTempo(track, bar.measureIndex + 1, composition.bpm);
    elapsed += (index === position.barIndex ? Math.max(0, Math.min(bar.measureBeats, position.beat)) : bar.measureBeats) * 60 / tempo;
  }
  return elapsed;
}

function referenceBeatMarkers(track: SongBackingTrack, composition: SongComposition, timeline: SongTimeline, duration: number) {
  const startIndex = timeline.bars.findIndex((bar) => (!track.sectionId || bar.sectionId === track.sectionId) && (!track.measure || bar.measureIndex + 1 === track.measure));
  if (startIndex < 0) return [] as Array<{ seconds: number; downbeat: boolean }>;
  const markers: Array<{ seconds: number; downbeat: boolean }> = [];
  let elapsed = track.offsetMs / 1000;
  for (let index = startIndex; index < timeline.bars.length && markers.length < 600; index += 1) {
    const bar = timeline.bars[index];
    if (track.sectionId && bar.sectionId !== track.sectionId) continue;
    const tempo = referenceTempo(track, bar.measureIndex + 1, composition.bpm);
    for (let beat = 0; beat < bar.measureBeats && markers.length < 600; beat += 1) {
      const seconds = elapsed + beat * 60 / tempo;
      if (seconds >= 0 && seconds <= duration) markers.push({ seconds, downbeat: beat < 0.001 });
    }
    elapsed += bar.measureBeats * 60 / tempo;
  }
  return markers;
}

export default function SongBuilderReferenceTracks({ song, composition, library, sectionId, playbackState, timeline, position, currentBpm, onApplyLibrary, onMessage }: Props) {
  const tracks = useMemo(() => library.backingTracks.filter((item) => item.songId === song.id).slice(0, 16), [library.backingTracks, song.id]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [playbackUrls, setPlaybackUrls] = useState<Record<string, string>>({});
  const [pitchShiftFallbacks, setPitchShiftFallbacks] = useState<Record<string, boolean>>({});
  const [waveforms, setWaveforms] = useState<Record<string, WaveformData>>({});
  const [waveformPoints, setWaveformPoints] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState("");
  const [name, setName] = useState("");
  const [instrument, setInstrument] = useState<SongBackingTrack["instrument"]>("other");
  const [offset, setOffset] = useState("0");
  const [anchorSectionId, setAnchorSectionId] = useState(sectionId);
  const [anchorMeasure, setAnchorMeasure] = useState("1");
  const [referenceBpm, setReferenceBpm] = useState(composition.bpm);
  const [tempoMapDrafts, setTempoMapDrafts] = useState<Record<string, string>>({});
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const errorReported = useRef(new Set<string>());
  const elements = useRef<Record<string, HTMLAudioElement | null>>({});
  const urlsRef = useRef(urls);
  urlsRef.current = urls;

  useEffect(() => () => Object.values(urlsRef.current).forEach((url) => URL.revokeObjectURL(url)), []);
  useEffect(() => { setAnchorSectionId(sectionId); }, [sectionId]);

  useEffect(() => {
    let cancelled = false;
    const generated: string[] = [];
    const fallbackIds: string[] = [];
    setPlaybackUrls({});
    setPitchShiftFallbacks({});
    async function preparePlaybackSources() {
      const next: Record<string, string> = {};
      for (const track of tracks) {
        const sourceUrl = urls[track.id];
        if (!sourceUrl) continue;
        const semitones = track.pitchShiftSemitones ?? 0;
        if (!semitones) { next[track.id] = sourceUrl; continue; }
        let context: AudioContext | undefined;
        try {
          const response = await fetch(sourceUrl);
          const blob = await response.blob();
          if (blob.size > 30_000_000) throw new Error("Pitch shifting is limited to reference files under 30 MB.");
          context = new AudioContext();
          const decoded = await context.decodeAudioData(await blob.arrayBuffer());
          const shifted = await pitchShiftAudioBuffer(decoded, semitones);
          const shiftedUrl = URL.createObjectURL(audioBufferToWavBlob(shifted));
          generated.push(shiftedUrl);
          next[track.id] = shiftedUrl;
        } catch (error) {
          fallbackIds.push(track.id);
          onMessage(error instanceof Error ? `${track.name}: ${error.message} Original pitch will be used.` : `${track.name}: could not prepare pitch-shifted playback.`);
        } finally { await context?.close().catch(() => undefined); }
      }
      if (cancelled) generated.forEach((url) => URL.revokeObjectURL(url));
      else { setPlaybackUrls(next); setPitchShiftFallbacks(Object.fromEntries(fallbackIds.map((id) => [id, true]))); }
    }
    void preparePlaybackSources();
    return () => { cancelled = true; generated.forEach((url) => URL.revokeObjectURL(url)); };
  }, [urls, tracks, onMessage]);

  const playbackPitchFactor = (track: SongBackingTrack) => pitchShiftFallbacks[track.id] ? 1 : pitchShiftFactor(track.pitchShiftSemitones ?? 0);

  async function loadTrack(track: SongBackingTrack) {
    if (urls[track.id] || busyId) return;
    setBusyId(track.id);
    try {
      const blob = await loadRecording(`backing-track:${track.id}`);
      if (!blob) throw new Error(`${track.name} is not available on this device. Relink it in Song Library.`);
      const url = URL.createObjectURL(blob);
      setUrls((current) => ({ ...current, [track.id]: url }));
      try { const waveform = await analyzeWaveform(blob); setWaveforms((current) => ({ ...current, [track.id]: waveform })); }
      catch (error) { setWaveforms((current) => ({ ...current, [track.id]: { peaks: [], duration: 0, transients: [], error: error instanceof Error ? error.message : "Waveform decoding failed." } })); }
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not load the reference audio."); }
    finally { setBusyId(""); }
  }

  function parseTempoMap(value: string) {
    if (!value.trim()) return [];
    const result = value.split(",").map((part) => {
      const [measure, bpm] = part.trim().split(":").map(Number);
      if (!Number.isInteger(measure) || measure < 1 || measure > 9999 || !Number.isFinite(bpm) || bpm < 40 || bpm > 240) throw new Error("Use bar:BPM pairs from 1–9999 and 40–240 BPM, such as 1:92, 5:104.");
      return { measure, bpm: Math.round(bpm) };
    }).sort((left, right) => left.measure - right.measure);
    return [...new Map(result.map((point) => [point.measure, point])).values()];
  }

  function saveTempoMap(track: SongBackingTrack) {
    try {
      const tempoMap = parseTempoMap(tempoMapDrafts[track.id] ?? (track.tempoMap ?? []).map((point) => `${point.measure}:${point.bpm}`).join(", "));
      onApplyLibrary({ ...library, backingTracks: library.backingTracks.map((item) => item.id === track.id ? { ...item, tempoMap } : item) });
      onMessage(tempoMap.length ? `Tempo map saved for ${track.name}.` : `Tempo map cleared for ${track.name}.`);
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not save the tempo map."); }
  }

  function updateTrack(trackId: string, patch: Partial<SongBackingTrack>) {
    onApplyLibrary({ ...library, backingTracks: library.backingTracks.map((item) => item.id === trackId ? { ...item, ...patch } : item) });
  }

  function applyClipEnvelope(track: SongBackingTrack, audio: HTMLAudioElement) {
    const factor = playbackPitchFactor(track);
    const sourceTime = audio.currentTime * factor;
    const start = Math.max(0, track.trimStartSeconds ?? 0);
    const end = track.trimEndSeconds ?? (Number.isFinite(audio.duration) ? audio.duration * factor : Infinity);
    if (sourceTime < start) audio.currentTime = start / factor;
    if (sourceTime >= end) { audio.pause(); if (Number.isFinite(end)) audio.currentTime = end / factor; }
    const fadeIn = Math.max(0, track.fadeInSeconds ?? 0);
    const fadeOut = Math.max(0, track.fadeOutSeconds ?? 0);
    const fadeInGain = fadeIn ? Math.min(1, Math.max(0, (sourceTime - start) / fadeIn)) : 1;
    const fadeOutGain = fadeOut && Number.isFinite(end) ? Math.min(1, Math.max(0, (end - sourceTime) / fadeOut)) : 1;
    audio.volume = Math.min(1, Math.pow(10, (track.gainDb ?? 0) / 20) * Math.min(fadeInGain, fadeOutGain));
  }

  async function addTrack(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = (new FormData(form).get("reference-audio") as File | null);
    if (tracks.length >= 16) { onMessage("This song already has the maximum of 16 local reference tracks."); return; }
    if (!file || !file.type.startsWith("audio/") || file.size > 50_000_000) { onMessage("Choose an audio file no larger than 50 MB."); return; }
    if (!rightsConfirmed) { onMessage("Confirm that you have permission to use this reference audio."); return; }
    try {
      const id = crypto.randomUUID();
      const bpm = Math.max(40, Math.min(240, Math.round(Number(referenceBpm) || composition.bpm)));
      const track: SongBackingTrack = { id, songId: song.id, name: (name.trim() || file.name).slice(0, 120), instrument, sectionId: anchorSectionId || undefined, measure: Math.max(1, Math.min(9999, Math.round(Number(anchorMeasure) || 1))), beat: 1, offsetMs: Math.max(-3_600_000, Math.min(3_600_000, Math.round(Number(offset) || 0))), alignmentBpm: bpm, tempoMap: [{ measure: 1, bpm }], trimStartSeconds: 0, fadeInSeconds: 0, fadeOutSeconds: 0, gainDb: 0, includeInExport: false, mimeType: file.type, sizeBytes: file.size, rightsConfirmedAt: new Date().toISOString(), createdAt: new Date().toISOString() };
      await saveRecording(`backing-track:${id}`, file);
      onApplyLibrary({ ...library, backingTracks: [track, ...library.backingTracks].slice(0, 200) });
      setName(""); setOffset("0"); setRightsConfirmed(false); setSelectedIds((current) => [...current, id]);
      const url = URL.createObjectURL(file); setUrls((current) => ({ ...current, [id]: url }));
      form.reset();
      onMessage(`${track.name} is stored on this device and ready to sync with playback.`);
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not save the reference audio locally."); }
  }

  async function removeTrack(track: SongBackingTrack) {
    for (const audio of Object.values(elements.current)) audio?.pause();
    try {
      await deleteRecording(`backing-track:${track.id}`);
      setSelectedIds((current) => current.filter((id) => id !== track.id));
      setUrls((current) => { const next = { ...current }; if (next[track.id]) URL.revokeObjectURL(next[track.id]); delete next[track.id]; return next; });
      setWaveforms((current) => { const next = { ...current }; delete next[track.id]; return next; });
      setWaveformPoints((current) => { const next = { ...current }; delete next[track.id]; return next; });
      onApplyLibrary({ ...library, backingTracks: library.backingTracks.filter((item) => item.id !== track.id) });
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not remove the local reference audio."); }
  }

  function chooseWaveformPoint(trackId: string, seconds: number) {
    setWaveformPoints((current) => ({ ...current, [trackId]: seconds }));
    const audio = elements.current[trackId];
    if (audio && playbackState !== "playing") {
      audio.pause();
      const selectedTrack = tracks.find((track) => track.id === trackId);
      const factor = selectedTrack ? playbackPitchFactor(selectedTrack) : 1;
      const seek = () => { try { audio.currentTime = seconds / factor; } catch { /* media metadata may still be loading */ } };
      if (audio.readyState >= 1) seek(); else audio.addEventListener("loadedmetadata", seek, { once: true });
    }
  }

  function alignWaveformToScore(track: SongBackingTrack) {
    const waveform = waveforms[track.id];
    const elapsed = referenceElapsedAtPosition(track, timeline, position, composition);
    if (!waveform?.duration || elapsed === undefined) { onMessage("Pause playback at the score beat you want to align, then choose an audio point on the waveform."); return; }
    const audioPoint = waveformPoints[track.id] ?? 0;
    const offsetMs = Math.round(Math.max(-3_600_000, Math.min(3_600_000, (audioPoint - elapsed) * 1000)));
    onApplyLibrary({ ...library, backingTracks: library.backingTracks.map((item) => item.id === track.id ? { ...item, offsetMs } : item) });
    onMessage(`Aligned ${track.name} at ${audioPoint.toFixed(2)} seconds to the paused score position.`);
  }

  useEffect(() => {
    for (const track of tracks) {
      const audio = elements.current[track.id];
      if (!audio || !selectedIds.includes(track.id) || playbackState !== "playing" || !position) {
        if (audio && !audio.paused && playbackState !== "playing") audio.pause();
        continue;
      }
      if ((track.pitchShiftSemitones ?? 0) !== 0 && !playbackUrls[track.id] && !pitchShiftFallbacks[track.id]) { audio.pause(); continue; }
      if (track.sectionId && position.sectionId !== track.sectionId) { audio.pause(); continue; }
      const startIndex = timeline.bars.findIndex((bar) => (!track.sectionId || bar.sectionId === track.sectionId) && (!track.measure || bar.measureIndex + 1 === track.measure));
      const currentIndex = position.barIndex;
      if (startIndex >= 0 && currentIndex < startIndex) { audio.pause(); continue; }
      const activeStart = startIndex >= 0 ? startIndex : 0;
      const elapsedBars = timeline.bars.slice(activeStart, currentIndex).filter((bar) => !track.sectionId || bar.sectionId === track.sectionId);
      const trimStart = Math.max(0, track.trimStartSeconds ?? 0);
      const pitchFactor = playbackPitchFactor(track);
      const trimEnd = track.trimEndSeconds ?? (Number.isFinite(audio.duration) ? audio.duration * pitchFactor : Infinity);
      let sourceSeconds = track.offsetMs / 1000;
      for (const bar of elapsedBars) sourceSeconds += bar.measureBeats * 60 / referenceTempo(track, bar.measureIndex + 1, composition.bpm);
      const currentBar = timeline.bars[currentIndex];
      if (!currentBar) continue;
      sourceSeconds = trimStart + sourceSeconds + position.beat * 60 / referenceTempo(track, currentBar.measureIndex + 1, composition.bpm);
      if (sourceSeconds < trimStart || sourceSeconds >= trimEnd) { audio.pause(); continue; }
      const fadeIn = Math.max(0, track.fadeInSeconds ?? 0);
      const fadeOut = Math.max(0, track.fadeOutSeconds ?? 0);
      const fadeInGain = fadeIn ? Math.min(1, Math.max(0, (sourceSeconds - trimStart) / fadeIn)) : 1;
      const fadeOutGain = fadeOut && Number.isFinite(trimEnd) ? Math.min(1, Math.max(0, (trimEnd - sourceSeconds) / fadeOut)) : 1;
      audio.volume = Math.min(1, Math.pow(10, (track.gainDb ?? 0) / 20) * Math.min(fadeInGain, fadeOutGain));
      const nativeBpm = referenceTempo(track, currentBar.measureIndex + 1, composition.bpm);
      audio.playbackRate = Math.max(0.5, Math.min(2, currentBpm / nativeBpm)) / pitchFactor;
      const playbackSeconds = sourceSeconds / pitchFactor;
      if (audio.readyState >= 1 && Math.abs(audio.currentTime - playbackSeconds) > 0.4 / pitchFactor) {
        const safeTime = Number.isFinite(audio.duration) ? Math.min(playbackSeconds, Math.max(0, Math.min(audio.duration - 0.03, trimEnd / pitchFactor - 0.03))) : playbackSeconds;
        audio.currentTime = safeTime;
      }
      if (audio.paused) void audio.play().catch(() => { if (!errorReported.current.has(track.id)) { errorReported.current.add(track.id); onMessage(`Could not sync ${track.name}. Press play on its audio control to allow playback.`); } });
    }
  }, [tracks, selectedIds, playbackState, position, timeline, currentBpm, composition.bpm, playbackUrls, pitchShiftFallbacks, onMessage]);

  return <section className="song-builder-card card builder-reference-tracks" aria-label="Reference audio tracks">
    <h2>Reference audio</h2>
    <p>Attach local backing tracks or stems and map tempo changes by bar. Loading a track draws its waveform and beat grid; choose an audio attack, pause the score on a beat, then align the two. Audio is stored on this device and excluded from library backups.</p>
    <details><summary>Add a reference track</summary><form className="song-builder-fields" onSubmit={(event) => void addTrack(event)}><label>Audio file<input name="reference-audio" type="file" accept="audio/*" required /></label><label>Track name<input maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. reference mix" /></label><label>Part<select value={instrument} onChange={(event) => setInstrument(event.target.value as SongBackingTrack["instrument"])}><option value="other">Other</option><option value="vocals">Vocals</option><option value="guitar">Guitar</option><option value="bass">Bass</option><option value="drums">Drums</option></select></label><label>Section<select value={anchorSectionId} onChange={(event) => setAnchorSectionId(event.target.value)}><option value="">Whole song</option>{composition.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label>Start bar<input type="number" min={1} max={9999} value={anchorMeasure} onChange={(event) => setAnchorMeasure(event.target.value)} /></label><label>Audio offset · ms<input type="number" min={-3600000} max={3600000} step={50} value={offset} onChange={(event) => setOffset(event.target.value)} /></label><label>Reference tempo · BPM<input type="number" min={40} max={240} value={referenceBpm} onChange={(event) => setReferenceBpm(Math.max(40, Math.min(240, Number(event.target.value) || composition.bpm)))}/></label><label><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)}/>I have permission to use this audio</label><button className="btn primary" type="submit">Store local reference track</button></form></details>
    {tracks.map((track) => {
      const waveform = waveforms[track.id];
      const markers = waveform?.duration ? referenceBeatMarkers(track, composition, timeline, waveform.duration) : [];
      const selectedPoint = Math.max(0, Math.min(waveform?.duration ?? 0, waveformPoints[track.id] ?? 0));
      const scoreElapsed = referenceElapsedAtPosition(track, timeline, position, composition);
      const playheadSeconds = scoreElapsed === undefined ? undefined : (track.trimStartSeconds ?? 0) + track.offsetMs / 1000 + scoreElapsed;
      return <article className="builder-reference-track" key={track.id}>
        <label className="song-builder-check"><input type="checkbox" checked={selectedIds.includes(track.id)} onChange={(event) => { setSelectedIds((current) => event.target.checked ? [...current, track.id] : current.filter((id) => id !== track.id)); if (event.target.checked) void loadTrack(track); else elements.current[track.id]?.pause(); }}/><strong>{track.name}</strong></label>
        <span className="song-builder-muted">{track.instrument} · {track.sectionId ? composition.sections.find((item) => item.id === track.sectionId)?.title ?? "Section" : "Whole song"} · start bar {track.measure ?? 1} · offset {track.offsetMs} ms · {track.alignmentBpm ?? composition.bpm} BPM</span>
        <label>Tempo map · bar:BPM<input aria-label={`Tempo map for ${track.name}`} value={tempoMapDrafts[track.id] ?? (track.tempoMap ?? []).map((point) => `${point.measure}:${point.bpm}`).join(", ")} placeholder="1:92, 5:104" onChange={(event) => setTempoMapDrafts((current) => ({ ...current, [track.id]: event.target.value }))} /></label>
        <div className="builder-inline-actions"><button className="text-button" type="button" onClick={() => saveTempoMap(track)}>Save tempo map</button><button className="text-button" type="button" onClick={() => void removeTrack(track)}>Remove reference</button></div>
        {urls[track.id] ? <audio ref={(element) => { elements.current[track.id] = element; if (element) { const media = element as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean }; media.preservesPitch = true; media.webkitPreservesPitch = true; media.mozPreservesPitch = true; } }} controls preload="metadata" src={playbackUrls[track.id] ?? urls[track.id]} aria-label={`${track.name} reference audio`} onLoadedMetadata={(event) => applyClipEnvelope(track, event.currentTarget)} onPlay={(event) => { const factor = playbackPitchFactor(track); if (event.currentTarget.currentTime >= (track.trimEndSeconds ?? Infinity) / factor) event.currentTarget.currentTime = (track.trimStartSeconds ?? 0) / factor; applyClipEnvelope(track, event.currentTarget); }} onTimeUpdate={(event) => applyClipEnvelope(track, event.currentTarget)} onSeeked={(event) => applyClipEnvelope(track, event.currentTarget)} /> : <button className="btn" type="button" disabled={busyId === track.id} onClick={() => void loadTrack(track)}>{busyId === track.id ? "Loading…" : "Load audio and waveform"}</button>}
        <details className="builder-audio-clip-tools"><summary>Edit audio clip and export mix</summary><p>Tempo matching preserves source pitch. Pitch shift resamples the reference and compensates playback speed to keep score alignment; processing is limited to files under 30 MB and ten minutes. Enabled clips are blended into full-song WAV and compressed audio.</p><div className="song-builder-fields"><label>Trim start · seconds<input type="number" min={0} max={waveform?.duration || 3600} step={0.05} value={track.trimStartSeconds ?? 0} onChange={(event) => updateTrack(track.id, { trimStartSeconds: Math.max(0, Math.min(waveform?.duration || 3600, Number(event.target.value) || 0)) })}/></label><label>Trim end · seconds<input type="number" min={0} max={waveform?.duration || 3600} step={0.05} value={track.trimEndSeconds ?? waveform?.duration ?? ""} placeholder="End of clip" onChange={(event) => updateTrack(track.id, { trimEndSeconds: Number(event.target.value) > 0 ? Math.max((track.trimStartSeconds ?? 0) + 0.05, Number(event.target.value)) : undefined })}/></label><label>Pitch shift · {(track.pitchShiftSemitones ?? 0) > 0 ? "+" : ""}{track.pitchShiftSemitones ?? 0} semitones<input aria-label={`Pitch shift for ${track.name} in semitones`} type="range" min={-12} max={12} step={1} value={track.pitchShiftSemitones ?? 0} onChange={(event) => updateTrack(track.id, { pitchShiftSemitones: Number(event.target.value) })}/></label><label>Gain · {track.gainDb ?? 0} dB<input type="range" min={-24} max={12} step={1} value={track.gainDb ?? 0} onChange={(event) => updateTrack(track.id, { gainDb: Number(event.target.value) })}/></label><label>Fade in · seconds<input type="number" min={0} max={30} step={0.1} value={track.fadeInSeconds ?? 0} onChange={(event) => updateTrack(track.id, { fadeInSeconds: Math.max(0, Math.min(30, Number(event.target.value) || 0)) })}/></label><label>Fade out · seconds<input type="number" min={0} max={30} step={0.1} value={track.fadeOutSeconds ?? 0} onChange={(event) => updateTrack(track.id, { fadeOutSeconds: Math.max(0, Math.min(30, Number(event.target.value) || 0)) })}/></label><label className="song-builder-check"><input type="checkbox" checked={track.includeInExport ?? false} onChange={(event) => updateTrack(track.id, { includeInExport: event.target.checked })}/>Include in full-song exports</label></div></details>
        {waveform?.peaks.length ? <>
          <div className="builder-reference-waveform" role="img" aria-label={`${track.name} waveform with ${markers.length} beat markers and ${waveform.transients.length} detected transients`}>
            <svg viewBox={`0 0 ${waveform.peaks.length} 100`} preserveAspectRatio="none" onClick={(event) => { if (playbackState === "playing") return; const rect = event.currentTarget.getBoundingClientRect(); const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)); chooseWaveformPoint(track.id, ratio * waveform.duration); }}>
              {markers.map((marker, index) => <line key={`beat-${index}`} className={marker.downbeat ? "builder-waveform-downbeat" : "builder-waveform-beat"} x1={marker.seconds / waveform.duration * waveform.peaks.length} x2={marker.seconds / waveform.duration * waveform.peaks.length} y1="3" y2="97" />)}
              {waveform.peaks.map((peak, index) => { const height = peak * 82; return <rect key={index} x={index} y={(100 - height) / 2} width="0.62" height={height} rx="0.28" />; })}
              {waveform.transients.map((transient) => <line key={`transient-${transient}`} className="builder-waveform-transient" x1={transient} x2={transient} y1="5" y2="95" />)}
              <line className="builder-waveform-selected" x1={selectedPoint / waveform.duration * waveform.peaks.length} x2={selectedPoint / waveform.duration * waveform.peaks.length} y1="0" y2="100" />
              {playheadSeconds !== undefined && playheadSeconds >= 0 && playheadSeconds <= waveform.duration ? <line className="builder-waveform-playhead" x1={playheadSeconds / waveform.duration * waveform.peaks.length} x2={playheadSeconds / waveform.duration * waveform.peaks.length} y1="0" y2="100" /> : null}
            </svg>
          </div>
          <div className="builder-waveform-controls"><label>Audio point · {selectedPoint.toFixed(2)} s<input type="range" min="0" max={waveform.duration} step="0.02" value={selectedPoint} disabled={playbackState === "playing"} aria-label={`Reference audio point for ${track.name}`} onChange={(event) => chooseWaveformPoint(track.id, Number(event.target.value))} /></label><button className="btn" type="button" disabled={!position || playbackState === "playing" || !markers.length} onClick={() => alignWaveformToScore(track)}>Align point to paused score beat</button></div>
          {waveform.transients.length ? <details className="builder-waveform-transients"><summary>Detected attacks · {waveform.transients.length}</summary><div>{waveform.transients.slice(0, 40).map((index, transientIndex) => { const seconds = index / waveform.peaks.length * waveform.duration; return <button className="btn" type="button" key={index} disabled={playbackState === "playing"} onClick={() => chooseWaveformPoint(track.id, seconds)}>Attack {transientIndex + 1} · {seconds.toFixed(2)} s</button>; })}</div></details> : null}
          <small className="song-builder-muted">Beat grid follows the tempo map. Thin red markers are detected transients; click the waveform or use the slider to pick a clear attack.</small>
        </> : urls[track.id] ? <p className="song-builder-muted">{waveform?.error ?? "This browser could not decode a waveform preview."} The audio track remains available for playback.</p> : null}
      </article>;
    })}
    {!tracks.length ? <p className="song-builder-muted">No reference audio saved for this song yet.</p> : null}
    <p role="status" aria-live="polite">{selectedIds.length ? `${selectedIds.length} reference track${selectedIds.length === 1 ? "" : "s"} selected for score playback.` : "Select a reference track to sync it with the moving playhead."}</p>
  </section>;
}
