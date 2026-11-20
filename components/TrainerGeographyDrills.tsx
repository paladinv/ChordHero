"use client";

import { useEffect, useRef, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { hasValidCustomTrainerTuning, trainerTuningNotes } from "../lib/trainerTuning";
import { TRAINER_NOTE_NAMES, trainerFretboardMidi, trainerFretboardNote, trainerInterval, trainerIntervalChoices, trainerNoteFrequency } from "../lib/trainerFretboard";
import styles from "./TrainerGeographyDrills.module.css";

type Setup = { tuning?: unknown; customTuning?: unknown; capo?: unknown };
type NoteQuestion = { stringIndex: number; relativeFret: number; answer: string };
type IntervalQuestion = { stringIndex: number; relativeFret: number; semitones: number; choices: ReturnType<typeof trainerIntervalChoices> };
type Mode = "note" | "interval";

const INTERVALS = Array.from({ length: 12 }, (_, index) => trainerInterval(index + 1)!);

function shuffledNotes(answer: string) {
  const otherNotes = TRAINER_NOTE_NAMES.filter((note) => note !== answer).slice();
  for (let index = otherNotes.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [otherNotes[index], otherNotes[swap]] = [otherNotes[swap], otherNotes[index]];
  }
  const result = [answer, ...otherNotes.slice(0, 3)];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

export default function TrainerGeographyDrills({ setup }: { route: Chord[]; setup: object }) {
  const trainerSetup = setup as Setup;
  const tuningId = trainerSetup.tuning === "dropD" || trainerSetup.tuning === "dadgad" || trainerSetup.tuning === "openG" || trainerSetup.tuning === "custom" ? trainerSetup.tuning : "standard";
  const customTuning = typeof trainerSetup.customTuning === "string" ? trainerSetup.customTuning : "";
  const capo = Math.max(0, Math.min(12, Math.floor(Number(trainerSetup.capo) || 0)));
  const [mode, setMode] = useState<Mode>("note");
  const [noteQuestion, setNoteQuestion] = useState<NoteQuestion | null>(null);
  const [noteChoices, setNoteChoices] = useState<string[]>([]);
  const [noteAnswer, setNoteAnswer] = useState<string | null>(null);
  const [intervalQuestion, setIntervalQuestion] = useState<IntervalQuestion | null>(null);
  const [intervalAnswer, setIntervalAnswer] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioTimeoutRef = useRef<number | null>(null);
  const validCustomTuning = tuningId !== "custom" || hasValidCustomTrainerTuning(customTuning);
  const tuningNotes = trainerTuningNotes(tuningId, customTuning);

  useEffect(() => () => { if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current); void audioContextRef.current?.close().catch(() => {}); }, []);

  const startNoteQuestion = () => {
    const stringIndex = Math.floor(Math.random() * 6);
    const relativeFret = Math.floor(Math.random() * Math.min(13, 25 - capo));
    const answer = trainerFretboardNote(tuningId, customTuning, stringIndex, relativeFret, capo);
    if (!answer) { setMessage("This tuning does not provide a supported six-string note map."); return; }
    setMode("note"); setNoteQuestion({ stringIndex, relativeFret, answer }); setNoteChoices(shuffledNotes(answer)); setNoteAnswer(null); setMessage("");
  };

  const playInterval = async (question: IntervalQuestion) => {
    const rootMidi = trainerFretboardMidi(tuningId, customTuning, question.stringIndex, question.relativeFret, capo);
    const rootHz = rootMidi === null ? null : trainerNoteFrequency(rootMidi);
    const topHz = rootMidi === null ? null : trainerNoteFrequency(rootMidi + question.semitones);
    if (rootHz === null || topHz === null) { setMessage("This interval is outside the supported pitch range."); return; }
    try {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      if (audioContextRef.current) await audioContextRef.current.close();
      const context = new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      const start = context.currentTime + 0.06;
      [rootHz, topHz].forEach((frequency, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        const at = start + index * 0.58;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(0.075, at + 0.025);
        gain.gain.setValueAtTime(0.075, at + 0.32);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.start(at); oscillator.stop(at + 0.42);
      });
      audioTimeoutRef.current = window.setTimeout(() => {
        void context.close().catch(() => {});
        if (audioContextRef.current === context) audioContextRef.current = null;
        audioTimeoutRef.current = null;
      }, 1500);
      setMessage("Listen to the two notes, then identify the interval. Try humming it before choosing.");
    } catch {
      if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current);
      audioTimeoutRef.current = null;
      void audioContextRef.current?.close().catch(() => {});
      audioContextRef.current = null;
      setMessage("Audio playback is unavailable here. You can still use the fretboard mapping after selecting an interval.");
    }
  };

  const startIntervalQuestion = () => {
    const semitones = INTERVALS[Math.floor(Math.random() * INTERVALS.length)].semitones;
    const stringIndex = Math.floor(Math.random() * 6);
    const maxRelativeFret = Math.max(0, Math.min(12, 24 - capo - semitones));
    const relativeFret = Math.floor(Math.random() * (maxRelativeFret + 1));
    const answer = trainerInterval(semitones)!;
    const question = { stringIndex, relativeFret, semitones, choices: trainerIntervalChoices(answer) };
    setMode("interval"); setIntervalQuestion(question); setIntervalAnswer(null); setNoteQuestion(null); setMessage("");
    void playInterval(question);
  };

  const replayInterval = () => { if (intervalQuestion) void playInterval(intervalQuestion); };
  const mappedNotes = intervalQuestion ? {
    root: trainerFretboardNote(tuningId, customTuning, intervalQuestion.stringIndex, intervalQuestion.relativeFret, capo),
    destination: trainerFretboardNote(tuningId, customTuning, intervalQuestion.stringIndex, intervalQuestion.relativeFret + intervalQuestion.semitones, capo),
  } : null;

  return <section className={styles.root} aria-labelledby="trainer-geography-title">
    <h3 id="trainer-geography-title">Fretboard geography &amp; interval ear</h3>
    <p>Short note-location and melodic-interval drills using the active tuning and capo. Audio is synthesized locally; these exercises do not use the microphone.</p>
    {!validCustomTuning && <small role="status">The custom tuning label is incomplete, so note questions are using standard tuning until six string notes are entered.</small>}
    <div className={styles.actions}>
      <button type="button" className={`btn ${mode === "note" ? "primary" : ""}`} onClick={startNoteQuestion}>Find a note</button>
      <button type="button" className={`btn ${mode === "interval" ? "primary" : ""}`} onClick={startIntervalQuestion}>Hear an interval</button>
    </div>
    {noteQuestion && <article className={styles.question}>
      <strong>What note is on string {6 - noteQuestion.stringIndex}, fret {noteQuestion.relativeFret === 0 ? `open${capo ? ` at capo ${capo}` : ""}` : noteQuestion.relativeFret + capo}?</strong>
      <small>Active strings, low to high: {tuningNotes.join(" · ")}{capo ? ` · capo ${capo}` : ""}</small>
      <div className={styles.choices} role="group" aria-label="Choose the fretboard note">{noteChoices.map((note) => <button key={note} type="button" className="btn" onClick={() => setNoteAnswer(note)} disabled={Boolean(noteAnswer)} aria-pressed={noteAnswer === note}>{note}</button>)}</div>
      {noteAnswer && <p role="status">{noteAnswer === noteQuestion.answer ? "Correct." : "Not quite."} The note is <strong>{noteQuestion.answer}</strong>. Find nearby octaves by adding 12 frets or moving to the next string.</p>}
    </article>}
    {intervalQuestion && <article className={styles.question}>
      <strong>Listen, hum or imagine the two notes. Which interval did you hear?</strong>
      <small>Root location: string {6 - intervalQuestion.stringIndex}, fret {intervalQuestion.relativeFret === 0 ? `open${capo ? ` at capo ${capo}` : ""}` : intervalQuestion.relativeFret + capo}. The same-string interval is a fretboard distance.</small>
      <div className={styles.actions}><button type="button" className="btn ghost" onClick={replayInterval}>Replay interval</button><button type="button" className="btn ghost" onClick={startIntervalQuestion}>New interval</button></div>
      <div className={styles.choices} role="group" aria-label="Choose the heard interval">{intervalQuestion.choices.map((choice) => <button key={choice.semitones} type="button" className="btn" onClick={() => setIntervalAnswer(choice.semitones)} disabled={intervalAnswer !== null} aria-pressed={intervalAnswer === choice.semitones}>{choice.name}</button>)}</div>
      {intervalAnswer !== null && <p role="status">The interval is <strong>{trainerInterval(intervalQuestion.semitones)?.name}</strong> ({intervalQuestion.semitones} semitones). On this same string, {mappedNotes?.root} at fret {intervalQuestion.relativeFret === 0 ? `open${capo ? ` (capo ${capo})` : ""}` : intervalQuestion.relativeFret + capo} moves to {mappedNotes?.destination} at fret {intervalQuestion.relativeFret + intervalQuestion.semitones + capo}. Try singing it, then play the two frets.</p>}
    </article>}
    {message && <small role="status">{message}</small>}
  </section>;
}
