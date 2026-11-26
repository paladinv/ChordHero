"use client";

import { useEffect, useRef, useState } from "react";
import type { Chord } from "./ChordDiagram";
import { hasValidCustomTrainerTuning, trainerTuningNotes, type TrainerTuningId } from "../lib/trainerTuning";
import { TRAINER_NOTE_NAMES, trainerFretboardMidi, trainerFretboardNote, trainerInterval, trainerIntervalChoices, trainerNoteFrequency } from "../lib/trainerFretboard";
import { dueTrainerGeographyReviews, normalizeTrainerGeographyReviews, recordTrainerGeographyReview, trainerGeographyToday, type TrainerGeographyReviewCard, type TrainerGeographyReviewInput } from "../lib/trainerGeographyReview";
import styles from "./TrainerGeographyDrills.module.css";

type Setup = { tuning?: unknown; customTuning?: unknown; capo?: unknown };
type NoteQuestion = { stringIndex: number; relativeFret: number; answer: string };
type IntervalQuestion = { stringIndex: number; relativeFret: number; semitones: number; choices: ReturnType<typeof trainerIntervalChoices> };
type Mode = "note" | "interval";

const INTERVALS = Array.from({ length: 12 }, (_, index) => trainerInterval(index + 1)!);
const GEOGRAPHY_REVIEW_KEY = "chord-hero.trainer.geography-review.v1";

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
  const [reviewCards, setReviewCards] = useState<TrainerGeographyReviewCard[]>([]);
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioTimeoutRef = useRef<number | null>(null);
  const validCustomTuning = tuningId !== "custom" || hasValidCustomTrainerTuning(customTuning);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(GEOGRAPHY_REVIEW_KEY) || "[]";
      if (stored.length > 50_000) throw new Error("Review queue is larger than supported.");
      setReviewCards(normalizeTrainerGeographyReviews(JSON.parse(stored)));
    } catch { setMessage("Spaced-review data could not be read. Fretboard quizzes are still available."); }
    return () => { if (audioTimeoutRef.current) clearTimeout(audioTimeoutRef.current); void audioContextRef.current?.close().catch(() => {}); };
  }, []);

  const persistReviewAnswer = (item: TrainerGeographyReviewInput, correct: boolean) => {
    const next = recordTrainerGeographyReview(reviewCards, item, correct);
    setReviewCards(next);
    try {
      localStorage.setItem(GEOGRAPHY_REVIEW_KEY, JSON.stringify(next));
      setMessage(correct ? "Correct. Added or advanced this prompt in the local spaced-review queue." : "Miss recorded. This fretboard prompt is scheduled to return tomorrow.");
    } catch { setMessage("The answer was checked, but this browser could not save the local spaced-review queue."); }
  };

  const startNoteQuestion = () => {
    setActiveReviewId(null);
    if (!validCustomTuning) { setMessage("Enter six valid custom string notes before generating a pitch-specific question."); return; }
    const stringIndex = Math.floor(Math.random() * 6);
    const relativeFret = Math.floor(Math.random() * Math.min(13, 25 - capo));
    const answer = trainerFretboardNote(tuningId, customTuning, stringIndex, relativeFret, capo);
    if (!answer) { setMessage("This tuning does not provide a supported six-string note map."); return; }
    setMode("note"); setNoteQuestion({ stringIndex, relativeFret, answer }); setNoteChoices(shuffledNotes(answer)); setNoteAnswer(null); setIntervalQuestion(null); setIntervalAnswer(null); setMessage("");
  };

  const playInterval = async (question: IntervalQuestion, questionTuning: TrainerTuningId = tuningId, questionCustomTuning = customTuning, questionCapo = capo) => {
    if (questionTuning === "custom" && !hasValidCustomTrainerTuning(questionCustomTuning)) { setMessage("This custom tuning is incomplete, so no interval pitch was synthesized."); return; }
    const rootMidi = trainerFretboardMidi(questionTuning, questionCustomTuning, question.stringIndex, question.relativeFret, questionCapo);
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
    setActiveReviewId(null);
    if (!validCustomTuning) { setMessage("Enter six valid custom string notes before generating an interval question."); return; }
    const semitones = INTERVALS[Math.floor(Math.random() * INTERVALS.length)].semitones;
    const stringIndex = Math.floor(Math.random() * 6);
    const maxRelativeFret = Math.max(0, Math.min(12, 24 - capo - semitones));
    const relativeFret = Math.floor(Math.random() * (maxRelativeFret + 1));
    const answer = trainerInterval(semitones)!;
    const question = { stringIndex, relativeFret, semitones, choices: trainerIntervalChoices(answer) };
    setMode("interval"); setIntervalQuestion(question); setIntervalAnswer(null); setNoteQuestion(null); setMessage("");
    void playInterval(question);
  };

  const replayInterval = () => {
    if (!intervalQuestion) return;
    const active = reviewCards.find((card) => card.id === activeReviewId);
    void playInterval(intervalQuestion, (active?.tuningId as TrainerTuningId | undefined) ?? tuningId, active?.customTuning ?? customTuning, active?.capo ?? capo);
  };

  const answerNote = (choice: string) => {
    if (!noteQuestion || noteAnswer) return;
    setNoteAnswer(choice);
    const active = reviewCards.find((card) => card.id === activeReviewId);
    const item = active ? {
      mode: active.mode, tuningId: active.tuningId, customTuning: active.customTuning, capo: active.capo,
      stringIndex: active.stringIndex, relativeFret: active.relativeFret, answer: active.answer, intervalSemitones: active.intervalSemitones,
    } : { mode: "note" as const, tuningId, customTuning, capo, stringIndex: noteQuestion.stringIndex, relativeFret: noteQuestion.relativeFret, answer: noteQuestion.answer };
    persistReviewAnswer(item, choice === noteQuestion.answer);
  };

  const answerInterval = (choice: number) => {
    if (!intervalQuestion || intervalAnswer !== null) return;
    setIntervalAnswer(choice);
    const active = reviewCards.find((card) => card.id === activeReviewId);
    const item = active ? {
      mode: active.mode, tuningId: active.tuningId, customTuning: active.customTuning, capo: active.capo,
      stringIndex: active.stringIndex, relativeFret: active.relativeFret, answer: active.answer, intervalSemitones: active.intervalSemitones,
    } : { mode: "interval" as const, tuningId, customTuning, capo, stringIndex: intervalQuestion.stringIndex, relativeFret: intervalQuestion.relativeFret, answer: intervalQuestion.semitones, intervalSemitones: intervalQuestion.semitones };
    persistReviewAnswer(item, choice === intervalQuestion.semitones);
  };

  const loadReviewCard = (card: TrainerGeographyReviewCard) => {
    setActiveReviewId(card.id);
    setMessage(`Exact ${card.mode} prompt loaded from its saved tuning and capo. Answer to reschedule it.`);
    if (card.mode === "note") {
      const answer = trainerFretboardNote(card.tuningId as TrainerTuningId, card.customTuning, card.stringIndex, card.relativeFret, card.capo);
      if (!answer) { setMessage("This saved note prompt cannot be reconstructed from its tuning data."); return; }
      setMode("note"); setNoteQuestion({ stringIndex: card.stringIndex, relativeFret: card.relativeFret, answer }); setNoteChoices(shuffledNotes(answer)); setNoteAnswer(null); setIntervalQuestion(null); setIntervalAnswer(null);
    } else {
      const semitones = Number(card.intervalSemitones);
      const answer = trainerInterval(semitones);
      if (!answer) { setMessage("This saved interval prompt is outside the supported range."); return; }
      const question = { stringIndex: card.stringIndex, relativeFret: card.relativeFret, semitones, choices: trainerIntervalChoices(answer) };
      setMode("interval"); setIntervalQuestion(question); setIntervalAnswer(null); setNoteQuestion(null); setNoteAnswer(null);
      void playInterval(question, card.tuningId as TrainerTuningId, card.customTuning, card.capo);
    }
  };

  const dueCards = dueTrainerGeographyReviews(reviewCards, trainerGeographyToday());
  const currentReviewCard = reviewCards.find((card) => card.id === activeReviewId);
  const questionTuning = (currentReviewCard?.tuningId as TrainerTuningId | undefined) ?? tuningId;
  const questionCustomTuning = currentReviewCard?.customTuning ?? customTuning;
  const questionCapo = currentReviewCard?.capo ?? capo;
  const questionTuningNotes = trainerTuningNotes(questionTuning, questionCustomTuning);
  const mappedNotes = intervalQuestion ? {
    root: trainerFretboardNote(questionTuning, questionCustomTuning, intervalQuestion.stringIndex, intervalQuestion.relativeFret, questionCapo),
    destination: trainerFretboardNote(questionTuning, questionCustomTuning, intervalQuestion.stringIndex, intervalQuestion.relativeFret + intervalQuestion.semitones, questionCapo),
  } : null;

  return <section className={styles.root} aria-labelledby="trainer-geography-title">
    <h3 id="trainer-geography-title">Fretboard geography &amp; interval ear</h3>
    <p>Short note-location and melodic-interval drills using the active tuning and capo. Audio is synthesized locally; these exercises do not use the microphone.</p>
    {!validCustomTuning && <small role="status">The custom tuning is incomplete, so pitch-specific questions are paused until six valid string notes are entered.</small>}
    <div className={styles.actions}>
      <button type="button" className={`btn ${mode === "note" ? "primary" : ""}`} onClick={startNoteQuestion} disabled={!validCustomTuning}>Find a note</button>
      <button type="button" className={`btn ${mode === "interval" ? "primary" : ""}`} onClick={startIntervalQuestion} disabled={!validCustomTuning}>Hear an interval</button>
    </div>
    {noteQuestion && <article className={styles.question}>
      <strong>What note is on string {6 - noteQuestion.stringIndex}, fret {noteQuestion.relativeFret === 0 ? `open${questionCapo ? ` at capo ${questionCapo}` : ""}` : noteQuestion.relativeFret + questionCapo}?</strong>
      <small>Active strings, low to high: {questionTuningNotes.join(" · ")}{questionCapo ? ` · capo ${questionCapo}` : ""}</small>
      <div className={styles.choices} role="group" aria-label="Choose the fretboard note">{noteChoices.map((note) => <button key={note} type="button" className="btn" onClick={() => answerNote(note)} disabled={Boolean(noteAnswer)} aria-pressed={noteAnswer === note}>{note}</button>)}</div>
      {noteAnswer && <p role="status">{noteAnswer === noteQuestion.answer ? "Correct." : "Not quite."} The note is <strong>{noteQuestion.answer}</strong>. Find nearby octaves by adding 12 frets or moving to the next string.</p>}
    </article>}
    {intervalQuestion && <article className={styles.question}>
      <strong>Listen, hum or imagine the two notes. Which interval did you hear?</strong>
      <small>Root location: string {6 - intervalQuestion.stringIndex}, fret {intervalQuestion.relativeFret === 0 ? `open${questionCapo ? ` at capo ${questionCapo}` : ""}` : intervalQuestion.relativeFret + questionCapo}. The same-string interval is a fretboard distance.</small>
      <div className={styles.actions}><button type="button" className="btn ghost" onClick={replayInterval}>Replay interval</button><button type="button" className="btn ghost" onClick={startIntervalQuestion}>New interval</button></div>
      <div className={styles.choices} role="group" aria-label="Choose the heard interval">{intervalQuestion.choices.map((choice) => <button key={choice.semitones} type="button" className="btn" onClick={() => answerInterval(choice.semitones)} disabled={intervalAnswer !== null} aria-pressed={intervalAnswer === choice.semitones}>{choice.name}</button>)}</div>
      {intervalAnswer !== null && <p role="status">The interval is <strong>{trainerInterval(intervalQuestion.semitones)?.name}</strong> ({intervalQuestion.semitones} semitones). On this same string, {mappedNotes?.root} at fret {intervalQuestion.relativeFret === 0 ? `open${questionCapo ? ` (capo ${questionCapo})` : ""}` : intervalQuestion.relativeFret + questionCapo} moves to {mappedNotes?.destination} at fret {intervalQuestion.relativeFret + intervalQuestion.semitones + questionCapo}. Try singing it, then play the two frets.</p>}
    </article>}
    <article className={styles.question} aria-label="Local spaced review">
      <strong>Spaced recall · local only</strong>
      <span>{dueCards.length} prompt{dueCards.length === 1 ? "" : "s"} due today · {reviewCards.length} saved total</span>
      <small>Answered prompts return in 1, 3, 7, then 14 days after clean recall. A miss schedules the exact note or interval for tomorrow. Saved tuning, capo, and fret location stay on this device.</small>
      {dueCards.slice(0, 8).map((card) => <div className={styles.actions} key={card.id}><span>{card.mode === "note" ? `String ${6 - card.stringIndex} · fret ${card.relativeFret + card.capo} · note` : `${trainerInterval(Number(card.intervalSemitones))?.name ?? "Interval"} · string ${6 - card.stringIndex} · fret ${card.relativeFret + card.capo}`}</span><button type="button" className="btn" onClick={() => loadReviewCard(card)}>Review exact prompt</button></div>)}
    </article>
    {message && <small role="status">{message}</small>}
  </section>;
}
