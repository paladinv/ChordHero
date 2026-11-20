"use client";

import { useEffect, useState } from "react";
import type { SongBackingTrack } from "@/lib/songLibrary";
import { listBuilderTakes, saveBuilderTake, type BuilderTake } from "@/lib/songBuilderTakes";
import { loadRecording, saveRecording } from "@/lib/songRecording";

type MediaKind = "backing-track" | "practice-take";
type MediaManifest = { id: string; kind: MediaKind; sourceId: string; songId: string; name: string; mimeType: string; sizeBytes: number; chunks: number; uploadedChunks?: number; complete?: boolean; salt: string; metadata: { iv: string; ciphertext: string }; updatedAt: string };
type LocalMedia = { id: string; kind: MediaKind; sourceId: string; songId: string; name: string; mimeType: string; sizeBytes: number; blob: Blob; details: Record<string, unknown> };
type Props = { url: string; libraryId: string; accountId: string; accessToken: string; accessRole: "owner" | "editor" | "viewer" | ""; songId: string; backingTracks: SongBackingTrack[]; onRestoreBacking: (track: SongBackingTrack) => void; onMessage: (message: string) => void };
const CHUNK_BYTES = 512 * 1024;
const MAX_FILE_BYTES = 250 * 1024 * 1024;
const mediaKey = async (kind: MediaKind, sourceId: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${kind}:${sourceId}`));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const fingerprintBlob = async (blob: Blob) => {
  const chunkCount = Math.ceil(blob.size / CHUNK_BYTES);
  const hashes = new Uint8Array(chunkCount * 32);
  for (let index = 0; index < chunkCount; index += 1) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.slice(index * CHUNK_BYTES, Math.min(blob.size, (index + 1) * CHUNK_BYTES)).arrayBuffer()));
    hashes.set(digest, index * 32);
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", hashes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const encodeBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decodeBase64Url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
const deriveKey = async (passphrase: string, salt: Uint8Array) => {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const saltCopy = new Uint8Array(new ArrayBuffer(salt.byteLength)); saltCopy.set(salt);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt: saltCopy.buffer, iterations: 250_000, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
};
const sealMetadata = async (details: Record<string, unknown>, fingerprint: string, key: CryptoKey, libraryId: string, mediaId: string) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(`${libraryId}:${mediaId}:metadata:1`);
  const plaintext = new TextEncoder().encode(JSON.stringify({ ...details, __contentFingerprint: fingerprint }));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, plaintext));
  return { iv: encodeBase64Url(iv), ciphertext: encodeBase64Url(ciphertext) };
};
const openMetadata = async (metadata: MediaManifest["metadata"], key: CryptoKey, libraryId: string, mediaId: string) => {
  const iv = decodeBase64Url(metadata.iv); const ciphertext = decodeBase64Url(metadata.ciphertext);
  const aad = new TextEncoder().encode(`${libraryId}:${mediaId}:metadata:1`);
  const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad }, key, ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, unknown>;
};
const formatSize = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function SongBuilderMediaSync({ url, libraryId, accountId, accessToken, accessRole, songId, backingTracks, onRestoreBacking, onMessage }: Props) {
  const [passphrase, setPassphrase] = useState("");
  const [localMedia, setLocalMedia] = useState<LocalMedia[]>([]);
  const [remoteMedia, setRemoteMedia] = useState<MediaManifest[]>([]);
  const [quotaBytes, setQuotaBytes] = useState(0);
  const [status, setStatus] = useState("Media stays local until you sync it with a passphrase.");
  const [busyId, setBusyId] = useState("");
  const writable = accessRole === "owner" || accessRole === "editor";
  const base = url.trim().replace(/\/$/, "");

  async function readLocalMedia(): Promise<LocalMedia[]> {
    const output: LocalMedia[] = [];
    for (const track of backingTracks.filter((item) => item.songId === songId)) {
      const blob = await loadRecording(`backing-track:${track.id}`);
      if (blob) output.push({ id: await mediaKey("backing-track", track.id), kind: "backing-track", sourceId: track.id, songId, name: track.name, mimeType: blob.type || track.mimeType, sizeBytes: blob.size, blob, details: { track } });
    }
    const takes = await listBuilderTakes(songId);
    for (const take of takes) {
      const { blob, ...details } = take;
      output.push({ id: await mediaKey("practice-take", take.id), kind: "practice-take", sourceId: take.id, songId, name: take.name || "Practice take", mimeType: blob.type || "audio/webm", sizeBytes: blob.size, blob, details: { take: details as Omit<BuilderTake, "blob"> } });
    }
    return output;
  }

  async function refreshRemote() {
    if (!base || !libraryId || !accountId || !accessToken) { setStatus("Sync the library with an authenticated account before syncing media."); return; }
    try {
      const result = await (await request("")).json();
      const items = Array.isArray(result.items) ? result.items as MediaManifest[] : [];
      setRemoteMedia(items);
      setQuotaBytes(Number(result.quotaBytes) || 0);
      setLocalMedia(await readLocalMedia());
      setStatus(`Found ${items.filter((item) => item.songId === songId).length} encrypted media item(s) for this song.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not list encrypted media."); }
  }

  useEffect(() => { void readLocalMedia().then(setLocalMedia).catch(() => setStatus("Local media could not be listed in this browser.")); }, [songId, backingTracks]);

  async function request(path: string, init?: RequestInit) {
    let parsed: URL;
    try { parsed = new URL(base); } catch { throw new Error("Enter a valid sync server URL before transferring media."); }
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") throw new Error("Use HTTPS for remote media sync. HTTP is allowed only on localhost.");
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${accessToken}`);
    headers.set("X-Account-Id", accountId);
    const response = await fetch(`${base}/sync/${encodeURIComponent(libraryId)}/media${path}`, { ...init, headers });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(`${error.error || "Media sync failed"} (${response.status}).`);
    }
    return response;
  }

  async function upload(item: LocalMedia) {
    if (!writable) { setStatus("This account has view-only access and cannot upload media."); return; }
    if (passphrase.length < 12) { setStatus("Choose a media passphrase with at least 12 characters. Keep it somewhere safe; it is never uploaded or saved here."); return; }
    if (item.sizeBytes <= 0 || item.sizeBytes > MAX_FILE_BYTES) { setStatus(`${item.name} must be between 1 byte and 250 MB to sync.`); return; }
    setBusyId(item.id);
    try {
      const fingerprint = await fingerprintBlob(item.blob);
      let manifest: MediaManifest | null = null;
      try { manifest = await (await request(`/${item.id}`)).json() as MediaManifest; } catch (error) { if (!(error instanceof Error) || !error.message.includes("404")) throw error; }
      const chunks = Math.ceil(item.sizeBytes / CHUNK_BYTES);
      let uploaded = new Set<number>();
      let key: CryptoKey | undefined;
      if (manifest && manifest.sizeBytes === item.sizeBytes && manifest.sourceId === item.sourceId && manifest.chunks === chunks) {
        const existing = await (await request(`/${item.id}/chunks`)).json() as { chunks?: number[] };
        uploaded = new Set(existing.chunks ?? []);
        if (Array.from({ length: chunks }, (_, index) => uploaded.has(index)).every(Boolean)) manifest = null;
        else {
          key = await deriveKey(passphrase, decodeBase64Url(manifest.salt));
          let previousFingerprint = "";
          try { previousFingerprint = String((await openMetadata(manifest.metadata, key, libraryId, manifest.id)).__contentFingerprint ?? ""); }
          catch { throw new Error("This media uses a different passphrase. Enter the original passphrase to resume safely."); }
          if (previousFingerprint !== fingerprint) manifest = null;
        }
      }
      if (!manifest || manifest.sizeBytes !== item.sizeBytes || manifest.sourceId !== item.sourceId || manifest.chunks !== chunks) {
        const salt = crypto.getRandomValues(new Uint8Array(16));
        key = await deriveKey(passphrase, salt);
        manifest = { id: item.id, kind: item.kind, sourceId: item.sourceId, songId: item.songId, name: item.name, mimeType: item.mimeType || "audio/webm", sizeBytes: item.sizeBytes, chunks, salt: encodeBase64Url(salt), metadata: await sealMetadata(item.details, fingerprint, key, libraryId, item.id), updatedAt: new Date().toISOString() };
        await request(`/${item.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(manifest) });
        uploaded = new Set();
      }
      key ??= await deriveKey(passphrase, decodeBase64Url(manifest.salt));
      if (uploaded.size) {
        const firstPresent = Math.min(...uploaded);
        const response = await request(`/${item.id}/chunks/${firstPresent}`);
        const payload = new Uint8Array(await response.arrayBuffer());
        try { await crypto.subtle.decrypt({ name: "AES-GCM", iv: payload.slice(0, 12), additionalData: new TextEncoder().encode(`${libraryId}:${item.id}:${firstPresent}:1`) }, key, payload.slice(12)); }
        catch { throw new Error("This media was encrypted with a different passphrase. Enter the original passphrase to resume safely."); }
      }
      for (let index = 0; index < chunks; index += 1) {
        if (uploaded.has(index)) continue;
        const plaintext = await item.blob.slice(index * CHUNK_BYTES, Math.min(item.sizeBytes, (index + 1) * CHUNK_BYTES)).arrayBuffer();
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const aad = new TextEncoder().encode(`${libraryId}:${item.id}:${index}:1`);
        const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, key, plaintext));
        const payload = new Uint8Array(iv.length + ciphertext.length); payload.set(iv); payload.set(ciphertext, iv.length);
        await request(`/${item.id}/chunks/${index}`, { method: "PUT", headers: { "Content-Type": "application/octet-stream" }, body: payload });
        setStatus(`Uploading ${item.name} · ${index + 1} of ${chunks} encrypted chunks…`);
      }
      setStatus(`${item.name} synced with end-to-end encryption. Upload progress is resumable.`);
      onMessage(`Encrypted media synced: ${item.name}.`);
      await refreshRemote();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not upload encrypted media."); }
    finally { setBusyId(""); }
  }

  async function download(manifest: MediaManifest) {
    if (passphrase.length < 12) { setStatus("Enter the same media passphrase used to encrypt this item."); return; }
    setBusyId(manifest.id);
    try {
      const key = await deriveKey(passphrase, decodeBase64Url(manifest.salt));
      const decrypted: BlobPart[] = [];
      for (let index = 0; index < manifest.chunks; index += 1) {
        const response = await request(`/${manifest.id}/chunks/${index}`);
        const payload = new Uint8Array(await response.arrayBuffer());
        if (payload.length < 29) throw new Error(`Encrypted chunk ${index + 1} is incomplete.`);
        const iv = payload.slice(0, 12); const ciphertext = payload.slice(12);
        const aad = new TextEncoder().encode(`${libraryId}:${manifest.id}:${index}:1`);
        const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad }, key, ciphertext);
        decrypted.push(plaintext);
        setStatus(`Downloading ${manifest.name} · ${index + 1} of ${manifest.chunks} encrypted chunks…`);
      }
      const blob = new Blob(decrypted, { type: manifest.mimeType });
      const details = await openMetadata(manifest.metadata, key, libraryId, manifest.id);
      if (manifest.kind === "backing-track") {
        await saveRecording(`backing-track:${manifest.sourceId}`, blob);
        const track = details.track as SongBackingTrack | undefined;
        if (track) onRestoreBacking(track);
      } else {
        const take = details.take as Omit<BuilderTake, "blob"> | undefined;
        if (!take) throw new Error("This practice take is missing its restore metadata.");
        await saveBuilderTake({ ...take, blob });
      }
      setStatus(`${manifest.name} restored on this device.`);
      onMessage(`Downloaded and decrypted ${manifest.name}.`);
      await refreshRemote();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not decrypt this media item. Check the passphrase."); }
    finally { setBusyId(""); }
  }

  async function removeRemote(manifest: MediaManifest) {
    if (!writable || !window.confirm(`Delete the encrypted cloud copy of “${manifest.name}”? Local copies are not affected.`)) return;
    setBusyId(manifest.id);
    try {
      await request(`/${manifest.id}`, { method: "DELETE" });
      setStatus(`Removed ${manifest.name} from the shared media storage.`);
      await refreshRemote();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not remove the encrypted media item."); }
    finally { setBusyId(""); }
  }

  const remoteForSong = remoteMedia.filter((item) => item.songId === songId);
  const localById = new Map(localMedia.map((item) => [item.id, item]));
  const usedBytes = remoteMedia.reduce((sum, item) => sum + item.sizeBytes, 0);
  return <details className="builder-media-sync" onToggle={(event) => { if (event.currentTarget.open) void refreshRemote(); }}>
    <summary>Encrypted media sync · {remoteForSong.length} remote</summary>
    <p>Sync local backing tracks and practice takes across devices. Audio is encrypted in this browser with your passphrase before upload; the server stores encrypted chunks and basic filename/size metadata. The passphrase is never saved or sent. Use the same passphrase on each device.</p>
    <div className="song-builder-fields"><label>Media passphrase<input type="password" minLength={12} maxLength={256} autoComplete="new-password" value={passphrase} onChange={(event) => setPassphrase(event.target.value)} placeholder="At least 12 characters" /></label><button className="btn" type="button" disabled={Boolean(busyId)} onClick={() => void refreshRemote()}>Refresh media list</button><span className="song-builder-muted">Library quota: {quotaBytes ? `${formatSize(usedBytes)} used of ${formatSize(quotaBytes)}` : "shown after refresh"} · per-file limit 250 MB</span></div>
    <h3>On this device · {localMedia.length}</h3>
    {localMedia.length ? <ul className="builder-media-list">{localMedia.map((item) => { const synced = remoteForSong.some((remote) => remote.id === item.id && remote.sizeBytes === item.sizeBytes && remote.complete); const remote = remoteForSong.find((entry) => entry.id === item.id); return <li key={item.id}><span><strong>{item.name}</strong><small>{item.kind === "backing-track" ? "Backing track" : "Practice take"} · {formatSize(item.sizeBytes)} {synced ? "· synced" : remote && remote.uploadedChunks ? `· upload ${remote.uploadedChunks}/${remote.chunks} chunks` : "· local only"}</small></span><button className="btn" type="button" disabled={!writable || Boolean(busyId) || !accessToken} onClick={() => void upload(item)}>{busyId === item.id ? "Syncing…" : synced ? "Sync changes" : remote ? "Resume upload" : "Encrypt and upload"}</button></li>; })}</ul> : <p>No local backing tracks or practice takes for this song.</p>}
    <h3>Available to restore · {remoteForSong.length}</h3>
    {remoteForSong.length ? <ul className="builder-media-list">{remoteForSong.map((item) => { const local = localById.get(item.id); const current = local?.sizeBytes === item.sizeBytes; return <li key={item.id}><span><strong>{item.name}</strong><small>{item.kind === "backing-track" ? "Backing track" : "Practice take"} · {formatSize(item.sizeBytes)} · {item.complete ? "complete" : `incomplete · ${item.uploadedChunks ?? 0}/${item.chunks} chunks`} · updated {new Date(item.updatedAt).toLocaleDateString()}</small></span><div className="builder-inline-actions"><button className="btn" type="button" disabled={Boolean(busyId) || !accessToken || current || !item.complete} onClick={() => void download(item)}>{busyId === item.id ? "Decrypting…" : current ? "Available here" : item.complete ? "Decrypt and download" : "Waiting for upload"}</button>{writable ? <button className="text-button" type="button" disabled={Boolean(busyId)} onClick={() => void removeRemote(item)}>Remove cloud copy</button> : null}</div></li>; })}</ul> : <p>No media items have been uploaded for this song.</p>}
    <p className="song-builder-muted" role="status" aria-live="polite">{status}</p>
  </details>;
}
