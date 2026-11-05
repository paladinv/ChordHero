"use client";

import { useState } from "react";
import type { LibrarySong, SongBackingTrack } from "@/lib/songLibrary";
import { createSongBuilderProjectBundle } from "@/lib/songBuilderProjectBundle";
import { listBuilderTakes, type BuilderTake } from "@/lib/songBuilderTakes";

type Props = { song: LibrarySong; backingTracks: SongBackingTrack[]; onDownload: (blob: Blob, name: string) => void; onMessage: (message: string) => void };

export default function SongBuilderProjectBundleExport({ song, backingTracks, onDownload, onMessage }: Props) {
  const [selectedBackingIds, setSelectedBackingIds] = useState<string[]>([]);
  const [takes, setTakes] = useState<BuilderTake[]>([]);
  const [selectedTakeIds, setSelectedTakeIds] = useState<string[]>([]);
  const [takesLoaded, setTakesLoaded] = useState(false);
  const [includeMix, setIncludeMix] = useState(false);
  const [busy, setBusy] = useState(false);

  async function loadTakes() {
    try {
      const next = await listBuilderTakes(song.id);
      setTakes(next);
      setTakesLoaded(true);
      onMessage(next.length ? `Found ${next.length} saved practice ${next.length === 1 ? "take" : "takes"}.` : "No saved practice takes were found for this song.");
    } catch {
      onMessage("Could not load saved practice takes from this browser.");
    }
  }

  async function exportBundle() {
    setBusy(true);
    try {
      const result = await createSongBuilderProjectBundle(song, backingTracks, { backingTrackIds: selectedBackingIds, takeIds: selectedTakeIds, includeMix });
      onDownload(result.blob, result.fileName);
      onMessage(`Downloaded rehearsal project with ${result.fileCount} files (${(result.totalBytes / 1048576).toFixed(1)} MB).`);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not build the rehearsal project ZIP.");
    } finally {
      setBusy(false);
    }
  }

  return <details className="builder-project-bundle">
    <summary>Download rehearsal project ZIP</summary>
    <p>Package an editable song, printable parts, a lead sheet, and the local recordings you choose. Stored audio stays on this device and is included only after you select it.</p>
    {backingTracks.length ? <fieldset><legend>Reference tracks</legend>{backingTracks.map((item) => <label className="song-builder-check" key={item.id}><input type="checkbox" checked={selectedBackingIds.includes(item.id)} onChange={(event) => setSelectedBackingIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))}/>{item.name} · {item.instrument} · {(item.sizeBytes / 1048576).toFixed(1)} MB</label>)}</fieldset> : <p>No reference tracks are attached to this song.</p>}
    <div className="builder-inline-actions"><button className="btn" type="button" disabled={takesLoaded} onClick={() => void loadTakes()}>{takesLoaded ? `${takes.length} practice takes loaded` : "Find saved practice takes"}</button><label className="song-builder-check"><input type="checkbox" checked={includeMix} onChange={(event) => setIncludeMix(event.target.checked)}/>Render and include arrangement mix WAV</label></div>
    {takes.length ? <fieldset><legend>Practice takes</legend>{takes.map((take) => <label className="song-builder-check" key={take.id}><input type="checkbox" checked={selectedTakeIds.includes(take.id)} onChange={(event) => setSelectedTakeIds((current) => event.target.checked ? [...current, take.id] : current.filter((id) => id !== take.id))}/>{take.name} · {(take.blob.size / 1048576).toFixed(1)} MB · {new Date(take.createdAt).toLocaleDateString()}</label>)}</fieldset> : takesLoaded ? <p>No practice takes are available to bundle.</p> : null}
    <button className="btn primary" type="button" disabled={busy || !song.composition} onClick={() => void exportBundle()}>{busy ? "Building project ZIP…" : "Build and download ZIP"}</button>
  </details>;
}
