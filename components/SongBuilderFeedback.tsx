"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { estimateSongPitch, estimateSongPitches, songPitchName } from "@/lib/songBuilderPitch";

type FeedbackCounts = { matched: number; missed: number; early: number; onTime: number; late: number };
type MeasurePracticeResult = { measure: number; matched: number; missed: number; early: number; onTime: number; late: number };
type PracticeSession = { id: string; sectionId: string; playedAt: string; matched: number; missed: number; early: number; onTime: number; late: number; bpm?: number; measures?: MeasurePracticeResult[] };
type PracticeGoal = { id: string; sectionId: string; name: string; targetBpm: number; targetAccuracy: number; targetSessions: number; createdAt: string };
type Props = { expectedPitches: number[]; expectedKey: string; expectedSecondsUntil: number | null; expectedMeasure: number | null; active: boolean; sectionId: string; sectionName: string; measureCount: number; history: PracticeSession[]; goals: PracticeGoal[]; onSaveSession: (sessions: PracticeSession[]) => void; onSaveGoals: (goals: PracticeGoal[]) => void; onSetPracticeTempo: (sectionId: string, bpm: number) => void; onLocateMeasure: (measureIndex: number) => void; currentTempo: number };

export default function SongBuilderFeedback({ expectedPitches, expectedKey, expectedSecondsUntil, expectedMeasure, active, sectionId, sectionName, measureCount, history, goals, onSaveSession, onSaveGoals, onSetPracticeTempo, onLocateMeasure, currentTempo }: Props) {
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState("Start playback, then enable pitch feedback.");
  const [counts, setCounts] = useState<FeedbackCounts>({ matched: 0, missed: 0, early: 0, onTime: 0, late: 0 });
  const [sectionCounts, setSectionCounts] = useState<Record<string, FeedbackCounts>>({});
  const [measureCounts, setMeasureCounts] = useState<Record<string, FeedbackCounts>>({});
  const [goalName, setGoalName] = useState("");
  const [goalBpm, setGoalBpm] = useState(currentTempo);
  const [goalAccuracy, setGoalAccuracy] = useState(85);
  const [goalSessions, setGoalSessions] = useState(5);
  const [practicePlanDone, setPracticePlanDone] = useState<string[]>([]);
  const [latencyMs, setLatencyMs] = useState(0);
  const [timingWindowMs, setTimingWindowMs] = useState(220);
  const [sensitivity, setSensitivity] = useState(0.012);
  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [calibrationLoaded, setCalibrationLoaded] = useState(false);
  const calibrationRef = useRef({ latencyMs, timingWindowMs, sensitivity });
  const streamRef = useRef<MediaStream | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const expectedRef = useRef({ pitches: expectedPitches, key: expectedKey, secondsUntil: expectedSecondsUntil, sectionId, measure: expectedMeasure });
  const outcomeRef = useRef("");
  const lastTargetRef = useRef(expectedKey);
  const stableRef = useRef<{ pitch: number | null; frames: number }>({ pitch: null, frames: 0 });
  const lastPitchRef = useRef<number | null>(null);
  const lastRmsRef = useRef(0);
  const countsRef = useRef<FeedbackCounts>(counts);
  const sessionStartedRef = useRef(false);
  const saveSessionRef = useRef(onSaveSession);
  const sectionCountsRef = useRef(new Map<string, FeedbackCounts>());
  const sectionTempoRef = useRef(new Map<string, number>());
  const measureCountsRef = useRef(new Map<string, { sectionId: string; measure: number; counts: FeedbackCounts }>());
  const lastTargetSectionRef = useRef(sectionId);
  const lastTargetMeasureRef = useRef(expectedMeasure);
  const currentTempoRef = useRef(currentTempo);
  saveSessionRef.current = onSaveSession;
  currentTempoRef.current = currentTempo;
  calibrationRef.current = { latencyMs, timingWindowMs, sensitivity };
  const updateCounts = useCallback((change: (current: FeedbackCounts) => FeedbackCounts) => {
    const next = change(countsRef.current);
    countsRef.current = next;
    setCounts(next);
  }, []);
  const updateSectionCounts = useCallback((targetSection: string, change: (current: FeedbackCounts) => FeedbackCounts) => {
    if (!targetSection) return;
    const current = sectionCountsRef.current.get(targetSection) ?? { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 };
    sectionCountsRef.current.set(targetSection, change(current));
    setSectionCounts(Object.fromEntries(sectionCountsRef.current));
  }, []);
  const updateMeasureCounts = useCallback((targetSection: string, measureNumber: number | null, change: (current: FeedbackCounts) => FeedbackCounts, updateUI = true) => {
    if (!targetSection || !measureNumber || measureNumber < 1) return;
    const key = `${targetSection}:${measureNumber}`;
    const current = measureCountsRef.current.get(key)?.counts ?? { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 };
    measureCountsRef.current.set(key, { sectionId: targetSection, measure: measureNumber, counts: change(current) });
    if (updateUI) setMeasureCounts(Object.fromEntries([...measureCountsRef.current].map(([id, item]) => [id, item.counts])));
  }, []);
  expectedRef.current = { pitches: expectedPitches, key: expectedKey, secondsUntil: expectedSecondsUntil, sectionId, measure: expectedMeasure };

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("chord-hero-song-builder-mic-calibration-v1") ?? "null") as { latencyMs?: number; timingWindowMs?: number; sensitivity?: number; deviceId?: string } | null;
      if (saved) { setLatencyMs(Math.max(-250, Math.min(250, Number(saved.latencyMs) || 0))); setTimingWindowMs(Math.max(80, Math.min(500, Number(saved.timingWindowMs) || 220))); setSensitivity(Math.max(0.003, Math.min(0.05, Number(saved.sensitivity) || 0.012))); setDeviceId(saved.deviceId ?? ""); }
    } catch { /* malformed optional device settings are ignored */ }
    setCalibrationLoaded(true);
  }, []);
  useEffect(() => {
    if (!calibrationLoaded) return;
    try { localStorage.setItem("chord-hero-song-builder-mic-calibration-v1", JSON.stringify({ latencyMs, timingWindowMs, sensitivity, deviceId })); } catch { /* settings remain active until the page closes */ }
  }, [calibrationLoaded, latencyMs, timingWindowMs, sensitivity, deviceId]);

  async function refreshMicrophones() {
    try { setMicrophones((await navigator.mediaDevices.enumerateDevices()).filter((item) => item.kind === "audioinput")); }
    catch { setStatus("Could not list microphone inputs in this browser."); }
  }

  useEffect(() => {
    if (active) return;
    if (listening) stop();
    setStatus("Start playback, then enable pitch feedback.");
  }, [active, listening]);

  useEffect(() => {
    const previous = lastTargetRef.current;
    if (listening && sessionStartedRef.current && previous && previous !== expectedKey && outcomeRef.current !== previous) {
      updateCounts((current) => ({ ...current, missed: current.missed + 1 }));
      updateSectionCounts(lastTargetSectionRef.current, (current) => ({ ...current, missed: current.missed + 1 }));
      updateMeasureCounts(lastTargetSectionRef.current, lastTargetMeasureRef.current, (current) => ({ ...current, missed: current.missed + 1 }));
    }
    lastTargetRef.current = expectedKey;
    lastTargetSectionRef.current = sectionId;
    lastTargetMeasureRef.current = expectedMeasure;
    outcomeRef.current = "";
  }, [expectedKey, expectedMeasure, listening, sectionId, updateCounts, updateSectionCounts, updateMeasureCounts]);

  useEffect(() => { if (active) sectionTempoRef.current.set(sectionId, currentTempo); }, [active, currentTempo, sectionId]);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
      setStatus("Microphone pitch feedback is unavailable in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), channelCount: 1, echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
      void refreshMicrophones();
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      analyser.smoothingTimeConstant = 0;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      streamRef.current = stream;
      contextRef.current = context;
      stableRef.current = { pitch: null, frames: 0 };
      lastPitchRef.current = null;
      lastRmsRef.current = 0;
      const freshCounts = { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 };
      countsRef.current = freshCounts;
      setCounts(freshCounts);
      sectionCountsRef.current.clear();
      measureCountsRef.current.clear();
      setMeasureCounts({});
      sectionTempoRef.current.clear();
      sectionTempoRef.current.set(sectionId, currentTempoRef.current);
      setSectionCounts({});
      lastTargetRef.current = expectedRef.current.key;
      lastTargetSectionRef.current = expectedRef.current.sectionId;
      lastTargetMeasureRef.current = expectedRef.current.measure;
      outcomeRef.current = "";
      sessionStartedRef.current = true;
      timerRef.current = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const rms = Math.sqrt(energy / samples.length);
        const target = expectedRef.current.pitches;
        const chordMode = target.length > 1;
        const pitch = chordMode ? null : estimateSongPitch(samples, context.sampleRate);
        const detectedPitches = chordMode ? estimateSongPitches(samples, context.sampleRate, Math.min(8, target.length + 3)) : pitch === null ? [] : [pitch];
        const observedPitch = chordMode ? detectedPitches[0] ?? null : pitch;
        const previous = stableRef.current;
        stableRef.current = { pitch: observedPitch, frames: observedPitch === previous.pitch ? previous.frames + 1 : 1 };
        const onset = observedPitch !== null && stableRef.current.frames >= 2 && (lastPitchRef.current === null || observedPitch !== lastPitchRef.current || rms > Math.max(calibrationRef.current.sensitivity, lastRmsRef.current * 1.55));
        lastRmsRef.current = rms;
        if (observedPitch === null) lastPitchRef.current = null;
        else if (stableRef.current.frames >= 2) lastPitchRef.current = observedPitch;
        if (stableRef.current.frames < 2) return;
        if (!target.length || !active) return;
        if (chordMode && !detectedPitches.length) { setStatus(`Listening for chord tones ${target.map(songPitchName).join(" + ")}…`); return; }
        if (!chordMode && pitch === null) { setStatus(`Listening for ${target.map(songPitchName).join(" / ")}…`); return; }
        const key = expectedRef.current.key;
        if (outcomeRef.current !== key) outcomeRef.current = "";
        const nearest = target.reduce((best, item) => Math.abs(item - (observedPitch ?? item)) < Math.abs(best - (observedPitch ?? item)) ? item : best, target[0]);
        const chordTonesHeard = target.filter((note) => detectedPitches.some((detected) => Math.abs(note - detected) <= 1)).length;
        const targetMatched = chordMode ? chordTonesHeard === target.length : Math.abs(nearest - (pitch ?? nearest)) <= 1;
        if (targetMatched) {
          if (onset && outcomeRef.current !== key) {
            outcomeRef.current = key;
            const secondsUntil = expectedRef.current.secondsUntil;
            const correctedSecondsUntil = secondsUntil === null ? null : secondsUntil + calibrationRef.current.latencyMs / 1000;
            const windowSeconds = calibrationRef.current.timingWindowMs / 1000;
            const timing = correctedSecondsUntil === null ? "onTime" : correctedSecondsUntil > windowSeconds ? "early" : correctedSecondsUntil < -windowSeconds ? "late" : "onTime";
            updateCounts((current) => ({ ...current, matched: current.matched + 1, [timing]: current[timing] + 1 }));
            updateSectionCounts(expectedRef.current.sectionId, (current) => ({ ...current, matched: current.matched + 1, [timing]: current[timing] + 1 }));
            updateMeasureCounts(expectedRef.current.sectionId, expectedRef.current.measure, (current) => ({ ...current, matched: current.matched + 1, [timing]: current[timing] + 1 }));
            const timingLabel = timing === "early" ? "early" : timing === "late" ? "late" : "on time";
            const offset = correctedSecondsUntil === null ? "" : ` · ${Math.abs(correctedSecondsUntil * 1000).toFixed(0)} ms ${correctedSecondsUntil > 0 ? "before" : "after"}`;
            setStatus(`${chordMode ? "Chord matched" : "On pitch"} · ${timingLabel}${offset} · ${chordMode ? target.map(songPitchName).join(" + ") : songPitchName(nearest)}`);
          } else if (outcomeRef.current !== key) {
            setStatus(chordMode ? `All ${target.length} chord tones are present · play the change cleanly` : `Heard ${songPitchName(pitch ?? nearest)} · aim for ${target.map(songPitchName).join(" / ")}`);
          }
        } else {
          setStatus(chordMode && detectedPitches.length ? `Chord heard · ${chordTonesHeard} of ${target.length} target tones · aim for ${target.map(songPitchName).join(" + ")}` : `Heard ${songPitchName(pitch ?? observedPitch ?? target[0])} · aim for ${target.map(songPitchName).join(" / ")}`);
        }
      }, 80);
      setListening(true);
      setStatus("Mic active. Play single notes or full chords; headphones help prevent backing audio from leaking into the mic.");
    } catch {
      setStatus("Microphone access was denied or the input device could not be opened.");
    }
  }

  function finishSession(updateUI = true) {
    if (!sessionStartedRef.current) return;
    sessionStartedRef.current = false;
    if (expectedRef.current.key && outcomeRef.current !== expectedRef.current.key) {
      countsRef.current = { ...countsRef.current, missed: countsRef.current.missed + 1 };
      if (updateUI) setCounts(countsRef.current);
      const sectionID = expectedRef.current.sectionId;
      const sectionCurrent = sectionCountsRef.current.get(sectionID) ?? { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 };
      sectionCountsRef.current.set(sectionID, { ...sectionCurrent, missed: sectionCurrent.missed + 1 });
      if (updateUI) setSectionCounts(Object.fromEntries(sectionCountsRef.current));
      updateMeasureCounts(sectionID, expectedRef.current.measure, (current) => ({ ...current, missed: current.missed + 1 }), updateUI);
    }
    const result = countsRef.current;
    if (result.matched + result.missed === 0) return;
    const playedAt = new Date().toISOString();
    saveSessionRef.current([...sectionCountsRef.current.entries()].filter(([, countsForSection]) => countsForSection.matched + countsForSection.missed > 0).map(([targetSection, countsForSection]) => ({ id: crypto.randomUUID(), sectionId: targetSection, playedAt, bpm: sectionTempoRef.current.get(targetSection) ?? currentTempoRef.current, ...countsForSection, measures: [...measureCountsRef.current.values()].filter((item) => item.sectionId === targetSection && item.counts.matched + item.counts.missed > 0).map((item) => ({ measure: item.measure, ...item.counts })) })));
  }

  function stop() {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
    setListening(false);
    finishSession();
    setStatus("Pitch feedback is off.");
  }

  useEffect(() => () => {
    finishSession(false);
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    void contextRef.current?.close();
  }, []);

  const expectedLabel = expectedPitches.length ? expectedPitches.map(songPitchName).join(" / ") : "No upcoming note";
  const recentHistory = history.filter((item) => item.sectionId === sectionId).slice(-5).reverse();
  const currentSectionCounts = sectionCounts[sectionId] ?? { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 };
  const savedMeasureCounts = useMemo(() => {
    const totals = new Map<number, { matched: number; missed: number }>();
    for (const session of history) {
      if (session.sectionId !== sectionId) continue;
      for (const item of session.measures ?? []) {
        const previous = totals.get(item.measure) ?? { matched: 0, missed: 0 };
        totals.set(item.measure, { matched: previous.matched + item.matched, missed: previous.missed + item.missed });
      }
    }
    return totals;
  }, [history, sectionId]);
  const measureHeat = useMemo(() => Array.from({ length: Math.min(512, Math.max(0, measureCount)) }, (_, index) => {
    const measure = index + 1;
    const live = measureCounts[`${sectionId}:${measure}`];
    const saved = savedMeasureCounts.get(measure) ?? { matched: 0, missed: 0 };
    const matched = saved.matched + (live?.matched ?? 0); const missed = saved.missed + (live?.missed ?? 0); const attempts = matched + missed;
    return { measure, matched, missed, attempts, accuracy: attempts ? Math.round(matched / attempts * 100) : null };
  }), [measureCount, measureCounts, savedMeasureCounts, sectionId]);
  useEffect(() => setPracticePlanDone([]), [sectionId]);
  const totalAttempts = currentSectionCounts.matched + currentSectionCounts.missed;
  const accuracy = totalAttempts ? Math.round(currentSectionCounts.matched / totalAttempts * 100) : null;
  const recommendedTempo = accuracy === null ? null : Math.max(40, Math.min(240, Math.round(currentTempo * (accuracy >= 85 ? 1.05 : accuracy < 65 ? 0.9 : 1))));
  const focusMeasures = useMemo(() => {
    const practiced = measureHeat.filter((item) => item.attempts > 0).sort((left, right) => (left.accuracy ?? 0) - (right.accuracy ?? 0) || right.attempts - left.attempts);
    const unplayed = measureHeat.filter((item) => !item.attempts);
    return [...practiced.slice(0, 2), ...unplayed.slice(0, Math.max(0, 2 - practiced.slice(0, 2).length))].map((item) => item.measure - 1);
  }, [measureHeat]);
  const warmupTempo = Math.max(40, Math.min(currentTempo, Math.round(currentTempo * (accuracy !== null && accuracy < 65 ? 0.65 : 0.75))));
  const practicePlan = [
    { id: "warmup", label: `Warm up at ${warmupTempo} BPM`, detail: "Play the section slowly once to settle into the rhythm.", tempo: warmupTempo, measure: focusMeasures[0] ?? 0 },
    ...focusMeasures.map((bar, index) => { const item = measureHeat[bar]; return { id: `bar-${bar + 1}`, label: `Focus on bar ${bar + 1}${item?.accuracy !== null && item?.accuracy !== undefined ? ` · ${item.accuracy}%` : ""}`, detail: "Loop this bar and keep the notes even.", tempo: warmupTempo, measure: bar }; }),
    { id: "run-through", label: `Play the whole section at ${recommendedTempo ?? currentTempo} BPM`, detail: "Finish with a complete run-through at a comfortable tempo.", tempo: recommendedTempo ?? currentTempo, measure: 0 },
  ];
  const sectionGoals = goals.filter((goal) => goal.sectionId === sectionId);
  const completedForGoal = (goal: PracticeGoal) => history.filter((session) => {
    const attempts = session.matched + session.missed;
    return session.sectionId === goal.sectionId && Date.parse(session.playedAt) >= Date.parse(goal.createdAt) && (session.bpm ?? 0) >= goal.targetBpm && attempts > 0 && session.matched / attempts * 100 >= goal.targetAccuracy;
  }).length;
  return <section className="song-builder-card card builder-feedback" aria-label="Live pitch feedback">
    <div className="song-builder-card-head"><div><span className="label">Optional microphone feedback</span><h2>Play the next note or chord</h2></div><strong>{counts.matched} matched · {counts.missed} missed</strong></div>
    <p>Target: {expectedLabel}. Adjust the microphone and timing calibration for your device. Headphones reduce backing audio bleed.</p>
    <details className="builder-mic-calibration"><summary>Microphone calibration · {latencyMs > 0 ? `+${latencyMs}` : latencyMs} ms</summary><p>Choose an input, adjust the detection floor for your instrument, and compensate for input delay. Positive latency compensation corrects a microphone that reports your note after you play it.</p><div className="song-builder-fields"><label>Microphone<select value={deviceId} onChange={(event) => setDeviceId(event.target.value)}><option value="">System default</option>{microphones.map((item) => <option key={item.deviceId} value={item.deviceId}>{item.label || `Microphone ${item.deviceId.slice(0, 8)}`}</option>)}</select></label><button className="btn" type="button" onClick={() => void refreshMicrophones()}>Refresh inputs</button><label>Latency compensation · {latencyMs} ms<input type="range" min={-250} max={250} step={5} value={latencyMs} onChange={(event) => setLatencyMs(Number(event.target.value))}/></label><label>On-time window · ±{timingWindowMs} ms<input type="range" min={80} max={500} step={10} value={timingWindowMs} onChange={(event) => setTimingWindowMs(Number(event.target.value))}/></label><label>Input sensitivity floor · {sensitivity.toFixed(3)}<input type="range" min={0.003} max={0.05} step={0.001} value={sensitivity} onChange={(event) => setSensitivity(Number(event.target.value))}/></label></div><button className="text-button" type="button" onClick={() => { setLatencyMs(0); setTimingWindowMs(220); setSensitivity(0.012); setDeviceId(""); }}>Reset calibration</button></details>
    <div className="builder-feedback-timing" aria-label="Timing results"><span><strong>{currentSectionCounts.onTime}</strong> on time in {sectionName}</span><span><strong>{currentSectionCounts.early}</strong> early</span><span><strong>{currentSectionCounts.late}</strong> late</span></div>
    <div className="builder-inline-actions"><button className={`btn ${listening ? "primary" : ""}`} type="button" aria-pressed={listening} disabled={!active && !listening} onClick={() => listening ? stop() : void start()}>{listening ? "Turn feedback off" : "Enable pitch feedback"}</button><button className="btn" type="button" onClick={() => { const cleared = { matched: 0, missed: 0, early: 0, onTime: 0, late: 0 }; countsRef.current = cleared; setCounts(cleared); sectionCountsRef.current.clear(); setSectionCounts({}); measureCountsRef.current.clear(); setMeasureCounts({}); }}>Reset count</button><span className="song-builder-muted" role="status" aria-live="polite">{status}</span></div>
    {recommendedTempo !== null && accuracy !== null ? <p className="builder-feedback-recommendation">{accuracy}% on pitch in this section. {accuracy >= 85 ? "Try this section slightly faster." : accuracy < 65 ? "Slow this section down and repeat it." : "Keep this tempo until the notes feel steady."} <button className="text-button" type="button" disabled={recommendedTempo === currentTempo} onClick={() => onSetPracticeTempo(sectionId, recommendedTempo)}>Practice {sectionName} at {recommendedTempo} BPM</button></p> : null}
    <details className="builder-guided-practice" open><summary>Guided practice plan · {practicePlanDone.length}/{practicePlan.length} steps</summary><p>Built from this section’s saved bar accuracy. Start a step to set the tempo and jump to its bar, then mark it complete when ready.</p><ol>{practicePlan.map((step, index) => <li key={step.id} className={practicePlanDone.includes(step.id) ? "complete" : ""}><div><strong>{step.label}</strong><span>{step.detail}</span></div><button className="btn" type="button" onClick={() => { onSetPracticeTempo(sectionId, step.tempo); onLocateMeasure(step.measure); }}>{index === 0 ? "Start" : "Practice step"}</button><label className="song-builder-check"><input type="checkbox" checked={practicePlanDone.includes(step.id)} onChange={(event) => setPracticePlanDone((current) => event.target.checked ? [...current, step.id] : current.filter((id) => id !== step.id))}/>Done</label></li>)}</ol><button className="text-button" type="button" onClick={() => setPracticePlanDone([])}>Reset plan</button></details>
    <details className="builder-practice-goals" open={sectionGoals.length > 0}><summary>Practice goals · {sectionGoals.length} saved</summary><p>Enable pitch feedback during a loop. A session counts when you meet both tempo and accuracy targets for this section.</p><div className="song-builder-fields"><label>Goal name<input maxLength={80} value={goalName} onChange={(event) => setGoalName(event.target.value)} placeholder={`${sectionName} steady`} /></label><label>Tempo target · BPM<input type="number" min={40} max={240} value={goalBpm} onChange={(event) => setGoalBpm(Math.max(40, Math.min(240, Number(event.target.value) || currentTempo)))} /></label><label>Accuracy target · %<input type="number" min={50} max={100} value={goalAccuracy} onChange={(event) => setGoalAccuracy(Math.max(50, Math.min(100, Number(event.target.value) || 85)))} /></label><label>Successful sessions<input type="number" min={1} max={100} value={goalSessions} onChange={(event) => setGoalSessions(Math.max(1, Math.min(100, Number(event.target.value) || 5)))} /></label><button className="btn" type="button" onClick={() => { const goal = { id: crypto.randomUUID(), sectionId, name: goalName.trim() || `${sectionName} steady`, targetBpm: goalBpm, targetAccuracy: goalAccuracy, targetSessions: goalSessions, createdAt: new Date().toISOString() }; onSaveGoals([...goals, goal].slice(-32)); setGoalName(""); }}>Save goal</button></div>{sectionGoals.map((goal) => { const completed = completedForGoal(goal); const percent = Math.min(100, Math.round(completed / goal.targetSessions * 100)); return <div className="builder-practice-goal" key={goal.id}><div><strong>{goal.name}</strong><span>{completed} / {goal.targetSessions} sessions · {goal.targetBpm} BPM · {goal.targetAccuracy}% accuracy</span></div><progress max={goal.targetSessions} value={Math.min(completed, goal.targetSessions)} aria-label={`${goal.name}: ${percent}% complete`} /><button className="text-button" type="button" onClick={() => onSetPracticeTempo(goal.sectionId, goal.targetBpm)}>Set practice tempo</button><button className="text-button" type="button" aria-label={`Remove ${goal.name}`} onClick={() => onSaveGoals(goals.filter((item) => item.id !== goal.id))}>Remove</button></div>; })}</details>
    {measureHeat.length ? <details className="builder-measure-insights" open><summary>Bar-by-bar practice · {sectionName}</summary><p>{measureHeat.some((item) => item.attempts > 0) ? "Accuracy combines saved sessions with the current microphone-feedback run. Select a bar to practice it on its own." : "No feedback has been recorded yet. Select any bar to start a focused practice loop."}</p><div className="builder-measure-heatmap" role="group" aria-label={`Practice accuracy for each bar in ${sectionName}`}>{measureHeat.map((item) => <button key={item.measure} type="button" className={item.attempts ? item.accuracy! >= 85 ? "strong" : item.accuracy! < 65 ? "needs-work" : "steady" : "unplayed"} title={item.attempts ? `Bar ${item.measure}: ${item.accuracy}% on pitch, ${item.matched} matched, ${item.missed} missed` : `Bar ${item.measure}: no feedback recorded`} aria-label={item.attempts ? `Practice bar ${item.measure}, ${item.accuracy}% on pitch, ${item.attempts} attempts` : `Practice bar ${item.measure}, no practice data yet`} onClick={() => onLocateMeasure(item.measure - 1)}><strong>{item.measure}</strong><small>{item.accuracy === null ? "—" : `${item.accuracy}%`}</small></button>)}</div></details> : null}
    {recentHistory.length ? <details className="builder-practice-history"><summary>Recent {sectionName} practice</summary><ol>{recentHistory.map((session) => { const attempts = session.matched + session.missed; return <li key={session.id}><time dateTime={session.playedAt}>{new Date(session.playedAt).toLocaleString()}</time><span>{attempts ? Math.round(session.matched / attempts * 100) : 0}% on pitch · {session.matched} matched · {session.missed} missed</span><small>{session.early} early · {session.onTime} on time · {session.late} late</small>{session.measures?.length ? <small>{session.measures.slice().sort((a,b)=>a.measure-b.measure).map((item)=>`bar ${item.measure}: ${item.matched+item.missed ? Math.round(item.matched/(item.matched+item.missed)*100) : 0}%`).join(" · ")}</small> : null}</li>; })}</ol></details> : null}
  </section>;
}
