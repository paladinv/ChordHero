"use client";

import { useMemo } from "react";
import { songChords, suggestFamiliarChordAlternatives, type LibrarySong } from "../lib/songLibrary";
import { deriveChordVocabularyInsights } from "../lib/songLibraryLearning";

export default function SongLibraryVocabulary({ song, songs, familiar, onToggle, onSelect }: { song: LibrarySong; songs: LibrarySong[]; familiar: string[]; onToggle: (chord: string) => void; onSelect: (songId: string) => void }) {
  const chords = useMemo(() => [...new Set(songChords(song).map(chord => chord.trim()).filter(Boolean))].slice(0, 16), [song]);
  const alternatives = useMemo(() => suggestFamiliarChordAlternatives(song, familiar), [song, familiar]);
  const vocabulary = useMemo(() => deriveChordVocabularyInsights(songs, familiar), [songs, familiar]);
  return <div className="library-management-card feature-card">
    <span className="label">My chord vocabulary</span><h2>{vocabulary.coveragePercent}% of library chord vocabulary familiar</h2>
    <p className="muted">You marked {vocabulary.familiarChords} of {vocabulary.totalChords} distinct chord symbols as familiar. Suggestions favor songs that reuse known shapes and introduce one to four new ones; nothing is changed automatically.</p>
    <div className="chip-row">{chords.map(chord => <button className={`chip ${familiar.includes(chord) ? "active" : ""}`} type="button" key={chord} aria-pressed={familiar.includes(chord)} onClick={() => onToggle(chord)}>{familiar.includes(chord) ? "✓ " : "+ "}{chord}</button>)}</div>
    {alternatives.length ? <ul>{alternatives.map(item => <li key={`${item.original}-${item.suggestion}`}>{item.original} could be simplified to a familiar {item.suggestion} shape.</li>)}</ul> : <p className="muted">No familiar-chord substitutions suggested for this song yet.</p>}
    <div className="vocabulary-next-songs"><strong>Good next songs for your vocabulary</strong>{vocabulary.suggestions.slice(0, 4).map(item => <button className="text-button" type="button" key={item.songId} onClick={() => onSelect(item.songId)}><span>{item.title}</span><small>New: {item.newChords.join(", ")} · familiar: {item.familiar.join(", ") || "none yet"}</small></button>)}{!vocabulary.suggestions.length && <p className="muted">Mark one or more chord shapes as familiar to get gradual song suggestions.</p>}</div>
  </div>;
}
