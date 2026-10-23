"use client";

import Link from "next/link";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "./SongScoreFollower.module.css";
import ChordDiagram from "./ChordDiagram";
import { CHORD_LOOKUP } from "../lib/chords";
import { buildScoreFollowerMeasures, type ScoreFollowerMeasure } from "../lib/songLibraryLearning";
import type { LibrarySong } from "../lib/songLibrary";

type Props = {
  song: LibrarySong;
  sectionId: string;
  variationId?: string;
  tempo: number;
  transpose?: number;
  leftHanded?: boolean;
  autoScrollDefault?: boolean;
  returnTo: string;
};

const ScoreMeasureCard = memo(function ScoreMeasureCard({ measure, active, activeChord, onChordSelect }: { measure: ScoreFollowerMeasure; active: boolean; activeChord: string; onChordSelect: (chord: string) => void }) {
  return <article className={`${styles.measure} ${active ? styles.measureActive : ""}`} data-score-measure={measure.id} aria-current={active ? "step" : undefined}>
    <span className="label">Measure {measure.number}</span>
    <div className="song-chord-inline">{measure.chords.map((chord) => <button className="chip" type="button" key={chord} onClick={() => onChordSelect(chord)} aria-pressed={activeChord === chord}>{chord}</button>)}{!measure.chords.length && <span className="muted">—</span>}</div>
    {measure.lyrics.map((lyric, lyricIndex) => <p key={`${measure.id}-lyric-${lyricIndex}`}>{lyric}</p>)}
  </article>;
});

/** Beat-following lead sheet. The 250 ms clock runs only while explicitly playing. */
export default function SongScoreFollower({ song, sectionId, variationId, tempo, transpose = 0, leftHanded = false, autoScrollDefault = false, returnTo }: Props) {
  const measures = useMemo(() => buildScoreFollowerMeasures(song, sectionId), [song, sectionId]);
  const [playing, setPlaying] = useState(false);
  const [elapsedBeats, setElapsedBeats] = useState(0);
  const [autoScroll, setAutoScroll] = useState(autoScrollDefault);
  const [helpChord, setHelpChord] = useState("");
  const onChordSelect = useCallback((chord: string) => setHelpChord(chord), []);
  const lastTick = useRef(0);
  const safeTempo = Number.isFinite(tempo) ? Math.max(30, Math.min(240, tempo)) : 90;
  const totalBeats = measures.reduce((sum, measure) => sum + measure.beats, 0);
  let beatCursor = 0;
  const foundActiveIndex = measures.findIndex((measure) => {
    const active = elapsedBeats < beatCursor + measure.beats;
    beatCursor += measure.beats;
    return active;
  });
  const activeIndex = foundActiveIndex < 0 ? Math.max(0, measures.length - 1) : foundActiveIndex;
  const activeMeasure = measures[activeIndex];
  const activeMeasureId = activeMeasure?.id;
  const measureStartBeat = measures.slice(0, activeIndex).reduce((sum, measure) => sum + measure.beats, 0);
  const beatInMeasure = Math.max(0, elapsedBeats - measureStartBeat);
  const activeChord = activeMeasure?.chordEvents.reduce((current, event) => event.startBeat <= beatInMeasure ? event.chord : current, activeMeasure.chords[0] ?? "") ?? "";
  const helpChordName = helpChord || activeChord;
  const chordShape = CHORD_LOOKUP.get(helpChordName);

  useEffect(() => {
    setElapsedBeats(0);
    setPlaying(false);
    setHelpChord("");
  }, [song.id, sectionId]);

  useEffect(() => {
    if (!playing || !measures.length || elapsedBeats >= totalBeats) return;
    lastTick.current = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = Math.max(0, Math.min(1000, now - lastTick.current));
      lastTick.current = now;
      setElapsedBeats((beats) => Math.min(totalBeats, beats + delta * safeTempo / 60000));
      if (elapsedBeats + delta * safeTempo / 60000 >= totalBeats) setPlaying(false);
    }, 250);
    return () => window.clearInterval(timer);
  }, [playing, measures.length, totalBeats, safeTempo, elapsedBeats]);

  useEffect(() => {
    if (!autoScroll || !activeMeasureId) return;
    const card = Array.from(document.querySelectorAll<HTMLElement>("[data-score-measure]")).find((element) => element.dataset.scoreMeasure === activeMeasureId);
    card?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  }, [activeMeasureId, autoScroll]);

  if (!measures.length) return null;
  const currentBeat = Math.min(activeMeasure?.beats ?? 1, Math.floor(beatInMeasure) + 1);
  const coachHref = `/songs?songId=${encodeURIComponent(song.id)}&variationId=${encodeURIComponent(variationId ?? "")}&sectionId=${encodeURIComponent(sectionId)}&tempo=${safeTempo}&transpose=${transpose}&diagramOrientation=${leftHanded ? "left" : "right"}&returnTo=${encodeURIComponent(returnTo)}`;

  return <section className={styles.root} aria-label="Beat-synced score follower">
    <div className="card-heading"><div><span className="label">Score follower · {activeIndex + 1}/{measures.length} measures</span><h3>{activeChord || "Lead sheet"} · beat {currentBeat}/{activeMeasure?.beats ?? 4}</h3><span className="visually-hidden" aria-live="polite" aria-atomic="true">Measure {activeIndex + 1} of {measures.length}{activeChord ? `, ${activeChord}` : ""}</span></div><span className={styles.controls}><button className="btn" type="button" onClick={() => { if (elapsedBeats >= totalBeats) setElapsedBeats(0); setPlaying((value) => !value); }} aria-pressed={playing}>{playing ? "Pause" : elapsedBeats >= totalBeats ? "Play again" : "Start"}</button><button className="text-button" type="button" onClick={() => { setPlaying(false); setElapsedBeats(0); }}>Reset</button></span></div>
    <p className="muted">{measures.some((measure) => !measure.approximate) ? "Follows authored composition measures." : "Estimated from chord blocks and lyric lines; this is not beat-accurate notation."} · {safeTempo} BPM</p>
    <label className="checkbox-label"><input type="checkbox" checked={autoScroll} onChange={(event) => setAutoScroll(event.target.checked)} /> Auto-scroll current measure</label>
    <div className={styles.measureTrack}>{measures.map((measure, index) => { const highlighted = helpChord || activeChord; return <ScoreMeasureCard key={measure.id} measure={measure} active={index === activeIndex} activeChord={measure.chords.includes(highlighted) ? highlighted : ""} onChordSelect={onChordSelect} />; })}</div>
    {helpChordName && <div className={styles.help}><div><span className="label">Chord help · {helpChordName}</span><p className="muted">{chordShape ? "Known chord shape from the local chord catalogue." : "No authored chord shape is available; the chord symbol is preserved."}</p></div>{chordShape ? <ChordDiagram chord={chordShape} orientation={leftHanded ? "left" : "right"} /> : null}<Link className="text-button" href={coachHref}>Practice this section in Song Coach ↗</Link></div>}
  </section>;
}
