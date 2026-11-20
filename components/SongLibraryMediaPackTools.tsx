"use client";

import { useState } from "react";
import { createOfflineMediaArchive, type OfflineMediaAsset, type OfflineMediaAssetRecord } from "../lib/songLibraryMediaPack";
import type { OfflineRehearsalPack } from "../lib/songLibraryOffline";

export type SongLibraryMediaCandidate = { record: OfflineMediaAssetRecord; label: string };

export default function SongLibraryMediaPackTools({ pack, candidates, loadAsset, onExport }: {
  pack: OfflineRehearsalPack;
  candidates: SongLibraryMediaCandidate[];
  loadAsset: (storageKey: string) => Promise<Blob | null>;
  onExport: (blob: Blob, fileName: string, mediaCount: number, totalBytes: number) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const includedSongs = new Set(pack.songs.map((song) => song.id));
  const availableCandidates = candidates.filter((candidate) => includedSongs.has(candidate.record.songId)).slice(0, 100);
  const key = (candidate: SongLibraryMediaCandidate) => `${candidate.record.kind}:${candidate.record.id}`;

  const exportPack = async () => {
    if (!rightsConfirmed || !selected.length || busy) return;
    setBusy(true); setStatus("");
    try {
      const assets: OfflineMediaAsset[] = [];
      let totalBytes = 0;
      for (const candidate of availableCandidates.filter((item) => selected.includes(key(item)))) {
        const blob = await loadAsset(candidate.record.storageKey);
        if (!blob) throw new Error(`“${candidate.record.name}” is no longer available in local storage.`);
        if (blob.size > 50 * 1024 * 1024) throw new Error(`“${candidate.record.name}” is over the 50 MB per-file limit.`);
        totalBytes += blob.size;
        if (totalBytes > 100 * 1024 * 1024) throw new Error("Selected files exceed the 100 MB media-pack limit.");
        assets.push({ record: { ...candidate.record, sizeBytes: blob.size }, blob });
      }
      const result = await createOfflineMediaArchive(pack, assets);
      onExport(result.blob, result.fileName, result.mediaCount, result.totalMediaBytes);
      setStatus(`${result.mediaCount} file(s) packaged · ${(result.totalMediaBytes / (1024 * 1024)).toFixed(1)} MB media · SHA-256 manifest verified on import.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The media pack could not be created.");
    } finally { setBusy(false); }
  };

  return <section className="song-library-media-pack" aria-label="Offline media pack">
    <p className="muted">Optional ZIP includes only selected audio/video files already stored on this device. Files are bundled on demand with a SHA-256 manifest; unselected media is never read. Maximum 50 MB per file and 100 MB total.</p>
    {availableCandidates.length ? <fieldset className="media-pack-candidates"><legend>Choose media for {pack.setlist.name}</legend>{availableCandidates.map((candidate) => {
      const id = key(candidate);
      return <label className="media-pack-candidate" key={id}><input type="checkbox" checked={selected.includes(id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))} /><span><strong>{candidate.record.name}</strong><small>{candidate.label} · {candidate.record.mimeType} · {candidate.record.sizeBytes > 0 ? `${(candidate.record.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : "size checked when selected"}</small></span></label>;
    })}</fieldset> : <p className="muted">No eligible local media is attached to the offline sheets in this pack.</p>}
    <label className="checkbox-label"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} /> I have the right to copy each selected local media file into this pack.</label>
    <button className="btn" type="button" onClick={() => void exportPack()} disabled={!rightsConfirmed || !selected.length || busy}>{busy ? "Preparing media pack…" : "Export media-complete ZIP"}</button>
    {status && <p className="muted" role="status" aria-live="polite">{status}</p>}
  </section>;
}
