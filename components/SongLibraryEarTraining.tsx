"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildSongEarTrainingDeck, earTrainingIntervals, earTrainingRootName, type EarTrainingQuality } from "../lib/songLibraryEarTraining";
import type { LibrarySong } from "../lib/songLibrary";

const qualities: EarTrainingQuality[] = ["major", "minor", "diminished", "augmented", "suspended"];

export default function SongLibraryEarTraining({ song }: { song: LibrarySong }) {
  const deck = useMemo(() => buildSongEarTrainingDeck(song.sections), [song.sections]);
  const [mode, setMode] = useState<"quality" | "root">("quality");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const [audioStatus, setAudioStatus] = useState("Audio starts only when you press Play chord.");
  const contextRef = useRef<AudioContext | null>(null);
  const question = deck[questionIndex % Math.max(1, deck.length)];

  useEffect(() => () => {
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }, []);

  const playChord = async () => {
    if (!question) return;
    try {
      const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) { setAudioStatus("Web Audio is unavailable in this browser."); return; }
      if (contextRef.current && contextRef.current.state !== "closed") await contextRef.current.close();
      const context = new AudioContextClass(); contextRef.current = context; await context.resume();
      const now = context.currentTime; const master = context.createGain(); master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.16, now + 0.035); master.gain.exponentialRampToValueAtTime(0.0001, now + 1.15); master.connect(context.destination);
      for (const interval of earTrainingIntervals(question.quality)) {
        const oscillator = context.createOscillator(); const voice = context.createGain();
        oscillator.type = "triangle"; oscillator.frequency.value = 440 * 2 ** ((question.rootMidi + interval - 69) / 12);
        voice.gain.value = 0.28; oscillator.connect(voice); voice.connect(master); oscillator.start(now); oscillator.stop(now + 1.18);
      }
      setAudioStatus("Chord played locally. No microphone or recording is used.");
      window.setTimeout(() => { if (contextRef.current === context) { contextRef.current = null; void context.close().catch(() => undefined); } }, 1400);
    } catch { setAudioStatus("Could not play the chord preview on this device."); }
  };

  const submit = (choice: string) => {
    if (!question || answer !== null) return;
    const expected = mode === "quality" ? question.quality : earTrainingRootName(question.rootMidi);
    const correct = choice === expected;
    setAnswer(choice);
    setScore((current) => ({ correct: current.correct + Number(correct), answered: current.answered + 1 }));
  };
  const next = () => { setQuestionIndex((index) => (index + 1) % Math.max(1, deck.length)); setAnswer(null); };

  return <section className="library-management-card song-ear-training" aria-label="Arrangement-based ear training">
    <span className="label">Ear training · from this song</span><h3>{song.title}</h3>
    {!deck.length ? <p className="muted">Add chord symbols to a song section to create an ear-training deck.</p> : <>
      <p className="muted">Hear a synthesized chord from the arrangement, then identify its {mode === "quality" ? "quality" : "root"}. Current run: {score.correct}/{score.answered}.</p>
      <label>Quiz mode <select value={mode} onChange={(event) => { setMode(event.target.value as typeof mode); setAnswer(null); }}><option value="quality">Chord quality</option><option value="root">Root note</option></select></label>
      <div className="chip-row"><button className="btn primary" type="button" onClick={() => void playChord()}>Play chord</button>{answer !== null && <button className="btn" type="button" onClick={next}>Next chord</button>}</div>
      <div className="chip-row" role="group" aria-label={"Choose the " + (mode === "quality" ? "chord quality" : "root note")}>
        {(mode === "quality" ? qualities : [...new Set(deck.map((item) => earTrainingRootName(item.rootMidi)))].sort()).map((choice) => <button className="chip" key={choice} type="button" aria-pressed={answer === choice} disabled={answer !== null} onClick={() => submit(choice)}>{choice}</button>)}
      </div>
      {answer !== null && <p className="analysis-feedback" role="status" aria-live="polite">{answer === (mode === "quality" ? question.quality : earTrainingRootName(question.rootMidi)) ? "Correct." : "Not quite."} Answer: {question.chord} · {question.quality} · {earTrainingRootName(question.rootMidi)} root · {question.sectionTitle}.</p>}
      <p className="muted" role="status" aria-live="polite">{audioStatus}</p>
      <small className="muted">Uses chord labels already in this song. The synthesized chord is a reference, not an original recording.</small>
    </>}
  </section>;
}
