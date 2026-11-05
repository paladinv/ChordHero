"use client";

import { useEffect, useMemo, useState } from "react";
import { analyzeChordCalibration, type ChordCalibrationSignature } from "../lib/songRecordingAnalysis";
import { useRightHandCapture } from "../lib/rightHandCapture";
import { legacyRightHandChordCalibrationKey, rightHandChordCalibrationKey } from "../lib/rightHandCalibrationProfiles";

export type ChordCalibrationProfile = {
  instrument: "acoustic" | "electric";
  tuning: string;
  updatedAt: string;
  setupId?: string;
  setupName?: string;
  signatures: Record<string, ChordCalibrationSignature>;
};

type Props = {
  chords: string[];
  instrument: "acoustic" | "electric";
  setupId?: string;
  setupName?: string;
  initialTuning?: string;
  onTuningChange?: (tuning: string) => void;
  showTuning?: boolean;
  onChange: (profile: ChordCalibrationProfile | null) => void;
  onBeforeRecord?: () => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
};

const STORAGE_KEY = "chord-hero:right-hand:chord-calibration:v1";
const normalizeChord = (value: string) => value.trim().toUpperCase();

function readProfiles(): Record<string, ChordCalibrationProfile> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, ChordCalibrationProfile> : {};
  } catch { return {}; }
}

export default function RightHandChordCalibration({ chords, instrument, setupId, setupName, initialTuning = "E A D G B E", onTuningChange, showTuning = true, onChange, onBeforeRecord, onBusyChange }: Props) {
  const [tuning, setTuning] = useState(initialTuning);
  const [profile, setProfile] = useState<ChordCalibrationProfile | null>(null);
  const [recordingChord, setRecordingChord] = useState<string | null>(null);
  const [message, setMessage] = useState("Play each target chord once. Only its compact frequency signature is kept.");
  const uniqueChords = useMemo(() => [...new Set(chords.map(normalizeChord).filter(Boolean))].slice(0, 8), [chords]);
  const activeSetupId = setupId?.trim() || `default-${instrument}`;
  const profileKey = rightHandChordCalibrationKey(activeSetupId, instrument, tuning);
  const capture = useRightHandCapture(`${profileKey}:${uniqueChords.join(",")}`);
  useEffect(() => () => onBusyChange?.(false), [onBusyChange]);
  useEffect(() => { setTuning(initialTuning); }, [initialTuning]);

  useEffect(() => {
    const profiles = readProfiles();
    let next: ChordCalibrationProfile | null = profiles[profileKey] ?? null;
    // Migrate the former instrument+tuning key only into its matching default setup.
    // Custom guitars sharing the same tuning must not inherit another guitar's signature.
    if (!next && activeSetupId === `default-${instrument}`) {
      const legacyKey = legacyRightHandChordCalibrationKey(instrument, tuning);
      const legacy = profiles[legacyKey];
      if (legacy) {
        next = { ...legacy, setupId: activeSetupId, setupName: setupName ?? legacy.setupName };
        profiles[profileKey] = next;
        delete profiles[legacyKey];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
      }
    }
    next = next ? { ...next, setupId: activeSetupId, setupName: setupName ?? next.setupName } : null;
    setProfile(next); onChange(next);
  }, [activeSetupId, instrument, onChange, profileKey, setupName, tuning]);

  const persist = (next: ChordCalibrationProfile | null) => {
    const profiles = readProfiles();
    if (next) profiles[profileKey] = next; else delete profiles[profileKey];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
    setProfile(next); onChange(next);
  };

  const recordChord = async (chord: string) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setMessage("Chord calibration is unavailable in this browser."); return; }
    const token = capture.begin(); if (token === null) return;
    setRecordingChord(chord); onBusyChange?.(true);
    try {
      await onBeforeRecord?.(); if (!capture.valid(token)) return;
      const stream = await capture.microphone(token); if (!stream) return;
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream); capture.recorder.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = async () => {
        if (!capture.valid(token)) return;
        stream.getTracks().forEach((track) => track.stop());
        setMessage(`Analysing ${chord}…`);
        try {
          const signature = await analyzeChordCalibration(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }), chord);
          if (!capture.valid(token)) return;
          if (signature.signalConfidence < 20) { setMessage(`${chord} was too quiet to learn reliably. Move closer and play it again.`); setRecordingChord(null); capture.cleanup(); onBusyChange?.(false); return; }
          const next: ChordCalibrationProfile = { instrument, tuning: tuning.trim(), updatedAt: new Date().toISOString(), setupId: activeSetupId, setupName, signatures: { ...(profile?.signatures ?? {}), [normalizeChord(chord)]: signature } };
          persist(next); setMessage(`${chord} learned locally at ${signature.signalConfidence}% signal confidence.`);
        } catch { if (!capture.valid(token)) return; setMessage(`${chord} could not be decoded. Try one clean, sustained chord.`); }
        setRecordingChord(null); capture.cleanup(); onBusyChange?.(false);
      };
      recorder.start(); setMessage(`Recording ${chord}… play once and let it ring.`);
      capture.later(token, () => { if (recorder.state === "recording") recorder.stop(); }, 2200);
    } catch { if (capture.valid(token)) { capture.cleanup(); setMessage("Microphone permission was not granted. Existing signatures remain available."); setRecordingChord(null); onBusyChange?.(false); } }
  };

  if (!uniqueChords.length) return <p className="calibration-empty">Choose a chord progression to calibrate chord recognition.</p>;
  const completed = uniqueChords.filter((chord) => profile?.signatures[normalizeChord(chord)]).length;
  return (
    <section className="chord-calibration-wizard" aria-labelledby="chord-calibration-title">
      <header><div><span className="label">Private chord calibration</span><h4 id="chord-calibration-title">Teach this guitar&apos;s target chords</h4></div><strong>{completed} / {uniqueChords.length}</strong></header>
      <p className="calibration-profile-context">For <strong>{setupName || `${instrument} guitar`}</strong> · {instrument} · {tuning.trim() || "tuning not set"}{profile?.updatedAt && Number.isFinite(Date.parse(profile.updatedAt)) ? ` · updated ${new Date(profile.updatedAt).toLocaleDateString()}` : ""}. Signatures are kept separately for each guitar setup and tuning.</p>
      {showTuning ? <label>Tuning<input value={tuning} disabled={Boolean(recordingChord)} onChange={(event) => { const next = event.target.value.slice(0, 24); setTuning(next); onTuningChange?.(next); }} aria-label="Guitar tuning for chord calibration" /></label> : null}
      <div className="chord-calibration-steps">{uniqueChords.map((chord) => {
        const saved = profile?.signatures[normalizeChord(chord)];
        return <button key={chord} type="button" className={saved ? "complete" : ""} disabled={Boolean(recordingChord)} onClick={() => void recordChord(chord)} aria-label={`${saved ? "Redo" : "Record"} ${chord} calibration`}><strong>{chord}</strong><span>{recordingChord === chord ? "Listening…" : saved ? `Redo · ${saved.signalConfidence}%` : "Record once"}</span></button>;
      })}</div>
      <p role="status">{message}</p>
      {profile ? <button type="button" className="ghost" disabled={Boolean(recordingChord)} onClick={() => { persist(null); setMessage("Chord signatures cleared from this device."); }}>Clear this guitar&apos;s signatures</button> : null}
      <small>No calibration audio is saved or uploaded. Chord signatures are approximate 12-note energy profiles, not recordings.</small>
    </section>
  );
}
