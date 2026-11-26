"use client";

import { useMemo, useState } from "react";
import ChordDiagram from "./ChordDiagram";
import { CHORD_LIBRARY } from "../lib/chords";
import { chordShapePreferenceKey } from "../lib/songLibraryVoicingPath";
import type { LibrarySong, SongChordShapePreference, SongInstrument } from "../lib/songLibrary";

export default function SongLibraryShapeComfort({ song, instrument, preferences, onChange }: {
  song: LibrarySong;
  instrument: SongInstrument;
  preferences: SongChordShapePreference[];
  onChange: (preference: Omit<SongChordShapePreference, "updatedAt">) => void;
}) {
  const chords = useMemo(() => [...new Set(song.sections.flatMap((section) => section.blocks.flatMap((block) => block.type === "chords" ? block.chords ?? [] : [])).map((chord) => chord.trim()).filter(Boolean))].slice(0, 24), [song]);
  const [selectedChord, setSelectedChord] = useState("");
  const activeChord = chords.includes(selectedChord) ? selectedChord : chords[0] ?? "";
  const shapes = useMemo(() => CHORD_LIBRARY.filter((entry) => entry.chord.name.toLocaleLowerCase() === activeChord.toLocaleLowerCase()).slice(0, 8), [activeChord]);
  const current = (shapeKey: string) => preferences.find((item) => item.instrument === instrument && item.chord.toLocaleLowerCase() === activeChord.toLocaleLowerCase() && item.shapeKey === shapeKey)?.comfort;

  return <section className="library-management-card chord-shape-comfort" aria-label="Personal chord shape comfort">
    <span className="label">Your fingering profile · stored locally</span>
    <h3>Teach the planner your comfortable shapes</h3>
    <p className="muted">Mark exact catalogued shapes as comfortable or avoid. The voicing path uses these preferences as a gentle ranking bias; it never invents a fingering.</p>
    {!chords.length ? <p className="muted">Add chord symbols to this song before setting shape preferences.</p> : <>
      <label>Chord<select value={activeChord} onChange={(event) => setSelectedChord(event.target.value)}>{chords.map((chord) => <option key={chord}>{chord}</option>)}</select></label>
      <div className="v7-shape-grid">{shapes.map(({ chord }) => {
        const key = chordShapePreferenceKey(chord);
        const comfort = current(key);
        return <article key={key}><strong>{activeChord}</strong><ChordDiagram chord={chord} simplifiedChart /><span className="muted">{comfort === "preferred" ? "Comfortable" : comfort === "avoid" ? "Avoid" : "Unrated"}</span><div className="chip-row"><button className="text-button" type="button" aria-pressed={comfort === "preferred"} onClick={() => onChange({ chord: activeChord, instrument, shapeKey: key, comfort: "preferred" })}>Comfortable</button><button className="text-button" type="button" aria-pressed={comfort === "avoid"} onClick={() => onChange({ chord: activeChord, instrument, shapeKey: key, comfort: "avoid" })}>Avoid</button></div></article>;
      })}{!shapes.length && <p className="muted">No authored guitar shapes for {activeChord}; preferences are not guessed.</p>}</div>
    </>}
  </section>;
}
