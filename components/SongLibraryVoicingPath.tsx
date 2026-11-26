"use client";

import { useMemo } from "react";
import ChordDiagram from "./ChordDiagram";
import { CHORD_LIBRARY } from "../lib/chords";
import { planSongVoicingPath } from "../lib/songLibraryVoicingPath";
import { songChords, type LibrarySong, type SongChordShapePreference, type SongPlayabilityProfile, type SongVoicingMode } from "../lib/songLibrary";

export default function SongLibraryVoicingPath({ song, mode, profile, shapePreferences = [] }: { song: LibrarySong; mode: SongVoicingMode; profile: SongPlayabilityProfile; shapePreferences?: SongChordShapePreference[] }) {
  const sequence = useMemo(() => songChords(song).map((chord) => chord.trim()).filter(Boolean).slice(0, 32), [song]);
  const plan = useMemo(() => planSongVoicingPath(sequence, CHORD_LIBRARY.map((entry) => entry.chord), { avoidBarre: profile.avoidBarre || mode === "open" || mode === "simplified", maxFretSpan: profile.maxFretSpan, maximumChords: 32, preferences: shapePreferences }), [mode, profile, sequence, shapePreferences]);
  return <section className="library-management-card song-voicing-path" aria-label="Chord voicing path planner">
    <span className="label">Voicing path · authored shapes only</span><h3>Reduce hand travel through {song.title}</h3>
    {!sequence.length ? <p className="muted">Add chord blocks to plan a voicing path.</p> : !plan.steps.length ? <p className="muted">No catalogued voicings match these chord names.</p> : <>
      <p className="muted">A whole-sequence path selected from saved chord shapes, balancing fret movement, your playability profile, and your comfortable/avoided shapes. Verify it by hand.</p>
      {plan.omittedChords.length > 0 && <p className="muted">No authored shape available for: {plan.omittedChords.join(", ")}.</p>}
      <div className="song-voicing-path-grid">{plan.steps.slice(0, 16).map((step, index) => <article key={index + "-" + step.chordName}><strong>{index + 1}. {step.chordName}</strong><small>Position {step.handPosition}{step.transitionCost ? " · move cost " + Math.round(step.transitionCost) : " · start"}</small><ChordDiagram chord={step.chord} simplifiedChart /></article>)}</div>
      <small className="muted">Optimized path cost {plan.totalCost}; missing shapes are skipped, never guessed.</small>
    </>}
  </section>;
}
