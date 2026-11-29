"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildSongCadenceDeck, buildSongChordMovementDeck, buildSongEarTrainingDeck, buildSongRhythmDeck, earTrainingIntervalName, earTrainingIntervals, earTrainingRootName, parseEarTrainingChord, type EarTrainingQuality } from "../lib/songLibraryEarTraining";
import type { LibrarySong } from "../lib/songLibrary";

const qualities: EarTrainingQuality[] = ["major", "minor", "diminished", "augmented", "suspended"];
const intervalNames = Array.from({ length: 12 }, (_, interval) => earTrainingIntervalName(interval));
const rhythmChoices = ["steady", "syncopated", "sparse"] as const;
const cadenceChoices = ["authentic", "plagal", "deceptive", "other"] as const;

export default function SongLibraryEarTraining({ song }: { song: LibrarySong }) {
  const deck = useMemo(() => buildSongEarTrainingDeck(song.sections), [song.sections]);
  const movementDeck = useMemo(() => buildSongChordMovementDeck(song.sections), [song.sections]);
  const rhythmDeck = useMemo(() => buildSongRhythmDeck(song), [song]);
  const cadenceDeck = useMemo(() => buildSongCadenceDeck(song), [song]);
  const [mode, setMode] = useState<"quality" | "root" | "movement" | "cadence" | "rhythm">(deck.length ? "quality" : movementDeck.length ? "movement" : cadenceDeck.length ? "cadence" : "rhythm");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [score, setScore] = useState({ correct: 0, answered: 0 });
  const [audioStatus, setAudioStatus] = useState("Audio starts only when you press Play chord.");
  const contextRef = useRef<AudioContext | null>(null);
  const question = deck[questionIndex % Math.max(1, deck.length)];
  const movement = movementDeck[questionIndex % Math.max(1, movementDeck.length)];
  const cadence = cadenceDeck[questionIndex % Math.max(1, cadenceDeck.length)];
  const rhythm = rhythmDeck[questionIndex % Math.max(1, rhythmDeck.length)];

  useEffect(() => () => {
    const context = contextRef.current;
    contextRef.current = null;
    if (context && context.state !== "closed") void context.close().catch(() => undefined);
  }, []);

  const playChord = async () => {
    if (mode === "quality" || mode === "root") { if (!question) return; }
    if (mode === "movement" && !movement || mode === "cadence" && !cadence || mode === "rhythm" && !rhythm) return;
    try {
      const AudioContextClass = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) { setAudioStatus("Web Audio is unavailable in this browser."); return; }
      if (contextRef.current && contextRef.current.state !== "closed") await contextRef.current.close();
      const context = new AudioContextClass(); contextRef.current = context; await context.resume();
      const now = context.currentTime; const master = context.createGain(); master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.16, now + 0.035); master.connect(context.destination);
      let closeAfter = 1500;
      const tone = (midi: number, start: number, duration: number, wave: OscillatorType = "triangle") => {
        const oscillator = context.createOscillator(); const voice = context.createGain(); oscillator.type = wave; oscillator.frequency.value = 440 * 2 ** ((midi - 69) / 12); voice.gain.setValueAtTime(0.2, start); voice.gain.exponentialRampToValueAtTime(0.0001, start + duration); oscillator.connect(voice); voice.connect(master); oscillator.start(start); oscillator.stop(start + duration + 0.02);
      };
      const playTriad = (chordName: string, start: number) => { const parsed = parseEarTrainingChord(chordName); if (!parsed) return; for (const interval of earTrainingIntervals(parsed.quality)) tone(parsed.rootMidi + interval, start, 0.58); };
      if (mode === "rhythm" && rhythm) {
        const beatSeconds = 0.32; closeAfter = Math.ceil((rhythm.beats * beatSeconds + 0.5) * 1000);
        for (const beat of rhythm.beatPositions) tone(beat === 0 ? 84 : 76, now + beat * beatSeconds, 0.09, "square");
        setAudioStatus("Written onset pattern played locally. No microphone or recording is used.");
      } else if (mode === "movement" && movement) {
        closeAfter = 1800;
        tone(movement.fromMidi, now, 0.46); tone(movement.toMidi, now + 0.62, 0.46);
        setAudioStatus("Two successive bass notes played locally. No microphone or recording is used.");
      } else if (mode === "cadence" && cadence) {
        closeAfter = 2200; playTriad(cadence.from, now); playTriad(cadence.to, now + 0.78);
        setAudioStatus("A two-chord cadence from the authored progression played locally.");
      } else if (question) {
        master.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        for (const interval of earTrainingIntervals(question.quality)) tone(question.rootMidi + interval, now, 1.15);
        setAudioStatus("Chord played locally. No microphone or recording is used."); closeAfter = 1400;
      }
      window.setTimeout(() => { if (contextRef.current === context) { contextRef.current = null; void context.close().catch(() => undefined); } }, closeAfter);
    } catch { setAudioStatus("Could not play the chord preview on this device."); }
  };

  const submit = (choice: string) => {
    if (answer !== null) return;
    const expected = mode === "quality" ? question?.quality : mode === "root" ? question && earTrainingRootName(question.rootMidi) : mode === "movement" ? movement && earTrainingIntervalName(movement.semitones) : mode === "cadence" ? cadence?.cadence : rhythm?.feel;
    if (!expected) return;
    const correct = choice === expected;
    setAnswer(choice);
    setScore((current) => ({ correct: current.correct + Number(correct), answered: current.answered + 1 }));
  };
  const next = () => { setQuestionIndex((index) => (index + 1) % Math.max(1, deck.length)); setAnswer(null); };

  return <section className="library-management-card song-ear-training" aria-label="Arrangement-based ear training">
    <span className="label">Ear training · from this song</span><h3>{song.title}</h3>
    {!deck.length && !movementDeck.length && !cadenceDeck.length && !rhythmDeck.length ? <p className="muted">Add chord symbols or written composition notes to create an ear-training deck.</p> : <>
      <p className="muted">{mode === "quality" ? "Identify the synthesized chord quality." : mode === "root" ? "Identify the root note of a synthesized chord." : mode === "movement" ? "Hear consecutive bass notes and identify their interval." : mode === "cadence" ? "Hear two consecutive chords and identify their harmonic cadence in this song’s key." : "Listen to the authored measure rhythm and identify its feel."} Current run: {score.correct}/{score.answered}.</p>
      <label>Quiz mode <select value={mode} onChange={(event) => { setMode(event.target.value as typeof mode); setQuestionIndex(0); setAnswer(null); }}><option value="quality" disabled={!deck.length}>Chord quality</option><option value="root" disabled={!deck.length}>Root note</option><option value="movement" disabled={!movementDeck.length}>Bass movement interval</option><option value="cadence" disabled={!cadenceDeck.length}>Cadence recognition</option><option value="rhythm" disabled={!rhythmDeck.length}>Written rhythm feel</option></select></label>
      <div className="chip-row"><button className="btn primary" type="button" onClick={() => void playChord()}>{mode === "rhythm" ? "Play rhythm" : mode === "movement" ? "Play interval" : mode === "cadence" ? "Play cadence" : "Play chord"}</button>{answer !== null && <button className="btn" type="button" onClick={next}>Next</button>}</div>
      <div className="chip-row" role="group" aria-label={mode === "quality" ? "Choose the chord quality" : mode === "root" ? "Choose the root note" : mode === "movement" ? "Choose the bass interval" : mode === "cadence" ? "Choose the cadence type" : "Choose the rhythm feel"}>
        {(mode === "quality" ? qualities : mode === "root" ? [...new Set(deck.map((item) => earTrainingRootName(item.rootMidi)))].sort() : mode === "movement" ? intervalNames : mode === "cadence" ? cadenceChoices : rhythmChoices).map((choice) => <button className="chip" key={choice} type="button" aria-pressed={answer === choice} disabled={answer !== null} onClick={() => submit(choice)}>{choice}</button>)}
      </div>
      {answer !== null && <p className="analysis-feedback" role="status" aria-live="polite">{answer === (mode === "quality" ? question?.quality : mode === "root" ? question && earTrainingRootName(question.rootMidi) : mode === "movement" ? movement && earTrainingIntervalName(movement.semitones) : mode === "cadence" ? cadence?.cadence : rhythm?.feel) ? "Correct." : "Not quite."} {mode === "quality" || mode === "root" ? question && `Answer: ${question.chord} · ${question.quality} · ${earTrainingRootName(question.rootMidi)} root · ${question.sectionTitle}.` : mode === "movement" ? movement && `Answer: ${movement.from} → ${movement.to} · ${earTrainingIntervalName(movement.semitones)}.` : mode === "cadence" ? cadence && `Answer: ${cadence.from} → ${cadence.to} · ${cadence.cadence} cadence in ${song.key}.` : rhythm && `Answer: ${rhythm.feel} · ${rhythm.sectionTitle}.`}</p>}
      <p className="muted" role="status" aria-live="polite">{audioStatus}</p>
      <small className="muted">Uses authored chord or score data from this song. All previews are synthesized locally and are not original recordings.</small>
    </>}
  </section>;
}
