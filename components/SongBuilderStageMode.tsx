"use client";

import { useEffect, useRef } from "react";
import type { LibrarySong, SongComposition, SongCompositionSection } from "@/lib/songLibrary";
import type { TimelineBar } from "@/lib/songBuilder";
import { BUILDER_SHEET_HEIGHT, BUILDER_SHEET_WIDTH, drawNotationPage, type NotationView } from "@/lib/songBuilderExport";
import type { ScoreSettings } from "./SongBuilderTools";

type Props = {
  song: LibrarySong;
  composition: SongComposition;
  bars: TimelineBar[];
  view: NotationView;
  score: ScoreSettings;
  page: number;
  pageCount: number;
  position: { barIndex: number; beat: number } | null;
  playbackState: string;
  currentSection?: SongCompositionSection;
  currentBpm: number;
  cue?: string;
  autoFollow: boolean;
  loop: boolean;
  tempo: number;
  countIn: number;
  midiInputs: Array<{ id: string; name: string }>;
  midiInputId: string;
  footswitchPitch: number;
  footswitchAction: "play-pause" | "next-page";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onPage: (page: number) => void;
  onAutoFollow: (enabled: boolean) => void;
  onLoop: (enabled: boolean) => void;
  onTempo: (tempo: number) => void;
  onConnectMidi: () => void;
  onMidiInput: (id: string) => void;
  onFootSwitchPitch: (pitch: number) => void;
  onFootswitchAction: (action: "play-pause" | "next-page") => void;
  onExit: () => void;
};

export default function SongBuilderStageMode(props: Props) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<HTMLElement | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    try {
      const image = drawNotationPage(props.song, props.bars, props.view, props.page, props.position ? { barIndex: props.position.barIndex, fraction: Math.max(0, Math.min(1, props.position.beat / (props.bars.find((bar) => bar.index === props.position!.barIndex)?.measureBeats ?? 4))) } : null, props.score);
      target.width = BUILDER_SHEET_WIDTH;
      target.height = BUILDER_SHEET_HEIGHT;
      const context = target.getContext("2d");
      context?.clearRect(0, 0, target.width, target.height);
      context?.drawImage(image, 0, 0);
    } catch { /* The accessible transport controls remain available if canvas drawing fails. */ }
  }, [props.song, props.bars, props.view, props.score, props.page, props.position?.barIndex, props.position?.beat]);

  useEffect(() => {
    let active = true;
    let sentinel: { release: () => Promise<void> } | null = null;
    const request = (navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request;
    if (request) void request.call((navigator as Navigator & { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock, "screen").then((lock) => {
      if (active) { sentinel = lock; wakeLock.current = lock; }
      else void lock.release();
    }).catch(() => undefined);
    return () => { active = false; if (sentinel) void sentinel.release(); wakeLock.current = null; };
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stage.current?.requestFullscreen?.();
    } catch { /* Fullscreen is optional; stage mode remains usable in-page. */ }
  }

  const playing = ["playing", "count-in", "loading"].includes(props.playbackState);
  const bar = props.position ? props.bars.find((item) => item.index === props.position!.barIndex) : undefined;

  return <section ref={stage} className="builder-stage-mode" aria-label="Song Builder stage mode">
    <header className="builder-stage-header"><div><span className="label">Stage mode · {props.song.title}</span><strong>{props.currentSection?.title ?? "Ready to rehearse"}</strong><small>{props.playbackState === "count-in" ? `Count in · ${props.countIn}` : bar ? `Bar ${bar.measureIndex + 1} · beat ${Number((props.position?.beat ?? 1).toFixed(1))} · ${props.currentBpm} BPM` : `${props.composition.bpm} BPM · ${props.composition.timeSignature}`}{props.cue ? ` · ${props.cue}` : ""}</small></div><div className="builder-inline-actions"><button className="btn" type="button" onClick={() => void toggleFullscreen()}>Fullscreen</button><button className="btn" type="button" onClick={props.onExit}>Exit stage mode</button></div></header>
    <div className="builder-stage-score"><canvas ref={canvas} aria-label={`${props.song.title} score, page ${props.page + 1} of ${props.pageCount}`} /></div>
    <div className="builder-stage-transport" aria-label="Stage transport controls">
      {!playing && props.playbackState !== "paused" ? <button className="btn primary" type="button" onClick={props.onStart}>Start with count-in</button> : null}
      {playing ? <button className="btn primary" type="button" onClick={props.onPause}>Pause</button> : null}
      {props.playbackState === "paused" ? <button className="btn primary" type="button" onClick={props.onResume}>Resume</button> : null}
      <button className="btn" type="button" onClick={props.onStop} disabled={!playing && props.playbackState !== "paused"}>Stop</button>
      <label className="song-builder-check"><input type="checkbox" checked={props.loop} onChange={(event) => props.onLoop(event.target.checked)} /> Loop</label>
      <label className="song-builder-check"><input type="checkbox" checked={props.autoFollow} onChange={(event) => props.onAutoFollow(event.target.checked)} /> Follow score</label>
      <label>Playback tempo · {props.tempo}%<input type="range" min="50" max="200" step="5" value={props.tempo} onChange={(event) => props.onTempo(Number(event.target.value))} /></label>
      <div className="builder-inline-actions"><button type="button" className="btn" disabled={props.page <= 0} onClick={() => props.onPage(props.page - 1)}>Previous page</button><span>Page {props.page + 1} / {props.pageCount}</span><button type="button" className="btn" disabled={props.page >= props.pageCount - 1} onClick={() => props.onPage(props.page + 1)}>Next page</button></div>
    </div>
    <details className="builder-stage-footswitch"><summary>Hands-free controls</summary><p>Keyboard: Space plays or pauses, ← / → changes page when follow score is off, and Escape exits stage mode. A MIDI footswitch can use a note-on trigger.</p>
      <div className="song-builder-fields"><button type="button" className="btn" onClick={props.onConnectMidi}>Connect MIDI input</button><label>MIDI device<select value={props.midiInputId} onChange={(event) => props.onMidiInput(event.target.value)}><option value="">Select input</option>{props.midiInputs.map((input) => <option value={input.id} key={input.id}>{input.name}</option>)}</select></label><label>Footswitch note · MIDI<input type="number" min="0" max="127" value={props.footswitchPitch} onChange={(event) => props.onFootSwitchPitch(Math.max(0, Math.min(127, Number(event.target.value) || 0)))}/></label><label>Footswitch action<select value={props.footswitchAction} onChange={(event) => props.onFootswitchAction(event.target.value as "play-pause" | "next-page")}><option value="play-pause">Play / pause</option><option value="next-page">Next page</option></select></label></div>
    </details>
  </section>;
}
