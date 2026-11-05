"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createManualSong, type LibrarySong } from "@/lib/songLibrary";
import { notationPageGroups, renderNotationPages, type NotationView } from "@/lib/songBuilderExport";
import { buildSongTimeline } from "@/lib/songBuilder";
import { readPortableSong } from "@/lib/songBuilderStudio";
import { decodeSongShareToken } from "@/lib/songBuilderShare";
import { renderSongWav } from "@/lib/songBuilderWav";

type SharedScore = { title: string; artist: string; images: string[]; song: LibrarySong };

export default function SongBuilderShareView() {
  const [score, setScore] = useState<SharedScore | null>(null);
  const [view, setView] = useState<NotationView>("both");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [audioUrl, setAudioUrl] = useState("");
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioStatus, setAudioStatus] = useState("");

  useEffect(() => {
    let active = true;
    async function loadSharedScore() {
      try {
        const token = window.location.hash.slice(1).match(/(?:^|&)song=([^&]*)/)?.[1];
        if (!token) throw new Error("This link does not contain a shared composition. Ask the sender for a fresh read-only score link.");
        if (token.length > 1_500_000) throw new Error("This read-only score link is too large to open in the browser.");
        const imported = readPortableSong(await decodeSongShareToken(token));
        if (!imported.composition) throw new Error("The composition in this link is invalid.");
        const base = createManualSong({ title: imported.title, artist: imported.artist, key: imported.composition.key, bpm: imported.composition.bpm, timeSignature: imported.composition.timeSignature, chords: [] });
        const song = { ...base, ...imported, sections: [] };
        if (notationPageGroups(song, buildSongTimeline(song).bars, view).length > 80) throw new Error("This shared score has more than 80 pages. Ask the sender for a selected-section or single-part PDF export.");
        const images = renderNotationPages(song, view).map((canvas) => canvas.toDataURL("image/png"));
        if (active) { setScore({ title: imported.title, artist: imported.artist, images, song }); setAudioUrl(""); setAudioStatus(""); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not open this read-only score link.");
      } finally { if (active) setLoading(false); }
    }
    void loadSharedScore();
    return () => { active = false; };
  }, [view]);

  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  async function prepareAudioPreview() {
    if (!score) return;
    setAudioBusy(true); setAudioStatus("Rendering the arrangement preview…");
    try {
      const blob = await renderSongWav(score.song);
      const nextUrl = URL.createObjectURL(blob);
      setAudioUrl(nextUrl);
      setAudioStatus("Audio preview is ready. Use the player to hear this snapshot.");
    } catch (cause) { setAudioStatus(cause instanceof Error ? cause.message : "Could not render the arrangement preview."); }
    finally { setAudioBusy(false); }
  }

  return <div className="song-builder-share-view">
    <header className="song-builder-share-header">
      <div><span className="label">Read-only score</span><h1>{score?.title ?? "Shared composition"}</h1><p>{score?.artist ?? "View and print this shared snapshot."}</p></div>
      <nav aria-label="Shared score actions"><Link className="btn" href="/song-builder">Open Song Builder</Link><button className="btn" type="button" onClick={() => window.print()} disabled={!score}>Print / save PDF</button></nav>
    </header>
    <section className="card song-builder-share-controls" aria-label="Score display options">
      <p>This snapshot is read-only. Changes made in the original composition will not update this link, and this page does not provide access to the sender’s Song Library.</p>
      <div className="song-builder-notation-switch" role="group" aria-label="Shared notation view">{(["tab", "staff", "both"] as const).map((choice) => <button key={choice} type="button" aria-pressed={view === choice} className={view === choice ? "active" : ""} onClick={() => { setLoading(true); setError(""); setView(choice); }}>{choice === "tab" ? "Tablature" : choice === "staff" ? "Standard notation" : "Staff + tab"}</button>)}</div>
      <div className="builder-inline-actions"><button className="btn" type="button" disabled={!score || audioBusy || Boolean(audioUrl)} onClick={() => void prepareAudioPreview()}>{audioBusy ? "Rendering preview…" : audioUrl ? "Preview ready" : "Prepare playable arrangement"}</button>{audioUrl ? <audio controls preload="metadata" src={audioUrl}>Audio preview is unavailable.</audio> : null}<span className="song-builder-muted" role="status" aria-live="polite">{audioStatus}</span></div>
      {loading ? <p role="status">Preparing the score…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
    {score ? <div className="song-builder-shared-pages" aria-label="Printable shared score">{score.images.map((src, index) => <img key={`${index}-${view}`} src={src} alt={`${view === "both" ? "Staff and tablature" : view === "tab" ? "Tablature" : "Standard notation"} page ${index + 1} of ${score.images.length}`} />)}</div> : null}
  </div>;
}
