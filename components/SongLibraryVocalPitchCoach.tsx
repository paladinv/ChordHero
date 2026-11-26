"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { LibrarySong } from "../lib/songLibrary";
import { centsFromTarget, estimateVocalPitch, parseVocalTargetNotes } from "../lib/songLibraryVocalPitch";

const noteName = (midi: number) => `${["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "A♭", "A", "B♭", "B"][(midi % 12 + 12) % 12]}${Math.floor(midi / 12) - 1}`;

export default function SongLibraryVocalPitchCoach({ song }: { song: LibrarySong }) {
  const audioRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const startingRef = useRef(false);
  const generationRef = useRef(0);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [estimate, setEstimate] = useState<ReturnType<typeof estimateVocalPitch>>();
  const [message, setMessage] = useState("");
  const [trackId, setTrackId] = useState("");
  const [manualTargets, setManualTargets] = useState("");
  const [targetIndex, setTargetIndex] = useState(0);
  const tracks = useMemo(() => (song.composition?.tracks ?? []).filter((track) => track.instrument === "vocals" || song.composition?.sections.some((section) => (section.measuresByTrack[track.id] ?? []).some((measure) => measure.events.some((event) => event.kind === "note" && event.midiPitches?.length)))), [song]);
  const activeTrackId = tracks.some((track) => track.id === trackId) ? trackId : tracks[0]?.id;
  const composedTargets = useMemo(() => {
    const track = song.composition?.tracks.find((item) => item.id === activeTrackId);
    if (!song.composition || !track) return [];
    return song.composition.sections.flatMap((section) => section.measuresByTrack[track.id] ?? []).flatMap((measure) => measure.events.slice().sort((a, b) => a.startBeat - b.startBeat)).filter((event) => event.kind === "note" && event.midiPitches?.length).map((event) => event.midiPitches![0]).slice(0, 128);
  }, [activeTrackId, song.composition]);
  const targets = composedTargets.length ? composedTargets : parseVocalTargetNotes(manualTargets);
  const target = targets[targetIndex];
  const cents = estimate && target !== undefined ? centsFromTarget(estimate.midi, target) : undefined;

  const stop = () => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    void audioRef.current?.close(); audioRef.current = null;
    setActive(false); setEstimate(undefined);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      void audioRef.current?.close();
    };
  }, []);

  const start = async () => {
    if (startingRef.current || active || !mountedRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) { setMessage("Microphone input is unavailable in this browser."); return; }
    const generation = generationRef.current;
    startingRef.current = true; setStarting(true); setMessage("Waiting for microphone permission…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!mountedRef.current || generation !== generationRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      const context = new AudioContext();
      audioRef.current = context;
      const analyser = context.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      setActive(true); setMessage("Listening locally. Audio is analyzed in memory and is not recorded or uploaded.");
      timerRef.current = window.setInterval(() => {
        if (!mountedRef.current) return;
        analyser.getFloatTimeDomainData(samples);
        const next = estimateVocalPitch(samples, context.sampleRate);
        setEstimate((previous) => previous?.note === next?.note && previous?.confidence === next?.confidence ? previous : next);
      }, 120);
    } catch (error) { if (mountedRef.current) { setMessage(error instanceof Error ? error.message : "Could not open the microphone."); stop(); } }
    finally { startingRef.current = false; if (mountedRef.current) setStarting(false); }
  };

  return <section className="library-management-card vocal-pitch-coach" aria-label="Local vocal pitch coach">
    <span className="label">Vocal practice · local pitch estimate</span><h3>Practice the melody in your range</h3>
    {tracks.length > 0 && <label>Melody track<select value={activeTrackId ?? ""} onChange={(event) => { setTrackId(event.target.value); setTargetIndex(0); }}><option value="">Choose a vocal/melody track</option>{tracks.map((track) => <option key={track.id} value={track.id}>{track.name}</option>)}</select></label>}
    {!composedTargets.length && <label>Target notes (e.g. C4 D4 E4)<textarea rows={2} maxLength={600} value={manualTargets} onChange={(event) => { setManualTargets(event.target.value); setTargetIndex(0); }} placeholder="Paste or enter a melody note sequence" /></label>}
    {targets.length > 0 ? <div className="vocal-target-row"><span>Target {targetIndex + 1}/{targets.length}: <strong>{noteName(target!)}</strong></span><button className="text-button" type="button" onClick={() => setTargetIndex((index) => (index + 1) % targets.length)}>Next note</button></div> : <p className="muted">Add a vocal melody track or enter target notes. Chord symbols alone do not provide reliable melody pitches.</p>}
    <div className="vocal-pitch-readout" aria-live="polite"><strong>{estimate?.note ?? (active ? "Listening…" : "Microphone off")}</strong>{estimate && <span>{estimate.frequencyHz} Hz · {estimate.confidence}% confidence{cents !== undefined ? ` · ${cents > 0 ? "+" : ""}${cents} cents vs target` : ""}</span>}</div>
    {active ? <button className="btn" type="button" onClick={stop}>Stop listening</button> : <button className="btn primary" type="button" onClick={() => void start()} disabled={targets.length === 0 || starting}>{starting ? "Waiting for permission…" : "Enable microphone and sing"}</button>}
    <p className="muted">A lightweight monophonic estimate; room noise, harmony, and octave errors can affect it. It is practice feedback, not a vocal-health assessment.</p>{message && <p role="status" className="muted">{message}</p>}
  </section>;
}
