"use client";

import ChordDiagram, { type Chord } from "./ChordDiagram";

type Props = {
  label: string; songOrder: string; length: number; pace: string; setupPace: string; strumming: string; tuning: string; capo: number;
  chords: Chord[]; orientation: "left" | "right"; coachNotes: string; difficultTransitions: string; restartPoint: string;
};

export default function TrainerPrintablePracticeSheet({ label, songOrder, length, pace, setupPace, strumming, tuning, capo, chords, orientation, coachNotes, difficultTransitions, restartPoint }: Props) {
  return <section className="trainer-print-sheet" aria-label="Printable practice sheet">
    <header><p>Chord Hero · Practice sheet</p><h1>{label}</h1><span>{length} changes · {pace} · {strumming} · {tuning}{capo ? ` · capo ${capo}` : " · no capo"}</span></header>
    <div className="trainer-print-chords">{chords.map((chord) => <article key={chord.name}><h2>{chord.name}</h2><ChordDiagram chord={chord} orientation={orientation} /></article>)}</div>
    <div className="trainer-print-goals"><h2>Goals</h2><p>☐ Clear shapes &nbsp; ☐ Clean transitions &nbsp; ☐ Steady rhythm &nbsp; ☐ Full run-through</p><h2>Coach notes</h2><p>{coachNotes || "________________________________________________________________________________"}</p><h2>Practice notes</h2><p>________________________________________________________________________________</p><p>________________________________________________________________________________</p><h2>Rehearsal handoff</h2><p><strong>Song order:</strong> {songOrder}</p><p><strong>Setup:</strong> {tuning} · {capo ? `capo ${capo}` : "no capo"} · {setupPace}</p><p><strong>Difficult transitions:</strong> {difficultTransitions || "None flagged yet"}</p><p><strong>Emergency restart points:</strong> {restartPoint}</p></div>
  </section>;
}
