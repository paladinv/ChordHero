"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PRACTICE_STORAGE_KEY, readPracticePlatformState, writePracticePlatformState } from "../lib/practicePlatform";
import { createRightHandBackup, mergeRightHandBackup, parseRightHandBackup, RIGHT_HAND_BACKUP_LIMIT, RIGHT_HAND_RESTORE_FLAG, type RightHandBackup } from "../lib/rightHandBackup";
import { decryptRightHandBackup, encryptRightHandBackup, isEncryptedRightHandBackup } from "../lib/rightHandBackupCrypto";
import { createRightHandCloudSyncClient, decryptRightHandCloudBackup, encryptRightHandCloudBackup, isRightHandCloudConflict, readRightHandCloudLocation, RIGHT_HAND_CLOUD_LOCATION_KEY, validateRightHandCloudSyncConfig, writeRightHandCloudLocation, type RightHandCloudEnvelope } from "../lib/rightHandCloudSync";
import { rightHandAutoSyncDecision, rightHandBackupFingerprint } from "../lib/rightHandAutoSync";

export default function RightHandBackupTools() {
  const [preview, setPreview] = useState<RightHandBackup | null>(null);
  const [applyPreferences, setApplyPreferences] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [encrypted, setEncrypted] = useState(false);
  const [password, setPassword] = useState("");
  const [cloudOptIn, setCloudOptIn] = useState(false);
  const [cloudURL, setCloudURL] = useState("");
  const [cloudLibraryID, setCloudLibraryID] = useState("");
  const [cloudAccountID, setCloudAccountID] = useState("");
  const [cloudToken, setCloudToken] = useState("");
  const [cloudPassphrase, setCloudPassphrase] = useState("");
  const [rememberCloudLocation, setRememberCloudLocation] = useState(false);
  const [cloudLocationLoaded, setCloudLocationLoaded] = useState(false);
  const [cloudRevision, setCloudRevision] = useState<number | null>(null);
  const [cloudPreview, setCloudPreview] = useState(false);
  const [autoSync, setAutoSync] = useState(false);
  const [autoSyncReady, setAutoSyncReady] = useState(false);
  const [autoSyncMessage, setAutoSyncMessage] = useState("Auto-sync is off.");
  const lastSyncedSnapshotRef = useRef("");
  const approvedSyncScopeRef = useRef("");
  useEffect(() => {
    const saved = readRightHandCloudLocation(localStorage);
    if (saved) { setCloudURL(saved.serviceURL); setCloudLibraryID(saved.libraryID); setCloudAccountID(saved.accountID); setRememberCloudLocation(true); }
    setCloudLocationLoaded(true);
  }, []);
  useEffect(() => {
    if (!cloudLocationLoaded) return;
    try {
      if (rememberCloudLocation && cloudURL.trim() && cloudLibraryID.trim() && cloudAccountID.trim()) writeRightHandCloudLocation(localStorage, { serviceURL: cloudURL, libraryID: cloudLibraryID, accountID: cloudAccountID });
      else localStorage.removeItem(RIGHT_HAND_CLOUD_LOCATION_KEY);
    } catch { try { localStorage.removeItem(RIGHT_HAND_CLOUD_LOCATION_KEY); } catch { /* The credentials and passphrase are never persisted here. */ } }
  }, [cloudAccountID, cloudLibraryID, cloudLocationLoaded, cloudURL, rememberCloudLocation]);
  const exportBackup = async () => {
    try {
      const snapshot = createRightHandBackup(localStorage, readPracticePlatformState());
      const plaintext = JSON.stringify(snapshot, null, 2);
      if (encrypted && password.length < 8) throw new Error("Use a backup password of at least 8 characters.");
      const json = encrypted ? await encryptRightHandBackup(plaintext, password) : plaintext;
      if (new TextEncoder().encode(json).byteLength > RIGHT_HAND_BACKUP_LIMIT) throw new Error("Practice backup is larger than 1 MB.");
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "chord-hero-right-hand-backup.json"; anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`${encrypted ? "Encrypted " : ""}backup exported. It contains practice summaries and preferences, with no recording audio or recording IDs.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create a backup."); }
  };
  const choose = async (file?: File) => {
    setPreview(null); setCloudPreview(false); setMessage("");
    if (!file || file.size > RIGHT_HAND_BACKUP_LIMIT) { setMessage("Choose a Right Hand JSON backup no larger than 1 MB."); return; }
    setBusy(true);
    try {
      const contents = await file.text();
      const json = isEncryptedRightHandBackup(contents) ? await decryptRightHandBackup(contents, password) : contents;
      setPreview(parseRightHandBackup(json));
    }
    catch (error) { setMessage(error instanceof Error ? error.message : "Backup could not be read."); }
    finally { setBusy(false); }
  };
  const cloudConfig = useCallback(() => {
    if (!cloudOptIn) throw new Error("Enable encrypted cloud sync only after reviewing its scope.");
    return validateRightHandCloudSyncConfig({ serviceURL: cloudURL, libraryID: cloudLibraryID, accountID: cloudAccountID, accessToken: cloudToken, passphrase: cloudPassphrase });
  }, [cloudAccountID, cloudLibraryID, cloudOptIn, cloudPassphrase, cloudToken, cloudURL]);
  const syncScope = useCallback(() => `${cloudURL.trim()}|${cloudLibraryID.trim()}|${cloudAccountID.trim()}`, [cloudAccountID, cloudLibraryID, cloudURL]);
  const previewCloudEnvelope = useCallback(async (envelope: RightHandCloudEnvelope, passphrase: string) => {
    const json = await decryptRightHandCloudBackup(envelope.state, passphrase);
    const next = parseRightHandBackup(json);
    setPreview(next); setCloudPreview(true); setCloudRevision(envelope.revision);
  }, []);
  const pullCloud = async () => {
    setAutoSync(false);
    setBusy(true); setMessage(""); setPreview(null); setCloudPreview(false);
    try {
      const config = cloudConfig(); const envelope = await createRightHandCloudSyncClient(config).pull();
      await previewCloudEnvelope(envelope, config.passphrase);
      setMessage(`Encrypted cloud backup from revision ${envelope.revision} is ready for review. Confirm merge below; nothing was applied.`);
    } catch (error) {
      setCloudPreview(false); setMessage(error instanceof Error ? `Cloud pull failed: ${error.message}. Manual backup remains available.` : "Cloud pull failed. Manual backup remains available.");
    } finally { setBusy(false); }
  };
  const pushCloud = async () => {
    setAutoSync(false);
    setBusy(true); setMessage("");
    try {
      const config = cloudConfig(); const backup = createRightHandBackup(localStorage, readPracticePlatformState());
      const client = createRightHandCloudSyncClient(config);
      const state = await encryptRightHandCloudBackup(backup, config.passphrase);
      const envelope = await client.push(state, cloudRevision ?? 0);
      setCloudRevision(envelope.revision); setCloudPreview(false);
      lastSyncedSnapshotRef.current = rightHandBackupFingerprint(backup); approvedSyncScopeRef.current = syncScope(); setAutoSyncReady(true);
      setMessage(`Encrypted backup pushed as revision ${envelope.revision}. Audio, recording IDs and microphone calibration were not included.`);
    } catch (error) {
      if (isRightHandCloudConflict(error)) {
        try {
          const config = cloudConfig();
          // Refresh after a 409 before asking the learner to review/merge/retry.
          const latest = await createRightHandCloudSyncClient(config).pull();
          await previewCloudEnvelope(latest, config.passphrase);
        } catch {
          try { const config = cloudConfig(); await previewCloudEnvelope(error.conflict, config.passphrase); } catch { setCloudPreview(false); }
        }
        setMessage("Cloud changed since your last review. The newer backup is previewed below; merge it explicitly, then retry your push.");
      } else setMessage(error instanceof Error ? `Cloud push failed: ${error.message}. Manual backup remains available.` : "Cloud push failed. Manual backup remains available.");
    } finally { setBusy(false); }
  };
  const applyRestoreChanges = (changes: ReturnType<typeof mergeRightHandBackup>) => {
    const previous = new Map<string, string | null>();
    try {
      for (const key of [...Object.keys(changes.storage), PRACTICE_STORAGE_KEY]) previous.set(key, localStorage.getItem(key));
      // Stop the mounted studio's pagehide persistence from replacing imported values.
      sessionStorage.setItem(RIGHT_HAND_RESTORE_FLAG, "1");
      window.dispatchEvent(new CustomEvent("chord-hero:right-hand-quick-control", { detail: { action: "cancel" } }));
      for (const [key, value] of Object.entries(changes.storage)) localStorage.setItem(key, value);
      writePracticePlatformState(changes.state);
      const url = new URL(location.href); url.searchParams.delete("exercise");
      location.replace(`${url.pathname}${url.search}`);
    } catch (error) {
      for (const [key, value] of previous) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* The error below remains visible if storage is unavailable. */ } }
      try { sessionStorage.removeItem(RIGHT_HAND_RESTORE_FLAG); } catch { /* Optional session guard. */ }
      setMessage(error instanceof Error ? `Import was not applied: ${error.message}` : "Import was not applied. Check available browser storage.");
    }
  };
  const restore = () => {
    if (!preview) return;
    const state = readPracticePlatformState();
    applyRestoreChanges(mergeRightHandBackup(preview, createRightHandBackup(localStorage, state), state, applyPreferences));
  };
  const confirmCloudMerge = async () => {
    if (!preview || cloudRevision === null) return;
    setAutoSync(false);
    setBusy(true); setMessage("");
    try {
      const config = cloudConfig();
      const state = readPracticePlatformState();
      const local = createRightHandBackup(localStorage, state);
      const changes = mergeRightHandBackup(preview, local, state, applyPreferences);
      const pendingStorage = { getItem: (key: string) => changes.storage[key] ?? localStorage.getItem(key) };
      const merged = createRightHandBackup(pendingStorage, changes.state);
      const client = createRightHandCloudSyncClient(config);
      const pushed = await client.push(await encryptRightHandCloudBackup(merged, config.passphrase), cloudRevision);
      setCloudRevision(pushed.revision);
      lastSyncedSnapshotRef.current = rightHandBackupFingerprint(merged); approvedSyncScopeRef.current = syncScope(); setAutoSyncReady(true);
      // Only write the merged local state after the reviewed cloud revision accepts it.
      applyRestoreChanges(changes);
    } catch (error) {
      if (isRightHandCloudConflict(error)) {
        try {
          const config = cloudConfig();
          const latest = await createRightHandCloudSyncClient(config).pull();
          await previewCloudEnvelope(latest, config.passphrase);
        } catch { setCloudPreview(false); }
        setMessage("Cloud changed before merge. Nothing was applied locally; review the refreshed backup and try again.");
      } else setMessage(error instanceof Error ? `Cloud merge was not applied: ${error.message}` : "Cloud merge was not applied.");
    } finally { setBusy(false); }
  };
  useEffect(() => {
    const scope = syncScope();
    if (!autoSync) return;
    if (!cloudOptIn || !autoSyncReady || cloudRevision === null || cloudPreview || busy || approvedSyncScopeRef.current !== scope) {
      setAutoSync(false);
      setAutoSyncMessage("Auto-sync paused: opt in, review or push a cloud revision, and keep the same cloud library selected.");
      return;
    }
    let stopped = false;
    let running = false;
    const syncOnce = async () => {
      if (stopped || running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const config = cloudConfig();
        const client = createRightHandCloudSyncClient(config);
        const remote = await client.pull();
        if (stopped) return;
        const backup = createRightHandBackup(localStorage, readPracticePlatformState());
        const fingerprint = rightHandBackupFingerprint(backup);
        const decision = rightHandAutoSyncDecision(remote.revision, cloudRevision, fingerprint !== lastSyncedSnapshotRef.current);
        if (decision === "review") {
          await previewCloudEnvelope(remote, config.passphrase);
          if (!stopped) { setAutoSync(false); setAutoSyncMessage("A newer cloud revision needs your review; nothing was merged automatically."); }
          return;
        }
        if (decision === "idle") { setAutoSyncMessage(`Auto-sync on · revision ${remote.revision} is up to date.`); return; }
        if (stopped) return;
        const pushed = await client.push(await encryptRightHandCloudBackup(backup, config.passphrase), cloudRevision);
        if (stopped) return;
        lastSyncedSnapshotRef.current = fingerprint;
        setCloudRevision(pushed.revision);
        setAutoSyncMessage(`Auto-synced encrypted revision ${pushed.revision}.`);
      } catch (error) {
        if (stopped) return;
        if (isRightHandCloudConflict(error)) {
          try {
            const config = cloudConfig();
            const latest = await createRightHandCloudSyncClient(config).pull();
            await previewCloudEnvelope(latest, config.passphrase);
          } catch { /* Keep the local data and stop background writes on any conflict. */ }
          setAutoSyncMessage("Cloud changed during sync. Auto-sync stopped; review the newer revision before merging.");
        } else setAutoSyncMessage(`Auto-sync stopped: ${error instanceof Error ? error.message : "cloud request failed"}. Local practice remains unchanged.`);
        setAutoSync(false);
      } finally { running = false; }
    };
    setAutoSyncMessage("Auto-sync on while this page is open and visible; checking every 30 seconds.");
    const timer = window.setInterval(() => { void syncOnce(); }, 30_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [autoSync, autoSyncReady, busy, cloudAccountID, cloudConfig, cloudLibraryID, cloudOptIn, cloudPassphrase, cloudRevision, cloudToken, cloudURL, cloudPreview, previewCloudEnvelope, syncScope]);
  return <section className="learning-card right-hand-backup">
    <h3>Move your practice to another device</h3>
    <p>Export a local JSON backup of Right Hand progress, playlists, notes, custom routines, and practice history. This is a manual device-to-device transfer, not account or cloud sync. Audio, recording IDs, microphone calibration and teacher identity labels are excluded. Imported scores are summaries and cannot establish recorded mastery.</p>
    <div className="learning-actions">
      <label><input type="checkbox" checked={encrypted} onChange={(event) => setEncrypted(event.target.checked)} /> Encrypt this manual backup with a password</label>
      <label>Backup password (kept in memory only)<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Needed for encrypted export or import" /></label>
      <small>For an encrypted file, enter the same password before choosing it. Plaintext v1 backups remain compatible.</small>
      <button type="button" onClick={() => void exportBackup()}>Export practice backup</button>
      <label>Preview backup to import<input type="file" accept="application/json,.json" disabled={busy} onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} /></label>
    </div>
    <details className="right-hand-cloud-sync">
      <summary>Optional encrypted cloud backup</summary>
      <p>Explicit opt-in only. The authenticated revisioned sync API receives one client-encrypted portable backup: progress, playlists, notes, routines, summaries and preferences. Audio, recording IDs and microphone calibration never leave this device. Credentials and passphrase stay in this component&apos;s memory and are not saved.</p>
      <label><input type="checkbox" checked={cloudOptIn} onChange={(event) => setCloudOptIn(event.target.checked)} /> Enable encrypted cloud sync</label>
      <label>Service URL<input inputMode="url" type="url" value={cloudURL} onChange={(event) => setCloudURL(event.target.value)} placeholder="https://sync.example.test" /></label>
      <label>Library ID<input value={cloudLibraryID} onChange={(event) => setCloudLibraryID(event.target.value)} placeholder="my-practice" /></label>
      <label>Account ID<input value={cloudAccountID} onChange={(event) => setCloudAccountID(event.target.value)} placeholder="learner-1" /></label>
      <label>Access token (memory only)<input type="password" autoComplete="off" value={cloudToken} onChange={(event) => setCloudToken(event.target.value)} /></label>
      <label>Backup passphrase (memory only)<input type="password" autoComplete="new-password" value={cloudPassphrase} onChange={(event) => setCloudPassphrase(event.target.value)} /></label>
      <small>Use HTTPS for hosted services; HTTP is allowed only for localhost development. A push uses the last reviewed revision and never overwrites a concurrent update.</small>
      <div className="learning-actions"><button type="button" disabled={busy} onClick={() => void pullCloud()}>Pull & preview cloud backup</button><button type="button" disabled={busy || cloudPreview} onClick={() => void pushCloud()}>{cloudPreview ? "Review cloud merge below first" : "Push encrypted local backup"}</button></div>
      {cloudRevision !== null ? <small>Reviewed cloud revision: {cloudRevision}{cloudPreview ? " · preview pending confirmation" : ""}</small> : null}
      <label className="check-card"><input type="checkbox" checked={autoSync} disabled={!cloudOptIn || !autoSyncReady || cloudRevision === null || cloudPreview || busy || approvedSyncScopeRef.current !== syncScope()} onChange={(event) => setAutoSync(event.target.checked)} /> Sync changes automatically while this page is open<small>Checks every 30 seconds while visible. Requires a reviewed/pushed revision and the same library. It uploads only encrypted summaries; a newer remote revision pauses sync for your review. Credentials remain in memory and are never stored.</small></label>
      <p role="status">{autoSyncMessage}</p>
    </details>
    <details className="right-hand-cloud-sync"><summary>Remember cloud connection details</summary><label><input type="checkbox" checked={rememberCloudLocation} onChange={(event) => setRememberCloudLocation(event.target.checked)} /> Keep only the service URL, library ID, and account ID on this device</label><p>This is not an app sign-in. Access tokens and the backup passphrase are never stored and must be entered again after reopening.</p></details>
    {preview ? <div className="backup-preview"><strong>{cloudPreview ? "Review cloud backup before merge" : "Review before import"}</strong><p>Exported {new Date(preview.exportedAt).toLocaleString()} · {Object.keys(preview.progress).length} drills · {preview.history.length} history entries · {preview.library.playlists.length} playlists · {preview.routines.length} routines.</p><p>Existing history is deduplicated by practice-event ID, cumulative progress uses the higher saved totals, and existing playlists/notes win matching IDs. Chord and song records are preserved. The studio reloads after import and never starts audio.</p><label><input type="checkbox" checked={applyPreferences} onChange={(event) => setApplyPreferences(event.target.checked)} /> Apply saved Right Hand preferences and selected drill</label><div className="learning-actions"><button type="button" disabled={busy} onClick={cloudPreview ? () => void confirmCloudMerge() : restore}>{cloudPreview ? "Confirm cloud merge, push & reload" : "Confirm merge & reload studio"}</button><button type="button" onClick={() => { setPreview(null); setCloudPreview(false); }}>Cancel import</button></div></div> : null}
    <p role="status">{busy ? "Reading backup…" : message}</p>
  </section>;
}
