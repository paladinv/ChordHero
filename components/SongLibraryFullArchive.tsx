"use client";

import { useState } from "react";
import { createIntegrityBackup } from "../lib/songLibraryCare";
import { createFullLibraryArchive, parseFullLibraryArchive, type FullArchiveSongReference, type OfflineMediaAsset, type OfflineMediaAssetRecord, type ParsedFullLibraryArchive } from "../lib/songLibraryMediaPack";
import type { SongLibraryState } from "../lib/songLibrary";

export type FullArchiveCandidate = { record: OfflineMediaAssetRecord; label: string };

export default function SongLibraryFullArchive({ state, songs, candidates, loadAsset, onExport, onImport }: {
  state: SongLibraryState;
  songs: FullArchiveSongReference[];
  candidates: FullArchiveCandidate[];
  loadAsset: (storageKey: string) => Promise<Blob | null>;
  onExport: (blob: Blob, fileName: string, mediaCount: number, totalBytes: number) => void;
  onImport: (archive: ParsedFullLibraryArchive) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [rightsConfirmed, setRightsConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const key = (record: OfflineMediaAssetRecord) => `${record.kind}:${record.id}`;

  const exportArchive = async () => {
    if (!rightsConfirmed || !selected.length || busy) return;
    setBusy(true); setStatus("");
    try {
      const assets: OfflineMediaAsset[] = [];
      let total = 0;
      for (const candidate of candidates.filter((item) => selected.includes(key(item.record)))) {
        const blob = await loadAsset(candidate.record.storageKey);
        if (!blob) throw new Error(`“${candidate.record.name}” is no longer available in local storage.`);
        total += blob.size;
        if (blob.size > 50 * 1024 * 1024 || total > 100 * 1024 * 1024) throw new Error("Selected files exceed the 50 MB per-file or 100 MB total archive limit.");
        assets.push({ record: { ...candidate.record, sizeBytes: blob.size }, blob });
      }
      const backup = await createIntegrityBackup(state);
      const archive = await createFullLibraryArchive(backup, songs, assets);
      onExport(archive.blob, archive.fileName, archive.mediaCount, archive.totalMediaBytes);
      setStatus(`Complete archive prepared · ${archive.mediaCount} media file(s) · ${(archive.totalMediaBytes / 1048576).toFixed(1)} MB. SHA-256 checks are verified on restore.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "The complete archive could not be created."); }
    finally { setBusy(false); }
  };

  const importArchive = async (file?: File) => {
    if (!file || busy) return;
    if (file.size <= 0 || file.size > 110 * 1024 * 1024) { setStatus("Choose a non-empty archive no larger than 110 MB."); return; }
    setBusy(true); setStatus("Checking the archive before showing its restore preview…");
    try {
      const archive = await parseFullLibraryArchive(await file.arrayBuffer());
      onImport(archive);
      setStatus(`Validated ${archive.songReferenceCount} song references and ${archive.assets.length} media file(s). Review the merge before restoring.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "That full archive could not be validated."); }
    finally { setBusy(false); }
  };

  return <section className="song-library-media-pack" aria-label="Complete library archive">
    <p className="muted">This separate ZIP includes the checksummed library and only media you select. The normal JSON backup remains small and metadata-only. Up to 50 MB per file, 100 MB total, and 110 MB for the ZIP.</p>
    {candidates.length ? <fieldset className="media-pack-candidates"><legend>Select local media to preserve</legend>{candidates.slice(0, 100).map(({ record, label }) => {
      const id = key(record);
      return <label className="media-pack-candidate" key={id}><input type="checkbox" checked={selected.includes(id)} onChange={(event) => setSelected((items) => event.target.checked ? [...items, id].slice(-100) : items.filter((item) => item !== id))} /><span><strong>{record.name}</strong><small>{label} · {record.mimeType} · {record.sizeBytes ? `${(record.sizeBytes / 1048576).toFixed(1)} MB` : "size checked when selected"}</small></span></label>;
    })}</fieldset> : <p className="muted">No local recordings, backing tracks, or technique videos are attached to the library.</p>}
    <label className="checkbox-label"><input type="checkbox" checked={rightsConfirmed} onChange={(event) => setRightsConfirmed(event.target.checked)} /> I have the right to include each selected media file.</label>
    <div className="chip-row"><button className="btn" type="button" onClick={() => void exportArchive()} disabled={!rightsConfirmed || !selected.length || busy}>{busy ? "Preparing…" : "Export full library ZIP"}</button><label className="btn">Restore full library ZIP<input type="file" accept="application/zip,.zip" hidden disabled={busy} onChange={(event) => { void importArchive(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label></div>
    {status && <p className="muted" role="status" aria-live="polite">{status}</p>}
  </section>;
}
