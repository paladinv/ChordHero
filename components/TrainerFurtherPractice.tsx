"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ChordDiagram, { type Chord } from "./ChordDiagram";
import { CHORD_LIBRARY } from "../lib/chords";
import { scoreVoicing } from "../lib/chordLibraryEnhancements";
import { estimateTrainerTransitionMovement, normalizeTrainerCustomGrooves, type TrainerCustomGroove, type TrainerGrooveStep } from "../lib/trainerFurtherPractice";
import { hasValidCustomTrainerTuning, trainerTuningNotes, type TrainerTuningId } from "../lib/trainerTuning";
import { analyzeTrainerVoiceLeading, trainerMidiNoteName } from "../lib/trainerVoiceLeading";
import { compareTrainerVoicingTrial, type TrainerVoicingTrialContext, type TrainerVoicingTrialRound } from "../lib/trainerVoicingTrial";
import styles from "./TrainerFurtherPractice.module.css";

const HAND_SPAN_KEY = "chord-hero.trainer.hand-span.v1";
const STRETCH_KEY = "chord-hero.trainer.stretch-tolerance.v1";
const INSTRUMENT_FIT_KEY = "chord-hero.trainer.instrument-fit.v1";
const GROOVES_KEY = "chord-hero.trainer.custom-grooves.v1";
const STRING_MIDI = [40, 45, 50, 55, 59, 64];
const TUNINGS: Record<string, number[]> = {
  standard: [0, 0, 0, 0, 0, 0],
  dropD: [-2, 0, 0, 0, 0, 0],
  dadgad: [-2, 0, 0, 0, -2, -2],
  openG: [-2, -2, 0, 0, 0, -2],
};
const DEFAULT_STEPS: TrainerGrooveStep[] = Array.from({ length: 8 }, (_, index) => ({ direction: index % 2 ? "up" : "down", accent: index === 0 || index === 4 }));
type Setup = { tuning?: unknown; customTuning?: unknown; capo?: unknown; bpm?: unknown };
type Transition = { from: Chord; to: Chord; index: number };
type StretchTolerance = "guarded" | "balanced" | "flexible";
type ActionFeel = "low" | "medium" | "high";
const STRETCH_LIMIT: Record<StretchTolerance, number> = { guarded: 2, balanced: 4, flexible: 6 };

function boundedBpm(value: unknown) {
  const bpm = Number(value);
  return Number.isFinite(bpm) ? Math.max(40, Math.min(180, Math.round(bpm))) : 60;
}

function makeChoices(answer: string) {
  const alternatives = [...new Set(CHORD_LIBRARY.slice(0, 2000).map((item) => item.chord.name).filter((name) => name && name !== answer))];
  for (let index = alternatives.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [alternatives[index], alternatives[swap]] = [alternatives[swap], alternatives[index]];
  }
  const distractors = alternatives.slice(0, 3);
  return [answer, ...distractors].sort(() => Math.random() - 0.5);
}

export default function TrainerFurtherPractice({ route, setup, rounds, trialContext, onStartVoicingTrial }: { route: Chord[]; setup: object; rounds: TrainerVoicingTrialRound[]; trialContext: TrainerVoicingTrialContext; onStartVoicingTrial: (route: Chord[], label: string) => void }) {
  const trainerSetup = setup as Setup;
  const tuningName = String(trainerSetup.tuning ?? "standard");
  const tuningOffsets = TUNINGS[tuningName];
  const customTuning = typeof trainerSetup.customTuning === "string" ? trainerSetup.customTuning : "";
  const capo = Math.max(0, Math.min(12, Number(trainerSetup.capo) || 0));
  const bpm = boundedBpm(trainerSetup.bpm);
  const [handSpan, setHandSpan] = useState(19);
  const [scaleLength, setScaleLength] = useState(25.5);
  const [actionFeel, setActionFeel] = useState<ActionFeel>("medium");
  const [stretchTolerance, setStretchTolerance] = useState<StretchTolerance>("balanced");
  const [grooves, setGrooves] = useState<TrainerCustomGroove[]>([]);
  const [grooveName, setGrooveName] = useState("");
  const [selectedGroove, setSelectedGroove] = useState("");
  const [message, setMessage] = useState("");
  const [transitionIndex, setTransitionIndex] = useState(0);
  const [holdBeats, setHoldBeats] = useState(2);
  const [holdRunning, setHoldRunning] = useState(false);
  const [holdBeat, setHoldBeat] = useState(0);
  const [earQuestion, setEarQuestion] = useState<{ chord: Chord; choices: string[] } | null>(null);
  const [earAnswer, setEarAnswer] = useState<string | null>(null);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [voicingTrial, setVoicingTrial] = useState<{ key: string; shapeA: string; shapeB: string } | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    try {
      const span = Number(localStorage.getItem(HAND_SPAN_KEY));
      if (Number.isFinite(span) && span >= 12 && span <= 24) setHandSpan(Math.round(span * 2) / 2);
      const savedTolerance = localStorage.getItem(STRETCH_KEY);
      if (savedTolerance === "guarded" || savedTolerance === "balanced" || savedTolerance === "flexible") setStretchTolerance(savedTolerance);
      const parsedFit = JSON.parse(localStorage.getItem(INSTRUMENT_FIT_KEY) || "{}");
      const savedFit = parsedFit && typeof parsedFit === "object" && !Array.isArray(parsedFit) ? parsedFit as Record<string, unknown> : {};
      const savedScaleLength = Number(savedFit.scaleLength);
      if (Number.isFinite(savedScaleLength) && savedScaleLength >= 20 && savedScaleLength <= 30) setScaleLength(savedScaleLength);
      if (savedFit.actionFeel === "low" || savedFit.actionFeel === "medium" || savedFit.actionFeel === "high") setActionFeel(savedFit.actionFeel);
      const savedGrooves = localStorage.getItem(GROOVES_KEY) || "[]";
      if (savedGrooves.length > 50_000) throw new Error("Local groove data is larger than the supported limit.");
      setGrooves(normalizeTrainerCustomGrooves(JSON.parse(savedGrooves)));
    } catch {
      setMessage("Local practice preferences could not be read. This does not affect Trainer rounds.");
    }
    return () => {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      if (audioContextRef.current) void audioContextRef.current.close();
    };
  }, []);

  useEffect(() => {
    if (!holdRunning) return;
    let elapsedBeats = 1;
    setHoldBeat(1);
    const timer = setInterval(() => {
      elapsedBeats += 1;
      if (elapsedBeats > holdBeats) {
        clearInterval(timer);
        setHoldRunning(false);
        setHoldBeat(0);
        setMessage(`Finished a ${holdBeats}-beat landing hold at ${bpm} BPM. Self-check: relaxed, or repeat more slowly.`);
      } else setHoldBeat(elapsedBeats);
    }, 60_000 / bpm);
    return () => clearInterval(timer);
  }, [bpm, holdBeats, holdRunning]);

  const transitions = useMemo<Transition[]>(() => route.slice(0, 101).slice(1).map((to, index) => ({ from: route[index], to, index })), [route]);
  const safeTransitionIndex = Math.min(transitionIndex, Math.max(0, transitions.length - 1));
  const transition = transitions[safeTransitionIndex];
  const movement = useMemo(() => transition ? estimateTrainerTransitionMovement(transition.from, transition.to) : null, [transition]);
  const voiceLeading = useMemo(() => {
    if (!transition || (tuningName === "custom" && !hasValidCustomTrainerTuning(customTuning))) return null;
    const tuningId: TrainerTuningId = tuningName === "dropD" || tuningName === "dadgad" || tuningName === "openG" || tuningName === "custom" ? tuningName : "standard";
    return analyzeTrainerVoiceLeading(transition.from, transition.to, trainerTuningNotes(tuningId, customTuning), capo);
  }, [capo, customTuning, transition, tuningName]);
  const alternatives = useMemo(() => {
    if (!transition || !tuningOffsets) return [];
    const matches = CHORD_LIBRARY.slice(0, 1000).filter((entry) => entry.chord.name.toLowerCase() === transition.to.name.toLowerCase()).slice(0, 40);
    return matches.map((entry) => {
      const move = estimateTrainerTransitionMovement(transition.from, entry.chord).estimatedCost;
      const fit = scoreVoicing(entry, handSpan, scaleLength, actionFeel, undefined, tuningOffsets, capo);
      const comfortGap = Math.max(0, fit.span - STRETCH_LIMIT[stretchTolerance]);
      const comfortPenalty = comfortGap * (stretchTolerance === "guarded" ? 14 : stretchTolerance === "balanced" ? 8 : 3);
      return { entry, move, fit, comfortGap, value: fit.score - move * 2 - comfortPenalty };
    }).sort((left, right) => right.value - left.value).slice(0, 3);
  }, [actionFeel, capo, handSpan, scaleLength, stretchTolerance, transition, tuningOffsets]);
  const activeGroove = grooves.find((item) => item.id === selectedGroove) ?? grooves[0];
  const shapeIdFor = (chord: Chord) => CHORD_LIBRARY.find((item) => item.chord.name === chord.name && item.chord.frets.length === chord.frets.length && item.chord.frets.every((fret, index) => fret === chord.frets[index]) && (!chord.fingers || (item.chord.fingers?.length === chord.fingers.length && item.chord.fingers.every((finger, index) => finger === chord.fingers?.[index]))))?.id ?? CHORD_LIBRARY.find((item) => item.chord.name === chord.name && item.chord.frets.length === chord.frets.length && item.chord.frets.every((fret, index) => fret === chord.frets[index]))?.id ?? "";
  const voicingTrialResult = useMemo(() => voicingTrial ? compareTrainerVoicingTrial(rounds, voicingTrial.key, voicingTrial.shapeA, voicingTrial.shapeB, trialContext) : null, [rounds, trialContext, voicingTrial]);

  const startVoicingTrial = (candidate: Chord) => {
    if (!transition) return;
    const fromId = shapeIdFor(transition.from);
    const baseId = shapeIdFor(transition.to);
    const alternateId = shapeIdFor(candidate);
    if (!fromId || !baseId || !alternateId || baseId === alternateId) { setMessage("This pair does not have two distinct catalogued physical voicings to compare."); return; }
    const key = transition.from.name + " → " + transition.to.name;
    const shapeA = fromId + "→" + baseId;
    const shapeB = fromId + "→" + alternateId;
    setVoicingTrial({ key, shapeA, shapeB });
    const order: Array<"A" | "B"> = ["A", "B", "B", "A", "B", "A", "A", "B"];
    const route = order.flatMap((arm) => [transition.from, arm === "A" ? transition.to : candidate]);
    route.push(transition.from);
    onStartVoicingTrial(route, "Voicing A/B · " + key + " · current vs alternate");
  };

  const persistGrooves = (next: TrainerCustomGroove[]) => {
    const valid = normalizeTrainerCustomGrooves(next);
    setGrooves(valid);
    try { localStorage.setItem(GROOVES_KEY, JSON.stringify(valid)); }
    catch { setMessage("Could not save that groove locally; existing rounds are unchanged."); }
  };

  const persistInstrumentFit = (nextScaleLength: number, nextActionFeel: ActionFeel) => {
    try { localStorage.setItem(INSTRUMENT_FIT_KEY, JSON.stringify({ scaleLength: nextScaleLength, actionFeel: nextActionFeel })); }
    catch { setMessage("This visit uses the selected instrument setup, but the browser could not save it locally."); }
  };

  const saveGroove = () => {
    if (grooves.length >= 12) { setMessage("The local groove shelf is full (12). Remove one before saving another."); return; }
    const name = grooveName.trim().slice(0, 40) || `Groove ${grooves.length + 1}`;
    const entry = { id: `groove-${Date.now()}`, name, steps: DEFAULT_STEPS };
    persistGrooves([...grooves, entry]);
    setSelectedGroove(entry.id);
    setGrooveName("");
    setMessage(`Saved “${name}” on this device.`);
  };

  const updateGrooveStep = (index: number, direction: TrainerGrooveStep["direction"]) => {
    if (!activeGroove) return;
    const steps = activeGroove.steps.map((step, stepIndex) => stepIndex === index ? { direction, accent: direction !== "rest" && step.accent } : step);
    persistGrooves(grooves.map((groove) => groove.id === activeGroove.id ? { ...groove, steps } : groove));
  };

  const toggleGrooveAccent = (index: number) => {
    if (!activeGroove || activeGroove.steps[index]?.direction === "rest") return;
    const steps = activeGroove.steps.map((step, stepIndex) => stepIndex === index ? { ...step, accent: !step.accent } : step);
    persistGrooves(grooves.map((groove) => groove.id === activeGroove.id ? { ...groove, steps } : groove));
  };

  const previewClicks = async (steps: TrainerGrooveStep[]) => {
    try {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      if (audioContextRef.current) await audioContextRef.current.close();
      const context = new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      const start = context.currentTime + 0.04;
      const interval = 30 / bpm;
      steps.forEach((step, index) => {
        if (step.direction === "rest") return;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = step.accent ? 1000 : step.direction === "down" ? 680 : 780;
        const at = start + index * interval;
        gain.gain.setValueAtTime(step.accent ? 0.12 : 0.07, at);
        gain.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(at); oscillator.stop(at + 0.05);
      });
      audioTimeoutRef.current = setTimeout(() => {
        void context.close();
        if (audioContextRef.current === context) audioContextRef.current = null;
        audioTimeoutRef.current = null;
      }, interval * steps.length * 1000 + 150);
    } catch {
      setMessage("Audio preview is unavailable in this browser. Your saved groove is unchanged.");
    }
  };

  const playChord = async (chord: Chord) => {
    if (!tuningOffsets) { setMessage("Sound preview is unavailable for this custom tuning because its string offsets are not defined here."); return; }
    try {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      if (audioContextRef.current) await audioContextRef.current.close();
      const context = new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      const start = context.currentTime + 0.05;
      chord.frets.slice(0, 6).forEach((fret, string) => {
        if (!Number.isInteger(fret) || fret < 0) return;
        const frequency = 440 * (2 ** ((STRING_MIDI[string] + tuningOffsets[string] + fret + capo - 69) / 12));
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "triangle";
        oscillator.frequency.value = frequency;
        const at = start + string * 0.065;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(0.045, at + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(at); oscillator.stop(at + 0.46);
      });
      audioTimeoutRef.current = setTimeout(() => {
        void context.close();
        if (audioContextRef.current === context) audioContextRef.current = null;
        audioTimeoutRef.current = null;
      }, 1100);
    } catch {
      setMessage("Audio preview is unavailable in this browser. Chord selection and progress remain unchanged.");
    }
  };

  const playVoiceLeading = async (changedNotesOnly = false) => {
    if (!voiceLeading) { setVoiceMessage("A complete six-string tuning definition is needed for this preview."); return; }
    const sourceNotes = changedNotesOnly ? voiceLeading.movingFromMidi : voiceLeading.fromMidi;
    const targetNotes = changedNotesOnly ? voiceLeading.movingToMidi : voiceLeading.toMidi;
    if (!sourceNotes.length && !targetNotes.length) { setVoiceMessage("These two shapes have no moving notes in the calculated tuning."); return; }
    try {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      if (audioContextRef.current) await audioContextRef.current.close();
      const context = new AudioContext(); audioContextRef.current = context;
      await context.resume();
      const start = context.currentTime + 0.06;
      const addTone = (midi: number, at: number, duration: number, gainValue = 0.035) => {
        const oscillator = context.createOscillator(); const gain = context.createGain();
        oscillator.type = "triangle"; oscillator.frequency.value = 440 * (2 ** ((midi - 69) / 12));
        gain.gain.setValueAtTime(0.0001, at); gain.gain.linearRampToValueAtTime(gainValue, at + 0.025);
        gain.gain.setValueAtTime(gainValue, Math.max(at + 0.03, at + duration - 0.07));
        gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(at); oscillator.stop(at + duration + 0.01);
      };
      if (!changedNotesOnly) voiceLeading.sharedMidi.forEach((midi) => addTone(midi, start, 2.05, 0.022));
      sourceNotes.slice(0, 6).forEach((midi, index) => addTone(midi, start + 0.04 + index * 0.065, 0.62));
      targetNotes.slice(0, 6).forEach((midi, index) => addTone(midi, start + 0.98 + index * 0.065, 0.65));
      setVoiceMessage(changedNotesOnly ? "Playing the departing notes, then the arriving notes." : "Common notes sustain while the departing and arriving voices are previewed.");
      audioTimeoutRef.current = setTimeout(() => {
        void context.close().catch(() => {});
        if (audioContextRef.current === context) audioContextRef.current = null;
        audioTimeoutRef.current = null;
      }, 2400);
    } catch {
      setVoiceMessage("Voice-leading playback is unavailable in this browser.");
    }
  };

  const startEarQuestion = () => {
    if (!tuningOffsets) { setMessage("Ear practice is disabled for custom tuning until string offsets are configured."); return; }
    const candidates = route.filter((chord) => chord.frets.length === 6 && chord.name.trim());
    if (!candidates.length) { setMessage("Choose a route with at least one named six-string chord to start the ear round."); return; }
    const chord = candidates[Math.floor(Math.random() * candidates.length)];
    setEarQuestion({ chord, choices: makeChoices(chord.name) });
    setEarAnswer(null);
    setMessage("Listen to the locally synthesized shape, then identify its chord name.");
    void playChord(chord);
  };

  const chooseEarAnswer = (answer: string) => {
    if (!earQuestion || earAnswer) return;
    setEarAnswer(answer);
    setMessage(answer === earQuestion.chord.name ? "Correct. The chord matches the heard shape." : `Not quite — it was ${earQuestion.chord.name}. Replay and try again when ready.`);
  };

  return <div className={styles.root}>
    <section aria-labelledby="trainer-transition-effort-title">
      <h3 id="trainer-transition-effort-title">Transition effort &amp; alternate voicings</h3>
      {transitions.length ? <>
        <label>Route change <select value={safeTransitionIndex} onChange={(event) => setTransitionIndex(Number(event.target.value))}>{transitions.map((item) => <option key={`${item.index}-${item.from.name}-${item.to.name}`} value={item.index}>{item.from.name} → {item.to.name}</option>)}</select></label>
        {transition && movement && <div className={styles.transition}>
          <div><ChordDiagram chord={transition.from} /><strong>{transition.from.name}</strong></div><span aria-hidden="true">→</span><div><ChordDiagram chord={transition.to} /><strong>{transition.to.name}</strong></div>
          <p><strong>Shape estimate:</strong> {movement.changedStrings} strings change, {movement.heldFrettedStrings} fretted contacts stay, {movement.fretTravel} total fret steps, {movement.fingerReassignments} finger labels reassigned. This compares stored diagrams only; it does not measure your hand or actual effort.</p>
        </div>}
        <div className={styles.comfortPreferences}>
          <label>Comfortable hand span · <output>{handSpan.toFixed(1)} cm</output><input type="range" min="12" max="24" step="0.5" value={handSpan} onChange={(event) => { const value = Number(event.target.value); setHandSpan(value); try { localStorage.setItem(HAND_SPAN_KEY, String(value)); } catch { setMessage("This visit uses the selected span, but it could not be saved locally."); } }} /></label>
          <label>Instrument scale length<input aria-label="Instrument scale length in inches" type="number" min={20} max={30} step={0.25} value={scaleLength} onChange={(event) => { const value = Math.max(20, Math.min(30, Number(event.target.value) || 25.5)); setScaleLength(value); persistInstrumentFit(value, actionFeel); }} /> inches</label>
          <label>String action feel<select value={actionFeel} onChange={(event) => { const value = event.target.value as ActionFeel; setActionFeel(value); persistInstrumentFit(scaleLength, value); }}><option value="low">Low</option><option value="medium">Medium / unsure</option><option value="high">High</option></select></label>
          <small>Voicing-fit estimates use your entered scale length and self-reported action. This does not measure setup quality or recommend hardware changes.</small>
          <label>Stretch comfort<select value={stretchTolerance} onChange={(event) => { const value = event.target.value as StretchTolerance; setStretchTolerance(value); try { localStorage.setItem(STRETCH_KEY, value); } catch { setMessage("This visit uses the selected stretch preference, but it could not be saved locally."); } }}><option value="guarded">Prefer compact shapes</option><option value="balanced">Balanced stretch</option><option value="flexible">Stretch shapes are okay</option></select></label>
          <small>These are personal ranking preferences, not a measurement of your anatomy or a medical limit. You can still choose any shape.</small>
        </div>
        {tuningOffsets ? alternatives.length ? <div className={styles.voicings}><p>Same-name voicings ranked using your hand-span preference, stretch comfort, and movement from the previous shape:</p>{alternatives.map(({ entry, move, fit, comfortGap }) => <article key={entry.id}><ChordDiagram chord={entry.chord} /><strong>{entry.position}</strong><small>{move} estimated movement points · {fit.score}/100 fit estimate · {comfortGap ? `${comfortGap} fret(s) beyond your stretch preference` : "within your stretch preference"}</small></article>)}</div> : <p>No exact same-name alternative voicings are in the current library for this route shape.</p> : <p>Alternative fit ranking is paused for custom tuning; no standard-tuning assumption is applied.</p>}
        {transition && alternatives.some((item) => shapeIdFor(item.entry.chord) !== shapeIdFor(transition.to)) && <article className={styles.voicingTrial}>
          <strong>Physical-voicing A/B trial</strong>
          <p>Compare the current target shape with an alternate physical voicing in a balanced sequence of four trials per shape. Rate each change as usual; results are matched by exact shape and directed transition.</p>
          <div className="trainer-inline-actions">{alternatives.filter((item) => shapeIdFor(item.entry.chord) !== shapeIdFor(transition.to)).map((item) => <button className="btn" type="button" key={item.entry.id} onClick={() => startVoicingTrial(item.entry.chord)}>Run against {item.entry.position}</button>)}</div>
          {voicingTrialResult && <div className={styles.transition}><span><strong>A · current shape</strong><small>{voicingTrialResult.a.cleanRate === null ? "No ratings" : Math.round(voicingTrialResult.a.cleanRate * 100) + "% clean"} · {voicingTrialResult.a.attempts} attempts</small></span><span><strong>B · alternate shape</strong><small>{voicingTrialResult.b.cleanRate === null ? "No ratings" : Math.round(voicingTrialResult.b.cleanRate * 100) + "% clean"} · {voicingTrialResult.b.attempts} attempts</small></span><small>{voicingTrialResult.provisional ? "Provisional until each voicing has four rated changes." : "Observed self-ratings; compare at the same tempo and setup."}</small></div>}
        </article>}
      </> : <p>Add at least two chords to the current route to see adjacent transition estimates.</p>}
    </section>

    <section aria-labelledby="trainer-landing-hold-title">
      <h3 id="trainer-landing-hold-title">Landing hold</h3>
      <p>After placing a chord, hold the shape through a short count. This is a self-paced settling drill, not a speed or accuracy test.</p>
      <label>Hold length<select value={holdBeats} disabled={holdRunning} onChange={(event) => setHoldBeats(Number(event.target.value))}>{[1, 2, 3, 4].map((beats) => <option key={beats} value={beats}>{beats} {beats === 1 ? "beat" : "beats"}</option>)}</select></label>
      <button type="button" className="btn" onClick={() => { setMessage(""); setHoldRunning(true); }} disabled={holdRunning}>{holdRunning ? `Beat ${holdBeat} of ${holdBeats} · ${bpm} BPM` : `Start ${holdBeats}-beat hold`}</button>
      {holdRunning && <button type="button" className="btn ghost" onClick={() => { setHoldRunning(false); setHoldBeat(0); setMessage("Landing hold cancelled."); }}>Cancel</button>}
      {holdRunning && <span className={styles.beat} aria-label={`Beat ${holdBeat}`}>{holdBeat}</span>}
    </section>

    <section aria-labelledby="trainer-grooves-title">
      <h3 id="trainer-grooves-title">Custom groove shelf</h3>
      <p>Save up to 12 local eight-step patterns. The preview is a quiet click cue, not recorded guitar audio. Current tempo: {bpm} BPM.</p>
      {activeGroove ? <>
        <label>Choose groove<select value={activeGroove.id} onChange={(event) => setSelectedGroove(event.target.value)}>{grooves.map((groove) => <option key={groove.id} value={groove.id}>{groove.name}</option>)}</select></label>
        <div className={styles.grooveSteps} role="group" aria-label={`${activeGroove.name} eight-step groove`}>{activeGroove.steps.map((step, index) => <label key={index}><span>{index + 1}</span><select aria-label={`Step ${index + 1}`} value={step.direction} onChange={(event) => updateGrooveStep(index, event.target.value as TrainerGrooveStep["direction"])}><option value="down">Down</option><option value="up">Up</option><option value="rest">Rest</option></select><button type="button" className="btn ghost" aria-label={`Step ${index + 1} accent ${step.accent ? "on" : "off"}`} aria-pressed={step.accent} disabled={step.direction === "rest"} onClick={() => toggleGrooveAccent(index)}>{step.accent ? "Accent" : "Accentuate"}</button></label>)}</div>
        <button type="button" className="btn" onClick={() => { void previewClicks(activeGroove.steps); }}>Preview clicks</button> <button type="button" className="btn ghost" onClick={() => { persistGrooves(grooves.filter((groove) => groove.id !== activeGroove.id)); setSelectedGroove(""); }}>Remove groove</button>
      </> : <p>No saved groove yet. Create one from the standard down/up starter pattern below.</p>}
      <div className={styles.saveGroove}><label>New groove name<input value={grooveName} maxLength={40} onChange={(event) => setGrooveName(event.target.value)} /></label><button type="button" className="btn" onClick={saveGroove} disabled={grooves.length >= 12}>Save starter groove ({grooves.length}/12)</button></div>
    </section>

    <section aria-labelledby="trainer-ear-title">
      <h3 id="trainer-ear-title">Listen-first chord check</h3>
      <p>Hear a synthesized arpeggio from a chord in the current route, then pick its displayed name. Audio is generated in this tab; no microphone is used.</p>
      <button type="button" className="btn" onClick={startEarQuestion} disabled={!route.length || !tuningOffsets}>{tuningOffsets ? "Play a chord" : "Audio unavailable for custom tuning"}</button>
      {earQuestion && <div className={styles.earQuestion}><button type="button" className="btn ghost" onClick={() => void playChord(earQuestion.chord)}>Replay sound</button><div role="group" aria-label="Choose the heard chord name">{earQuestion.choices.map((choice) => <button key={choice} type="button" className="btn" onClick={() => chooseEarAnswer(choice)} disabled={Boolean(earAnswer)} aria-pressed={earAnswer === choice}>{choice}</button>)}</div>{earAnswer && <small>{earAnswer === earQuestion.chord.name ? "Correct" : `Answer: ${earQuestion.chord.name}`}</small>}</div>}
    </section>
    <section aria-labelledby="trainer-voice-leading-title">
      <h3 id="trainer-voice-leading-title">Hear the voice leading</h3>
      {transition && voiceLeading ? <>
        <p>{transition.from.name} → {transition.to.name}: {voiceLeading.sharedMidi.length ? "common pitches can be held while other notes move." : "no exact common pitch is shared in the calculated voicings."} This is a synthesized pitch guide, not a recording of the guitar.</p>
        <div className={styles.transition}>
          <div><strong>Held</strong><small>{voiceLeading.sharedMidi.length ? voiceLeading.sharedMidi.map((note) => trainerMidiNoteName(note)).join(" · ") : "none"}</small></div>
          <div><strong>Move</strong><small>{voiceLeading.movingFromMidi.map((note) => trainerMidiNoteName(note)).join(" · ") || "none"} → {voiceLeading.movingToMidi.map((note) => trainerMidiNoteName(note)).join(" · ") || "none"}</small></div>
        </div>
        <div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => void playVoiceLeading(false)}>Hear chord movement</button><button className="btn ghost" type="button" onClick={() => void playVoiceLeading(true)}>Hear changed notes only</button></div>
      </> : <p>Choose a supported transition and complete six-string tuning to calculate the held and moving pitches. Incomplete custom tunings are not replaced with standard tuning.</p>}
      {voiceMessage && <small role="status">{voiceMessage}</small>}
    </section>
    {message && <p role="status" className={styles.status}>{message}</p>}
  </div>;
}
