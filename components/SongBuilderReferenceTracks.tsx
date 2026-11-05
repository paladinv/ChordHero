"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LibrarySong, SongBackingTrack, SongComposition, SongLibraryState } from "@/lib/songLibrary";
import type { SongTimeline } from "@/lib/songBuilder";
import { deleteRecording, loadRecording, saveRecording } from "@/lib/songRecording";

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

function referenceTempo(track: SongBackingTrack, measure: number, fallback: number) {
  return [...(track.tempoMap ?? [])].filter((point) => point.measure <= measure).sort((left, right) => left.measure - right.measure).at(-1)?.bpm ?? track.alignmentBpm ?? fallback;
}

export default function SongBuilderReferenceTracks({ song, composition, library, sectionId, playbackState, timeline, position, currentBpm, onApplyLibrary, onMessage }: Props) {
  const tracks = useMemo(() => library.backingTracks.filter((item) => item.songId === song.id).slice(0, 16), [library.backingTracks, song.id]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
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

  async function loadTrack(track: SongBackingTrack) {
    if (urls[track.id] || busyId) return;
    setBusyId(track.id);
    try {
      const blob = await loadRecording(`backing-track:${track.id}`);
      if (!blob) throw new Error(`${track.name} is not available on this device. Relink it in Song Library.`);
      const url = URL.createObjectURL(blob);
      setUrls((current) => ({ ...current, [track.id]: url }));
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
      const track: SongBackingTrack = { id, songId: song.id, name: (name.trim() || file.name).slice(0, 120), instrument, sectionId: anchorSectionId || undefined, measure: Math.max(1, Math.min(9999, Math.round(Number(anchorMeasure) || 1))), beat: 1, offsetMs: Math.max(-3_600_000, Math.min(3_600_000, Math.round(Number(offset) || 0))), alignmentBpm: bpm, tempoMap: [{ measure: 1, bpm }], mimeType: file.type, sizeBytes: file.size, rightsConfirmedAt: new Date().toISOString(), createdAt: new Date().toISOString() };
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
      onApplyLibrary({ ...library, backingTracks: library.backingTracks.filter((item) => item.id !== track.id) });
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not remove the local reference audio."); }
  }

  useEffect(() => {
    for (const track of tracks) {
      const audio = elements.current[track.id];
      if (!audio || !selectedIds.includes(track.id) || playbackState !== "playing" || !position) {
        if (audio && !audio.paused && playbackState !== "playing") audio.pause();
        continue;
      }
      if (track.sectionId && position.sectionId !== track.sectionId) { audio.pause(); continue; }
      const startIndex = timeline.bars.findIndex((bar) => (!track.sectionId || bar.sectionId === track.sectionId) && (!track.measure || bar.measureIndex + 1 === track.measure));
      const currentIndex = position.barIndex;
      if (startIndex >= 0 && currentIndex < startIndex) { audio.pause(); continue; }
      const activeStart = startIndex >= 0 ? startIndex : 0;
      const elapsedBars = timeline.bars.slice(activeStart, currentIndex).filter((bar) => !track.sectionId || bar.sectionId === track.sectionId);
      let sourceSeconds = track.offsetMs / 1000;
      for (const bar of elapsedBars) sourceSeconds += bar.measureBeats * 60 / referenceTempo(track, bar.measureIndex + 1, composition.bpm);
      const currentBar = timeline.bars[currentIndex];
      if (!currentBar) continue;
      sourceSeconds += position.beat * 60 / referenceTempo(track, currentBar.measureIndex + 1, composition.bpm);
      if (sourceSeconds < 0) { audio.pause(); continue; }
      const nativeBpm = referenceTempo(track, currentBar.measureIndex + 1, composition.bpm);
      audio.playbackRate = Math.max(0.5, Math.min(2, currentBpm / nativeBpm));
      if (audio.readyState >= 1 && Math.abs(audio.currentTime - sourceSeconds) > 0.4) {
        const safeTime = Number.isFinite(audio.duration) ? Math.min(sourceSeconds, Math.max(0, audio.duration - 0.03)) : sourceSeconds;
        audio.currentTime = safeTime;
      }
      if (audio.paused) void audio.play().catch(() => { if (!errorReported.current.has(track.id)) { errorReported.current.add(track.id); onMessage(`Could not sync ${track.name}. Press play on its audio control to allow playback.`); } });
    }
  }, [tracks, selectedIds, playbackState, position, timeline, currentBpm, composition.bpm, onMessage]);

  return <section className="song-builder-card card builder-reference-tracks" aria-label="Reference audio tracks">
    <h2>Reference audio</h2>
    <p>Attach local backing tracks or stems, map tempo changes by bar, then select tracks to follow the arrangement playhead. Audio is stored on this device and excluded from library backups.</p>
    <details><summary>Add a reference track</summary><form className="song-builder-fields" onSubmit={(event) => void addTrack(event)}><label>Audio file<input name="reference-audio" type="file" accept="audio/*" required /></label><label>Track name<input maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. reference mix" /></label><label>Part<select value={instrument} onChange={(event) => setInstrument(event.target.value as SongBackingTrack["instrument"])}><option value="other">Other</option><option value="vocals">Vocals</option><option value="guitar">Guitar</option><option value="bass">Bass</option><option value="drums">Drums</option></select></label><label>Section<select value={anchorSectionId} onChange={(event) => setAnchorSectionId(event.target.value)}><option value="">Whole song</option>{composition.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label>Start bar<input type="number" min={1} max={9999} value={anchorMeasure} onChange={(event) => setAnchorMeasure(event.target.value)} /></label><label>Audio offset · ms<input type="number" min={-3600000} max={3600000} step={50} value={offset} onChange={(event) => setOffset(event.target.value)} /></label><label>Reference tempo · BPM<input type="number" min={40} max={240} value={referenceBpm} onChange={(event) => setReferenceBpm(Math.max(40, Math.min(240, Number(event.target.value) || composition.bpm)))}/></label><label><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)}/>I have permission to use this audio</label><button className="btn primary" type="submit">Store local reference track</button></form></details>
    {tracks.map((track) => <article className="builder-reference-track" key={track.id}><label className="song-builder-check"><input type="checkbox" checked={selectedIds.includes(track.id)} onChange={(event) => { setSelectedIds((current) => event.target.checked ? [...current, track.id] : current.filter((id) => id !== track.id)); if (event.target.checked) void loadTrack(track); else elements.current[track.id]?.pause(); }}/><strong>{track.name}</strong></label><span className="song-builder-muted">{track.instrument} · {track.sectionId ? composition.sections.find((item) => item.id === track.sectionId)?.title ?? "Section" : "Whole song"} · start bar {track.measure ?? 1} · offset {track.offsetMs} ms · {track.alignmentBpm ?? composition.bpm} BPM</span><label>Tempo map · bar:BPM<input aria-label={`Tempo map for ${track.name}`} value={tempoMapDrafts[track.id] ?? (track.tempoMap ?? []).map((point) => `${point.measure}:${point.bpm}`).join(", ")} placeholder="1:92, 5:104" onChange={(event) => setTempoMapDrafts((current) => ({ ...current, [track.id]: event.target.value }))} /></label><button className="text-button" type="button" onClick={() => saveTempoMap(track)}>Save tempo map</button>{urls[track.id] ? <audio ref={(element) => { elements.current[track.id] = element; }} controls preload="metadata" src={urls[track.id]} aria-label={`${track.name} reference audio`} /> : <button className="btn" type="button" disabled={busyId === track.id} onClick={() => void loadTrack(track)}>{busyId === track.id ? "Loading…" : "Load audio"}</button>}<button className="text-button" type="button" onClick={() => void removeTrack(track)}>Remove reference</button></article>)}
    {!tracks.length ? <p className="song-builder-muted">No reference audio saved for this song yet.</p> : null}
    <p role="status" aria-live="polite">{selectedIds.length ? `${selectedIds.length} reference track${selectedIds.length === 1 ? "" : "s"} selected for score playback.` : "Select a reference track to sync it with the moving playhead."}</p>
  </section>;
}
