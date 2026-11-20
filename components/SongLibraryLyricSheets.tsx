"use client";

import { useState } from "react";
import type { LibrarySong, SongLyricSheet, SongSection } from "../lib/songLibrary";

type Props = { song: LibrarySong; sheet?: SongLyricSheet; createNew: boolean; onClose: () => void; onSave: (sheet: SongLyricSheet) => void };
function blankSections(sections: SongSection[]): SongSection[] {
  return sections.map((section) => ({
    ...section,
    blocks: section.blocks.some((block) => block.type === "lyrics")
      ? section.blocks.map((block) => block.type === "lyrics" ? { ...block, text: "", lines: undefined } : block)
      : [...section.blocks, { type: "lyrics" as const, text: "" }],
  }));
}

export default function SongLibraryLyricSheets({ song, sheet, createNew, onClose, onSave }: Props) {
  const [name, setName] = useState(createNew ? "" : sheet?.name ?? "");
  const [languageCode, setLanguageCode] = useState(createNew ? "" : sheet?.languageCode ?? "");
  const [transliteration, setTransliteration] = useState(createNew ? false : sheet?.transliteration === true);
  const [sections, setSections] = useState(() => createNew ? blankSections(song.sections) : sheet?.sections ?? song.sections);
  const save = () => {
    const cleanCode = languageCode.trim();
    if (!name.trim() || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/i.test(cleanCode)) return;
    onSave({ id: sheet?.id ?? "lyric-" + crypto.randomUUID(), name: name.trim().slice(0, 80), kind: "sing-along", languageCode: cleanCode, transliteration, sections });
  };
  return <section className="library-management-card lyric-sheet-editor" aria-label="Edit multilingual lyric sheet">
    <div className="card-heading"><div><span className="label">{createNew ? "New linked lyric sheet" : "Edit lyric sheet"}</span><h3>Lyrics stay linked to the song map</h3></div><button className="text-button" type="button" onClick={onClose}>Close</button></div>
    <p className="muted">Section IDs, chord blocks, and tab remain linked to the original arrangement. Only lyric text is edited here.</p>
    <div className="two-inputs"><label>Sheet name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Spanish translation" /></label><label>Language tag<input value={languageCode} onChange={(event) => setLanguageCode(event.target.value)} maxLength={24} placeholder="es or pt-BR" autoCapitalize="none" /></label></div>
    <label><input type="checkbox" checked={transliteration} onChange={(event) => setTransliteration(event.target.checked)} /> This sheet uses transliteration</label>
    <div className="lyric-sheet-sections">{sections.map((section) => {
      const lyrics = section.blocks.find((block) => block.type === "lyrics")?.text ?? section.blocks.find((block) => block.type === "lyrics")?.lines?.join("\n") ?? "";
      return <label key={section.id}>{section.title}<textarea rows={3} value={lyrics} onChange={(event) => setSections((current) => current.map((item) => item.id !== section.id ? item : { ...item, blocks: item.blocks.some((block) => block.type === "lyrics") ? item.blocks.map((block) => block.type === "lyrics" ? { ...block, text: event.target.value, lines: undefined } : block) : [...item.blocks, { type: "lyrics" as const, text: event.target.value }] }))} /></label>;
    })}</div>
    <button className="btn primary" type="button" onClick={save} disabled={!name.trim() || !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,3}$/i.test(languageCode.trim())}>Save linked lyric sheet</button>
  </section>;
}
