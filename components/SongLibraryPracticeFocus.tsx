"use client";

import Link from "next/link";
import { songChords, type LibrarySong } from "../lib/songLibrary";

type Props = {
  songs: LibrarySong[];
  song: LibrarySong;
  variationId: string;
  sectionId: string;
  tempoBpm: number;
  transpose: number;
  largePrint: boolean;
  handsFree: boolean;
  onSongChange: (songId: string) => void;
  onVariationChange: (variationId: string) => void;
  onSectionChange: (sectionId: string) => void;
  onStartPractice: () => void;
  onExit: () => void;
};

export default function SongLibraryPracticeFocus({ songs, song, variationId, sectionId, tempoBpm, transpose, largePrint, handsFree, onSongChange, onVariationChange, onSectionChange, onStartPractice, onExit }: Props) {
  const variation = song.variations.find((item) => item.id === variationId) ?? song.variations[0];
  const section = song.sections.find((item) => item.id === sectionId) ?? song.sections[0];
  const sectionChords = section?.blocks.flatMap((block) => block.chords ?? (block.type === "chords" ? block.text?.split(/[\s|]+/) ?? [] : [])).filter(Boolean) ?? [];
  const chords = [...new Set(sectionChords.length ? sectionChords : songChords(song))].slice(0, 12);
  const coachUrl = `/songs?songId=${encodeURIComponent(song.id)}&variationId=${encodeURIComponent(variation?.id ?? "")}&sectionId=${encodeURIComponent(section?.id ?? "")}&tempo=${tempoBpm}&transpose=${transpose}&largePrint=${largePrint ? "1" : "0"}&handsFree=${handsFree ? "1" : "0"}&loopSection=${encodeURIComponent(section?.id ?? "")}&returnTo=${encodeURIComponent(`/song-library?view=browse&songId=${encodeURIComponent(song.id)}&variationId=${encodeURIComponent(variation?.id ?? "")}&sectionId=${encodeURIComponent(section?.id ?? "")}`)}`;

  return <section className="library-management-card practice-focus-panel" aria-labelledby="practice-focus-title" aria-live="polite">
    <div className="card-heading"><div><span className="label">Focused practice · details and analytics paused</span><h2 id="practice-focus-title">{song.title}</h2><p className="muted">{song.artist} · {section?.title ?? "Whole song"} · {tempoBpm} BPM</p></div><button className="text-button" type="button" onClick={onExit}>Exit focus</button></div>
    <div className="two-inputs">
      <label>Song<select value={song.id} onChange={(event) => onSongChange(event.target.value)}>{songs.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.artist}</option>)}</select></label>
      <label>Section<select value={section?.id ?? ""} onChange={(event) => onSectionChange(event.target.value)}>{song.sections.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label>Arrangement<select aria-label="Practice arrangement" value={variation?.id ?? ""} onChange={(event) => onVariationChange(event.target.value)}>{song.variations.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.arrangementKind ?? "original"}</option>)}</select></label>
    </div>
    <div className="focus-practice-chords"><span className="label">{section?.title ?? "Song"} chord guide</span><div className="song-chord-inline">{chords.length ? chords.map((chord, index) => <span key={`${chord}-${index}`}>{chord}</span>) : <span>No chord chart in this section</span>}</div></div>
    <div className="chip-row"><Link className="btn primary" href={coachUrl} onClick={onStartPractice}>Start focused practice</Link><span className="muted">Loops this section with the selected arrangement. Your library state is preserved when you return.</span></div>
  </section>;
}
