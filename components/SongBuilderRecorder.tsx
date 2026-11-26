"use client";
import { useEffect, useRef, useState } from "react";
import { deleteBuilderCompSegment, deleteBuilderTake, listBuilderCompSegments, listBuilderTakes, saveBuilderCompSegment, saveBuilderTake, type BuilderCompSegment, type BuilderTake } from "@/lib/songBuilderTakes";
import { availableTakePasses, renderBuilderComp } from "@/lib/songBuilderComping";
import { buildSongTimeline } from "@/lib/songBuilder";
import { analyzePracticeRecording, type RecordingAnalysis } from "@/lib/songRecordingAnalysis";
import type { LibrarySong, SongCompositionTrack } from "@/lib/songLibrary";
export default function SongBuilderRecorder({ song, tracks, signature, sectionId, measureCount, selectedMeasure, preferredRange, onPlay, onReplay, onStop, onMessage, onDownload }: {
  song: LibrarySong;
  tracks: SongCompositionTrack[];
  signature: string;
  sectionId: string;
  measureCount: number;
  selectedMeasure: number;
  preferredRange?: { start: number; end: number };
  onPlay: (range: { start: number; end: number }, sectionId: string) => Promise<number>;
  onReplay: (range: { start: number; end: number }, sectionId: string) => Promise<void>;
  onStop: () => void;
  onMessage: (text: string) => void;
  onDownload: (blob: Blob, name: string) => void;
}) {
  type TakePairAnalysis = { takeAId: string; takeBId: string; takeA: RecordingAnalysis; takeB: RecordingAnalysis };
  const songId = song.id;
  const [takes, setTakes] = useState<BuilderTake[]>([]);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [comparisonSelected, setComparisonSelected] = useState("");
  const [comparisonAnalysis, setComparisonAnalysis] = useState<TakePairAnalysis | null>(null);
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [comparisonUrl, setComparisonUrl] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const comparisonPlayer = useRef<HTMLAudioElement | null>(null);
  const alive = useRef(true);
  const take = takes.find(item => item.id === selected);
  const comparisonOptions = take ? takes.filter((item) => item.id !== take.id && item.sectionId === take.sectionId && item.trackId === take.trackId && item.startMeasure === take.startMeasure && item.endMeasure === take.endMeasure) : [];
  const comparisonTake = comparisonOptions.find((item) => item.id === comparisonSelected) ?? comparisonOptions.at(-1);
  const matchingAnalysis = comparisonAnalysis && comparisonAnalysis.takeAId === take?.id && comparisonAnalysis.takeBId === comparisonTake?.id ? comparisonAnalysis : null;
  const [loadingTakes, setLoadingTakes] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [rangeStart, setRangeStart] = useState(preferredRange?.start ?? selectedMeasure + 1);
  const [rangeEnd, setRangeEnd] = useState(preferredRange?.end ?? measureCount);
  const [layerPreviousTake, setLayerPreviousTake] = useState(false);
  const [recordTrackId, setRecordTrackId] = useState(tracks.find((item) => !item.muted)?.id ?? tracks[0]?.id ?? "");
  const [compSegments, setCompSegments] = useState<BuilderCompSegment[]>([]);
  const [compBusy, setCompBusy] = useState(false);
  const [compUrl, setCompUrl] = useState("");
  const selectedTrack = tracks.find((item) => item.id === recordTrackId) ?? tracks[0];
  const compTakes = takes.filter((item) => item.sectionId === sectionId && item.trackId === recordTrackId);
  useEffect(() => {
    setRangeStart(Math.max(1, Math.min(measureCount, preferredRange?.start ?? selectedMeasure + 1)));
    setRangeEnd(Math.max(1, Math.min(measureCount, preferredRange?.end ?? measureCount)));
  }, [sectionId, measureCount, selectedMeasure, preferredRange?.start, preferredRange?.end]);
  useEffect(() => {
    alive.current = true; return () => {
      alive.current = false; if (recorder.current?.state === "recording")
        recorder.current.stop(); stream.current?.getTracks().forEach(track => track.stop()); onStop();
    };
  }, []);
  useEffect(() => {
    let cancelled = false; setLoadingTakes(true); setLoadError(""); listBuilderTakes(songId).then(items => {
      if (!cancelled) {
        const legacyLane = tracks.find((item) => !item.muted)?.id ?? tracks[0]?.id;
        const normalized = items.map((item) => item.trackId || !legacyLane ? item : { ...item, trackId: legacyLane });
        setTakes(normalized);
        void Promise.all(normalized.filter((item, index) => item !== items[index]).map((item) => saveBuilderTake(item))).catch(() => onMessage("Older takes were loaded, but their lane assignment could not be saved."));
        setSelected(items.at(-1)?.id ?? "");
        setLoadingTakes(false);
      }
    }).catch(() => {
      if (!cancelled) {
        setLoadError("Recording storage is unavailable in this browser.");
        setLoadingTakes(false);
      }
    }); return () => { cancelled = true; };
  }, [songId]);
  useEffect(() => {
    let cancelled = false;
    listBuilderCompSegments(songId).then((items) => { if (!cancelled) setCompSegments(items); }).catch(() => { if (!cancelled) onMessage("Saved comp assignments could not be loaded from this browser."); });
    return () => { cancelled = true; };
  }, [songId, onMessage]);
  useEffect(() => {
    if (!take) {
      setUrl("");
      return;
    } const next = URL.createObjectURL(take.blob); setUrl(next); return () => URL.revokeObjectURL(next);
  }, [take]);
  useEffect(() => {
    if (!comparisonTake) { setComparisonUrl(""); return; }
    const next = URL.createObjectURL(comparisonTake.blob);
    setComparisonUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [comparisonTake]);
  useEffect(() => () => { if (compUrl) URL.revokeObjectURL(compUrl); }, [compUrl]);
  useEffect(() => {
    if (!tracks.some((item) => item.id === recordTrackId)) setRecordTrackId(tracks.find((item) => !item.muted)?.id ?? tracks[0]?.id ?? "");
  }, [tracks, recordTrackId]);

  async function inspectRecording(blob: Blob) {
    if (typeof AudioContext === "undefined") return {};
    const context = new AudioContext();
    try {
      const buffer = await context.decodeAudioData(await blob.arrayBuffer());
      const channel = buffer.getChannelData(0);
      const waveform = Array.from({ length: 96 }, (_, index) => {
        const start = Math.floor(index * channel.length / 96);
        const end = Math.max(start + 1, Math.floor((index + 1) * channel.length / 96));
        let peak = 0;
        for (let sample = start; sample < Math.min(channel.length, end); sample += 1) peak = Math.max(peak, Math.abs(channel[sample]));
        return Math.round(peak * 1000) / 1000;
      });
      return { durationSeconds: buffer.duration, waveform };
    } catch { return {}; }
    finally { await context.close().catch(() => undefined); }
  }
  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      onMessage("This browser does not support microphone recording.");
      return;
    } if (takes.length >= 20) {
      onMessage("Export or remove a take before recording more (20 takes per song).");
      return;
    } setBusy(true); try {
      if (!layerPreviousTake) player.current?.pause();
      comparisonPlayer.current?.pause();
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      if (!alive.current) { stream.current.getTracks().forEach(track => track.stop()); return; }
      const next = new MediaRecorder(stream.current);
      recorder.current = next;
      const chunks: BlobPart[] = [];
      const range = { start: Math.max(1, Math.min(measureCount, Math.min(rangeStart, rangeEnd))), end: Math.max(1, Math.min(measureCount, Math.max(rangeStart, rangeEnd))) };
      let offset = 0;
      next.ondataavailable = event => {
        if (event.data.size)
          chunks.push(event.data);
      };
      next.onerror = () => onMessage("Recording failed. Please try again.");
      next.onstop = async () => {
        stream.current?.getTracks().forEach(track => track.stop()); if (player.current) { player.current.pause(); player.current.loop = false; player.current.currentTime = 0; } if (alive.current) {
          setRecording(false);
          onStop();
        } const blob = new Blob(chunks, { type: next.mimeType }); const mediaInfo = await inspectRecording(blob); const saved: BuilderTake = { id: crypto.randomUUID(), songId, sectionId, trackId: recordTrackId, name: `Take ${takes.length + 1}`, notes: "", createdAt: new Date().toISOString(), offset, startMeasure: range.start, endMeasure: range.end, signature, ...mediaInfo, blob }; try {
          await saveBuilderTake(saved);
          if (alive.current) {
            setTakes(current => [...current, saved]);
            setSelected(saved.id);
            onMessage("Take saved on this device. Use headphones to keep the backing out of the microphone.");
          }
        }
        catch {
          if (alive.current)
            onMessage("The take could not be saved. Check available browser storage.");
        }
      };
      next.start();
      setRecording(true);
      const began = performance.now();
      if (layerPreviousTake && take && player.current) {
        player.current.currentTime = 0;
        player.current.loop = true;
        void player.current.play().catch(() => onMessage("The previous take could not be layered. Recording will continue with the score only."));
      }
      offset = await onPlay(range, sectionId) + (performance.now() - began) / 1000;
    }
    catch (error) {
      recorder.current?.state === "recording" && recorder.current.stop();
      stream.current?.getTracks().forEach(track => track.stop());
      onMessage(error instanceof Error ? error.message : "Microphone could not start.");
    }
    finally {
      setBusy(false);
    }
  }
  async function update(patch: Partial<BuilderTake>) {
    if (!take)
      return; const next = { ...take, ...patch }; try {
        await saveBuilderTake(next);
        setTakes(current => current.map(item => item.id === next.id ? next : item));
      }
    catch {
      onMessage("Could not save take notes.");
    }
  }
  async function assignComp(measure: number, takeId: string, pass = 1) {
    const id = `${songId}:${sectionId}:${recordTrackId}:${measure}`;
    try {
      if (!takeId) {
        await deleteBuilderCompSegment(id);
        setCompSegments((current) => current.filter((item) => item.id !== id));
        return;
      }
      const segment: BuilderCompSegment = { id, songId, sectionId, trackId: recordTrackId, measure, takeId, pass, updatedAt: new Date().toISOString() };
      await saveBuilderCompSegment(segment);
      setCompSegments((current) => [...current.filter((item) => item.id !== id), segment].sort((left, right) => left.measure - right.measure));
    } catch { onMessage("The comp assignment could not be saved in this browser."); }
  }

  async function renderComp() {
    if (!selectedTrack) return;
    setCompBusy(true);
    try {
      const blob = await renderBuilderComp(song, selectedTrack.id, sectionId, compSegments, takes);
      const next = URL.createObjectURL(blob);
      setCompUrl((current) => { if (current) URL.revokeObjectURL(current); return next; });
      onDownload(blob, `${song.title.replace(/[^a-z0-9-]/gi, "-")}-${selectedTrack.name.replace(/[^a-z0-9-]/gi, "-")}-comp.wav`);
      onMessage(`Rendered the ${selectedTrack.name} comp as an aligned WAV.`);
    } catch (error) { onMessage(error instanceof Error ? error.message : "Could not render the selected comp."); }
    finally { setCompBusy(false); }
  }

  async function playTakeWithScore(item: BuilderTake, element: HTMLAudioElement | null) {
    try {
      await onReplay({ start: item.startMeasure ?? rangeStart, end: item.endMeasure ?? rangeEnd }, item.sectionId ?? sectionId);
      if (element) {
        element.currentTime = Math.min(item.offset, element.duration || item.offset);
        await element.play();
      }
    } catch { onMessage(`Could not replay ${item.name} with the score.`); }
  }

  async function playComparedTake(item: BuilderTake, element: HTMLAudioElement | null, other: HTMLAudioElement | null) {
    other?.pause();
    await playTakeWithScore(item, element);
  }

  async function analyzeTakePair() {
    if (!take || !comparisonTake || !song.composition) return;
    setComparisonBusy(true);
    setComparisonAnalysis(null);
    try {
      const targetSection = song.composition.sections.find((item) => item.id === take.sectionId);
      const timeline = buildSongTimeline(song, take.sectionId);
      const bpm = timeline.bars.find((bar) => bar.repeat === 1 && bar.measureIndex + 1 === (take.startMeasure ?? 1))?.bpm ?? targetSection?.bpm ?? song.composition.bpm;
      const options = {
        referenceBpm: bpm,
        expectedFirstOnsetMs: Math.max(0, take.offset * 1000),
        meter: targetSection?.timeSignature ?? song.composition.timeSignature,
        subdivisionsPerBeat: Math.max(1, Math.round(song.composition.subdivision / 4)),
        maxDurationMs: 240_000,
        ...(take.trackId && ["guitar", "ukulele", "bass", "piano", "vocals"].includes(tracks.find((item) => item.id === take.trackId)?.instrument ?? "") ? { instrumentProfile: "acoustic" as const, pitchScoringMode: "root" as const } : { pitchScoringMode: "timing" as const }),
      };
      const a = await analyzePracticeRecording(take.blob, options);
      const b = await analyzePracticeRecording(comparisonTake.blob, { ...options, expectedFirstOnsetMs: Math.max(0, comparisonTake.offset * 1000) });
      setComparisonAnalysis({ takeAId: take.id, takeBId: comparisonTake.id, takeA: a, takeB: b });
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Practice takes could not be analyzed in this browser.");
    } finally { setComparisonBusy(false); }
  }

  return <section className="song-builder-card card" aria-label="Practice recording" data-song-id={songId}>
    <h2>Record a practice take</h2>
    <p>Record a selected section range as a looped punch-in. Stop after one or more passes; record again to compare alternate takes. Use headphones. Audio stays on this device and outside composition backups.</p>
    <div className="song-builder-fields"><label>Recording lane<select value={recordTrackId} onChange={(event) => { const next = event.target.value; player.current?.pause(); comparisonPlayer.current?.pause(); onStop(); setRecordTrackId(next); setSelected(takes.find((item) => item.trackId === next)?.id ?? ""); }}>{tracks.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.instrument}</option>)}</select></label><label>First bar<input type="number" min={1} max={measureCount} value={rangeStart} onChange={(event) => setRangeStart(Math.max(1, Math.min(measureCount, Number(event.target.value) || 1)))}/></label><label>Last bar<input type="number" min={rangeStart} max={measureCount} value={rangeEnd} onChange={(event) => setRangeEnd(Math.max(rangeStart, Math.min(measureCount, Number(event.target.value) || rangeStart)))}/></label></div>
    <label className="song-builder-check"><input type="checkbox" checked={layerPreviousTake} disabled={!take} onChange={(event) => setLayerPreviousTake(event.target.checked)}/>Play the selected take underneath the next pass</label>
    <button className="btn primary" type="button" disabled={busy} onClick={() => recording ? recorder.current?.stop() : void start()}>{busy ? "Preparing…" : recording ? "Stop recording" : "Record with arrangement"}</button>
    <p role="status">{loadingTakes ? "Loading takes…" : loadError || `${takes.length} saved takes`}</p>
    <label>Saved take<select value={selected} onChange={e => { player.current?.pause(); comparisonPlayer.current?.pause(); onStop(); setSelected(e.target.value); }}>
      <option value="">Choose a take</option>{takes.map(item => <option key={item.id} value={item.id}>{tracks.find((part) => part.id === item.trackId)?.name ?? "Unassigned lane"} · {item.name} · {new Date(item.createdAt).toLocaleString()}</option>)}</select>
    </label>{take ? <>
      <label>Take name<input key={take.id + "name"} defaultValue={take.name} onBlur={e => void update({ name: e.target.value.slice(0, 80) })} />
      </label>
      <label>Practice notes<textarea key={take.id} defaultValue={take.notes} onBlur={e => void update({ notes: e.target.value.slice(0, 4000) })} />
      </label>
      <audio ref={player} controls src={url} onPause={onStop} onEnded={onStop} />
      {take.waveform?.length ? <svg className="builder-take-waveform" viewBox="0 0 960 72" role="img" aria-label={`${take.name} audio waveform`}><line x1="0" y1="36" x2="960" y2="36" />{take.waveform.map((peak, index) => <line key={index} x1={index * 10} x2={index * 10} y1={36 - peak * 32} y2={36 + peak * 32} />)}</svg> : null}
      <button className="btn" type="button" onClick={() => void playComparedTake(take, player.current, comparisonPlayer.current)}>Replay with score</button>
      <a className="btn" href={url} download={`${take.name.replace(/[^a-z0-9-]/gi, "-")}.${take.blob.type.includes("mp4") ? "m4a" : "webm"}`}>Download take</a>
      <button className="btn" type="button" onClick={async () => {
        try {
          player.current?.pause(); comparisonPlayer.current?.pause(); onStop();
          const dependentSegments = compSegments.filter((item) => item.takeId === take.id);
          await Promise.all(dependentSegments.map((item) => deleteBuilderCompSegment(item.id)));
          await deleteBuilderTake(take.id);
          setCompSegments((current) => current.filter((item) => item.takeId !== take.id));
          setTakes(current => current.filter(item => item.id !== take.id));
          setSelected("");
        }
        catch {
          onMessage("Could not remove the take.");
        }
      }}>Remove take</button>{take.signature !== signature ? <p role="status">The score has changed since this take was recorded. Alignment may differ.</p> : null}
      <details className="builder-take-comparison">
        <summary>Compare practice takes{comparisonOptions.length ? ` · ${comparisonOptions.length + 1} matching takes` : ""}</summary>
        <p>Compare recordings made on the same lane, section, and bar range. Waveforms are shown at their original take lengths; analysis estimates timing and pitch and can be less reliable with background noise.</p>
        {comparisonOptions.length ? <>
          <label>Take B<select value={comparisonTake?.id ?? ""} onChange={(event) => { comparisonPlayer.current?.pause(); onStop(); setComparisonSelected(event.target.value); }}>
            {comparisonOptions.map((item) => <option key={item.id} value={item.id}>{item.name} · {new Date(item.createdAt).toLocaleString()}</option>)}
          </select></label>
          {comparisonTake ? <div className="builder-take-comparison-grid">
            {[take, comparisonTake].map((item, index) => {
              const audio = index === 0 ? player : comparisonPlayer;
              const other = index === 0 ? comparisonPlayer : player;
              const source = index === 0 ? url : comparisonUrl;
              const analysis = matchingAnalysis ? index === 0 ? matchingAnalysis.takeA : matchingAnalysis.takeB : null;
              return <article key={item.id}>
                <h3>{index === 0 ? "Take A" : "Take B"} · {item.name}</h3>
                <small>{item.durationSeconds ? `${item.durationSeconds.toFixed(1)} sec` : "Duration unavailable"} · {item.trackId ? tracks.find((part) => part.id === item.trackId)?.name ?? "Track" : "Track"} · bars {item.startMeasure ?? 1}–{item.endMeasure ?? item.startMeasure ?? 1}</small>
                {item.waveform?.length ? <svg className={`builder-take-waveform ${index === 0 ? "is-take-a" : "is-take-b"}`} viewBox="0 0 960 72" role="img" aria-label={`${index === 0 ? "Take A" : "Take B"} waveform`}><line x1="0" y1="36" x2="960" y2="36" />{item.waveform.map((peak, peakIndex) => <line key={peakIndex} x1={peakIndex * 10} x2={peakIndex * 10} y1={36 - peak * 32} y2={36 + peak * 32} />)}</svg> : <p>Waveform preview is unavailable.</p>}
                {index === 1 ? <audio ref={audio} controls src={source} onPause={onStop} onEnded={onStop} aria-label={`Listen to ${item.name}`} /> : null}
                <button className="btn" type="button" onClick={() => void playComparedTake(item, audio.current, other.current)}>Play {index === 0 ? "A" : "B"} with score</button>
                {analysis ? <dl className="builder-take-analysis">
                  <div><dt>Timing consistency</dt><dd>{analysis.timingConsistencyPercent}%</dd></div>
                  <div><dt>Tempo drift</dt><dd>{analysis.tempoDriftPercent > 0 ? "+" : ""}{analysis.tempoDriftPercent}%</dd></div>
                  <div><dt>Average timing</dt><dd>{Math.abs(analysis.averageOffsetMs)} ms {analysis.timingTendency}</dd></div>
                  <div><dt>Pitch estimate</dt><dd>{analysis.detectedPitch ? `${analysis.detectedPitch.note} · ${Math.round(analysis.detectedPitch.confidence * 100)}% confidence` : "No stable pitch detected"}</dd></div>
                  {analysis.chordAccuracyScore !== null ? <div><dt>Harmony estimate</dt><dd>{analysis.chordAccuracyScore}%</dd></div> : null}
                  <div><dt>Signal quality</dt><dd>{analysis.recordingSuitability}{analysis.scoreReliability ? ` · ${analysis.scoreReliability} evidence` : ""}</dd></div>
                </dl> : <p className="song-builder-muted">Analyze both recordings to see a timing and pitch comparison.</p>}
              </article>;
            })}
          </div> : null}
          <div className="builder-inline-actions"><button className="btn primary" type="button" disabled={comparisonBusy || !comparisonTake} onClick={() => void analyzeTakePair()}>{comparisonBusy ? "Analyzing takes…" : "Analyze A and B"}</button>{matchingAnalysis ? <span role="status">Timing consistency: Take A {matchingAnalysis.takeA.timingConsistencyPercent}% · Take B {matchingAnalysis.takeB.timingConsistencyPercent}%</span> : null}</div>
        </> : <p>Record another take with this lane and bar range to compare it here.</p>}
      </details>
      </> : null}
    <details className="builder-take-comping"><summary>Comp a recording lane · {selectedTrack?.name ?? "Track"}</summary><p>Select the take and loop pass to use for each bar. The comp is rendered as an aligned WAV; original takes remain unchanged.</p>{selectedTrack ? <div className="builder-comp-bars">{Array.from({ length: measureCount }, (_, index) => { const measure = index + 1; const segment = compSegments.find((item) => item.sectionId === sectionId && item.trackId === selectedTrack.id && item.measure === measure); const choices = compTakes.filter((item) => measure >= (item.startMeasure ?? 1) && measure <= (item.endMeasure ?? item.startMeasure ?? 1)); const chosenTake = choices.find((item) => item.id === segment?.takeId); return <div key={measure}><strong>Bar {measure}</strong><select aria-label={`Take for ${selectedTrack.name}, bar ${measure}`} value={segment?.takeId ?? ""} onChange={(event) => void assignComp(measure, event.target.value, 1)}><option value="">No comp clip</option>{choices.map((item) => <option key={item.id} value={item.id}>{item.name} · {new Date(item.createdAt).toLocaleTimeString()}</option>)}</select>{chosenTake ? <label>Pass<select aria-label={`Loop pass for bar ${measure}`} value={segment?.pass ?? 1} onChange={(event) => void assignComp(measure, chosenTake.id, Number(event.target.value))}>{Array.from({ length: availableTakePasses(song, chosenTake) }, (_, pass) => <option key={pass + 1} value={pass + 1}>Pass {pass + 1}</option>)}</select></label> : null}</div>; })}</div> : null}<div className="builder-inline-actions"><button className="btn primary" type="button" disabled={compBusy || !compTakes.length} onClick={() => void renderComp()}>{compBusy ? "Rendering comp…" : "Render and download comp WAV"}</button></div>{compUrl ? <audio controls src={compUrl} aria-label={`Preview ${selectedTrack?.name ?? "track"} comp`} /> : null}</details></section>;
}
