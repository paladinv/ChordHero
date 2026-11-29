"use client";

import { useEffect, useRef, useState } from "react";
import { createSongSyncClient, type SongSyncPresence } from "@/lib/songSyncClient";
import { migrateSongLibraryState, type SongLibraryState } from "@/lib/songLibrary";
import { applySongBuilderConflictChoice, describeSongBuilderConflict, mergeCollaborativeSongLibraries, type SongBuilderMergeConflict } from "@/lib/songBuilderCollaboration";
import { estimateClockCalibration, sharedClockElapsed, type SharedRehearsalClock } from "@/lib/songLibraryRehearsalClock";
import SongBuilderMediaSync from "./SongBuilderMediaSync";

type Props = { library: SongLibraryState; location: { songId: string; songTitle: string; sectionTitle: string; measure: number; trackName?: string; beat?: number; selection?: string }; onApply: (state: SongLibraryState) => void; onMessage: (message: string) => void; transport?: { songId: string; songTitle: string; bpm: number; meter: string; scope: string; tempoScale: number; loop: boolean; onClock: (clock: SharedRehearsalClock, elapsedSeconds: number, startInSeconds: number) => void } };
type SyncConflict = { accountId: string; revision: number; updatedAt: string; state: SongLibraryState; permissions?: Record<string, "viewer" | "editor">; accessRole?: "owner" | "editor" | "viewer" };
const STORAGE_KEY = "chord-builder-sync-settings";
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}
function appendConflicts(current: SongBuilderMergeConflict[], incoming: SongBuilderMergeConflict[]) {
  const byId = new Map(current.map((item) => [item.id, item]));
  incoming.forEach((item) => byId.set(item.id, item));
  return [...byId.values()].slice(-200);
}

export default function SongBuilderSync({ library, location, onApply, onMessage, transport }: Props) {
  const [url, setUrl] = useState("");
  const [libraryId, setLibraryId] = useState("chord-hero-songs");
  const [accountId, setAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [memberAccountId, setMemberAccountId] = useState("");
  const [memberRole, setMemberRole] = useState<"viewer" | "editor">("editor");
  const [permissions, setPermissions] = useState<Record<string, "viewer" | "editor">>({});
  const [accessRole, setAccessRole] = useState<"owner" | "editor" | "viewer" | "">("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [activeMembers, setActiveMembers] = useState<SongSyncPresence[]>([]);
  const [sharedClock, setSharedClock] = useState<SharedRehearsalClock | null>(null);
  const [clockNow, setClockNow] = useState(Date.now());
  const [clockCalibrationMs, setClockCalibrationMs] = useState(0);
  const [status, setStatus] = useState("Cloud sync is off until you configure a server.");
  const [mergeConflicts, setMergeConflicts] = useState<SongBuilderMergeConflict[]>([]);
  const revisionRef = useRef(0);
  const baseLibraryRef = useRef<SongLibraryState | null>(null);
  const syncIdentityRef = useRef("");
  const libraryRef = useRef(library);
  const onApplyRef = useRef(onApply);
  const lastRemoteSignature = useRef("");
  const presenceClient = useRef<ReturnType<typeof createSongSyncClient> | null>(null);
  const sessionId = useRef("");
  const locationRef = useRef(location);
  const transportRef = useRef(transport);
  const activeClockRef = useRef<SharedRehearsalClock | null>(null);
  const latestClockRef = useRef<SharedRehearsalClock | null>(null);
  const seenClockRef = useRef("");
  const clockCalibrationRef = useRef(0);
  locationRef.current = location;
  transportRef.current = transport;
  libraryRef.current = library;
  onApplyRef.current = onApply;
  const currentSignature = stable(migrateSongLibraryState(library));
  const syncIdentity = `${url.trim().replace(/\/$/, "")}:${libraryId.trim()}:${accountId.trim()}`;

  useEffect(() => {
    if (syncIdentityRef.current && syncIdentityRef.current !== syncIdentity) {
      baseLibraryRef.current = null;
      revisionRef.current = 0;
      lastRemoteSignature.current = "";
      setMergeConflicts([]);
    }
    syncIdentityRef.current = syncIdentity;
  }, [syncIdentity]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as { url?: string; libraryId?: string; accountId?: string } | null;
      if (saved) { setUrl(saved.url ?? ""); setLibraryId(saved.libraryId ?? "chord-hero-songs"); setAccountId(saved.accountId ?? ""); setStatus("Saved sync settings are ready. Nothing uploads until you press Sync now."); }
    } catch { /* ignore a malformed optional sync preference */ }
  }, []);

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => setClockNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [live]);

  async function calibrateServerClock() {
    const normalizedUrl = url.trim().replace(/\/$/, "");
    const id = libraryId.trim();
    const account = accountId.trim();
    const samples: Array<{ sentAt: number; receivedAt: number; serverTime: number }> = [];
    for (let index = 0; index < 3; index += 1) {
      const sentAt = Date.now();
      const response = await fetch(`${normalizedUrl}/sync/${encodeURIComponent(id)}/time`, { headers: { authorization: `Bearer ${accessToken}`, "x-account-id": account }, cache: "no-store" });
      const receivedAt = Date.now();
      if (!response.ok) throw new Error(`Shared transport clock calibration failed (${response.status}).`);
      const result = await response.json() as { serverTimeMs?: number };
      if (!Number.isFinite(result.serverTimeMs)) throw new Error("The sync service returned an invalid clock sample.");
      samples.push({ sentAt, receivedAt, serverTime: result.serverTimeMs! });
    }
    const calibration = estimateClockCalibration(samples);
    if (!calibration) throw new Error("The sync service did not return usable clock samples.");
    clockCalibrationRef.current = calibration.offsetMs;
    setClockCalibrationMs(calibration.uncertaintyMs);
    return calibration;
  }

  function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ url: url.trim(), libraryId: libraryId.trim(), accountId: accountId.trim() })); }
    catch { setStatus("Sync settings could not be saved in this browser."); }
  }

  async function syncNow(): Promise<boolean> {
    const normalizedUrl = url.trim().replace(/\/$/, "");
    const id = libraryId.trim();
    const account = accountId.trim();
    if (!normalizedUrl || !id || !account || !accessToken) { setStatus("Enter a sync URL, shared library ID, account ID, and account access token."); return false; }
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(id) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(account)) { setStatus("Use account and library IDs with letters, numbers, dots, underscores, or hyphens."); return false; }
    try {
      const parsed = new URL(normalizedUrl);
      if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Enter a server URL without credentials, query parameters, or a fragment.");
      if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") throw new Error("Use HTTPS for remote sync servers. HTTP is allowed only on localhost.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Enter a valid sync URL."); return false; }
    saveSettings();
    setBusy(true);
    setStatus("Connecting to the configured sync server…");
    const client = createSongSyncClient(normalizedUrl, id, account, accessToken);
    try {
      let remote: SyncConflict;
      try { remote = await client.pull(); }
      catch (error) {
        if (error instanceof Error && error.message.includes("404")) {
          const created = await client.push(library, 0);
          setPermissions(created.permissions ?? {});
          setAccessRole(created.accessRole ?? "owner");
          revisionRef.current = created.revision;
          baseLibraryRef.current = migrateSongLibraryState(created.state);
          lastRemoteSignature.current = stable(migrateSongLibraryState(created.state));
          onApply(migrateSongLibraryState(created.state));
          setStatus(`Created the shared library and uploaded ${created.state.songs.length} songs.`);
          return true;
        }
        throw error;
      }
      const pulledState = migrateSongLibraryState(remote.state);
      const reconciliation = mergeCollaborativeSongLibraries(baseLibraryRef.current, library, pulledState);
      let merged = reconciliation.value;
      setMergeConflicts(reconciliation.conflicts);
      setPermissions(remote.permissions ?? {});
      setAccessRole(remote.accessRole ?? "");
      if (remote.accessRole === "viewer") {
        const readOnlyState = migrateSongLibraryState(remote.state);
        setMergeConflicts([]);
        onApplyRef.current(readOnlyState);
        baseLibraryRef.current = readOnlyState;
        revisionRef.current = remote.revision;
        lastRemoteSignature.current = stable(readOnlyState);
        setStatus(`Loaded ${readOnlyState.songs.length} shared songs with view-only access · revision ${remote.revision}.`);
        return true;
      }
      if (stable(migrateSongLibraryState(merged)) !== stable(migrateSongLibraryState(remote.state))) {
        try { remote = await client.push(merged, remote.revision); }
        catch (error) {
          const conflict = (error as Error & { conflict?: SyncConflict }).conflict;
          if (!conflict) throw error;
          const retry = mergeCollaborativeSongLibraries(baseLibraryRef.current, merged, migrateSongLibraryState(conflict.state));
          merged = retry.value;
          setMergeConflicts((current) => appendConflicts(current, retry.conflicts));
          remote = await client.push(merged, conflict.revision);
        }
        merged = migrateSongLibraryState(remote.state);
      } else merged = migrateSongLibraryState(remote.state);
      onApplyRef.current(merged);
      baseLibraryRef.current = migrateSongLibraryState(remote.state);
      revisionRef.current = remote.revision;
      lastRemoteSignature.current = stable(merged);
      const direction = stable(migrateSongLibraryState(library)) === stable(merged) ? "Synced" : "Merged and synced";
      setStatus(`${direction} ${merged.songs.length} songs · server revision ${remote.revision} · ${new Date(remote.updatedAt).toLocaleString()}.`);
      onMessage("Song library sync completed.");
      return true;
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Sync failed. Check the server URL and account permission.");
      return false;
    } finally { setBusy(false); }
  }

  async function startLive() {
    const synchronized = await syncNow();
    if (synchronized) {
      setLive(true);
      try {
        const calibration = await calibrateServerClock();
        setStatus(`Live collaboration is on · shared playback clock calibrated ±${calibration.uncertaintyMs} ms.`);
      } catch {
        clockCalibrationRef.current = 0;
        setClockCalibrationMs(0);
        setStatus("Live collaboration is on. Shared transport will use the local clock because server calibration is unavailable.");
      }
    }
  }

  function deliverClock(clock: SharedRehearsalClock) {
    latestClockRef.current = clock;
    setSharedClock(clock);
    const target = transportRef.current;
    if (!target || clock.songId !== target.songId) return;
    const elapsedSeconds = sharedClockElapsed(clock, Date.now(), clockCalibrationRef.current) / 1000;
    const startInSeconds = clock.status === "running" && Number.isFinite(clock.startedAtServerMs)
      ? Math.max(0, (clock.startedAtServerMs! - (Date.now() + clockCalibrationRef.current)) / 1000)
      : 0;
    target.onClock(clock, elapsedSeconds, startInSeconds);
  }

  function publishClock(clock: SharedRehearsalClock) {
    activeClockRef.current = clock;
    latestClockRef.current = clock;
    seenClockRef.current = `${clock.runId}:${clock.updatedAt}`;
    deliverClock(clock);
    const client = presenceClient.current;
    const session = sessionId.current;
    if (client && session) void client.presence({ ...locationRef.current, sessionId: session, active: true, clock }).catch(() => setStatus("Could not send the shared transport command; check the sync connection."));
  }

  function startSharedTransport() {
    const target = transportRef.current;
    if (!target || !live || accessRole === "viewer") return;
    const current = latestClockRef.current;
    const resume = current?.songId === target.songId && current.status === "paused";
    const [numerator = "4", denominatorText = "4"] = target.meter.split("/");
    const beatsPerBar = Math.max(1, Math.min(16, Number(numerator) || 4));
    const denominator = Math.max(1, Number(denominatorText) || 4);
    const bpm = Math.max(40, Math.min(240, target.bpm * target.tempoScale));
    const countInMs = 60_000 / bpm * 4 / denominator * beatsPerBar;
    const now = Date.now() + clockCalibrationRef.current;
    const clock: SharedRehearsalClock = {
      runId: resume && current ? current.runId : globalThis.crypto?.randomUUID?.() ?? `shared-${Date.now()}`,
      status: "running", songTitle: target.songTitle, songId: target.songId,
      scope: target.scope, tempoScale: target.tempoScale, loop: target.loop,
      bpm, beatsPerBar, meter: target.meter,
      startedAtServerMs: now + countInMs,
      elapsedBeforeStartMs: resume && current ? sharedClockElapsed(current, Date.now(), clockCalibrationRef.current) : 0,
      updatedAt: new Date().toISOString(),
    };
    publishClock(clock);
  }

  function pauseSharedTransport() {
    const clock = latestClockRef.current;
    if (!clock || clock.status !== "running" || accessRole === "viewer") return;
    publishClock({ ...clock, status: "paused", startedAtServerMs: undefined, elapsedBeforeStartMs: sharedClockElapsed(clock, Date.now(), clockCalibrationRef.current), updatedAt: new Date().toISOString() });
  }

  function stopSharedTransport() {
    const target = transportRef.current;
    const clock = latestClockRef.current;
    if (!target || accessRole === "viewer") return;
    publishClock({ runId: clock?.songId === target.songId ? clock.runId : globalThis.crypto?.randomUUID?.() ?? `shared-${Date.now()}`, status: "stopped", songTitle: target.songTitle, songId: target.songId, scope: target.scope, tempoScale: target.tempoScale, loop: false, bpm: Math.max(40, Math.min(240, target.bpm)), beatsPerBar: 4, meter: target.meter, elapsedBeforeStartMs: 0, updatedAt: new Date().toISOString() });
  }

  useEffect(() => {
    if (!live) return;
    const normalizedUrl = url.trim().replace(/\/$/, "");
    const id = libraryId.trim();
    const account = accountId.trim();
    if (!normalizedUrl || !id || !account || !accessToken) return;
    const client = createSongSyncClient(normalizedUrl, id, account, accessToken);
    presenceClient.current = client;
    if (!sessionId.current) sessionId.current = globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const updatePresence = (active: boolean) => {
      let clock = activeClockRef.current ?? undefined;
      if (!active && clock?.status === "running") {
        clock = { ...clock, status: "paused", startedAtServerMs: undefined, elapsedBeforeStartMs: sharedClockElapsed(clock, Date.now(), clockCalibrationRef.current), updatedAt: new Date().toISOString() };
        activeClockRef.current = clock;
      }
      return client.presence({ ...locationRef.current, sessionId: sessionId.current, active, clock }).catch(() => undefined);
    };
    const unsubscribe = client.subscribe((envelope) => {
      if (envelope.revision < revisionRef.current || envelope.revision === revisionRef.current && envelope.accessRole === accessRole) return;
      const remote = migrateSongLibraryState(envelope.state);
      const reconciliation = envelope.accessRole === "viewer" ? { value: remote, conflicts: [] as SongBuilderMergeConflict[] } : mergeCollaborativeSongLibraries(baseLibraryRef.current, libraryRef.current, remote);
      const merged = reconciliation.value;
      if (reconciliation.conflicts.length) setMergeConflicts((current) => appendConflicts(current, reconciliation.conflicts));
      baseLibraryRef.current = remote;
      revisionRef.current = envelope.revision;
      lastRemoteSignature.current = stable(merged);
      setPermissions(envelope.permissions ?? {});
      setAccessRole(envelope.accessRole ?? "");
      onApplyRef.current(merged);
      setStatus(`Live update received · revision ${envelope.revision} · ${new Date(envelope.updatedAt).toLocaleTimeString()}.`);
    }, (presence) => {
      if (presence.clock?.songId && presence.sessionId !== sessionId.current) {
        const signature = `${presence.sessionId}:${presence.clock.runId}:${presence.clock.updatedAt}`;
        if (signature !== seenClockRef.current) {
          seenClockRef.current = signature;
          deliverClock(presence.clock);
        }
      }
      setActiveMembers((current) => {
        const others = current.filter((item) => item.sessionId !== presence.sessionId);
        return presence.active && presence.accountId !== accountId ? [...others, presence].slice(-32) : others;
      });
    });
    void updatePresence(true);
    const heartbeat = window.setInterval(() => void updatePresence(true), 15_000);
    const prunePresence = window.setInterval(() => setActiveMembers((current) => current.filter((item) => Date.now() - Date.parse(item.updatedAt ?? "") < 45_000)), 20_000);
    return () => { window.clearInterval(heartbeat); window.clearInterval(prunePresence); void updatePresence(false); presenceClient.current = null; setActiveMembers([]); unsubscribe(); };
  }, [live, url, libraryId, accountId, accessToken, accessRole]);

  useEffect(() => {
    if (!live || !sessionId.current) return;
    void presenceClient.current?.presence({ ...location, sessionId: sessionId.current, active: true, clock: activeClockRef.current ?? undefined }).catch(() => undefined);
  }, [live, location.songId, location.songTitle, location.sectionTitle, location.measure, location.trackName, location.beat, location.selection]);

  useEffect(() => {
    if (!live || accessRole === "viewer" || !revisionRef.current || currentSignature === lastRemoteSignature.current) return;
    const normalizedUrl = url.trim().replace(/\/$/, "");
    const id = libraryId.trim();
    const account = accountId.trim();
    if (!normalizedUrl || !id || !account || !accessToken) return;
    const timer = window.setTimeout(async () => {
      const client = createSongSyncClient(normalizedUrl, id, account, accessToken);
      try {
        let result: SyncConflict;
        try { result = await client.push(library, revisionRef.current); }
        catch (error) {
          const conflict = (error as Error & { conflict?: SyncConflict }).conflict;
          if (!conflict) throw error;
          const remoteState = migrateSongLibraryState(conflict.state);
          const reconciliation = mergeCollaborativeSongLibraries(baseLibraryRef.current, libraryRef.current, remoteState);
          setMergeConflicts((current) => appendConflicts(current, reconciliation.conflicts));
          result = await client.push(reconciliation.value, conflict.revision);
        }
        revisionRef.current = result.revision;
        const state = migrateSongLibraryState(result.state);
        lastRemoteSignature.current = stable(state);
        baseLibraryRef.current = state;
        onApplyRef.current(state);
        setStatus(`Live update sent · revision ${result.revision} · ${new Date(result.updatedAt).toLocaleTimeString()}.`);
      } catch (error) {
        setStatus(error instanceof Error ? `Live sync paused: ${error.message}` : "Live sync could not send this change.");
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [live, accessRole, currentSignature, library, url, libraryId, accountId, accessToken]);

  async function updateMemberAccess(memberID: string, role: "viewer" | "editor" | null) {
    const normalizedUrl = url.trim().replace(/\/$/, "");
    if (!normalizedUrl || !libraryId.trim() || !accountId.trim() || !accessToken) { setStatus("Sync the library with an authenticated owner account before managing access."); return; }
    setBusy(true);
    try {
      const client = createSongSyncClient(normalizedUrl, libraryId.trim(), accountId.trim(), accessToken);
      setPermissions(await client.setAccess(memberID, role));
      setStatus(role ? `${memberID} now has ${role} access.` : `${memberID} access was removed.`);
      setMemberAccountId("");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not update collaborator access."); }
    finally { setBusy(false); }
  }

  function restoreBackingTrack(track: SongLibraryState["backingTracks"][number]) {
    const current = migrateSongLibraryState(libraryRef.current);
    onApplyRef.current({ ...current, backingTracks: [...current.backingTracks.filter((item) => item.id !== track.id), track] });
  }

  function chooseConflict(conflict: SongBuilderMergeConflict, choice: "local" | "remote") {
    const resolved = applySongBuilderConflictChoice(libraryRef.current, conflict, choice);
    onApplyRef.current(resolved);
    setMergeConflicts((current) => current.filter((item) => item.id !== conflict.id));
    setStatus(`${choice === "local" ? "Kept your" : "Kept the synced"} value for ${describeSongBuilderConflict(conflict)}. The choice will sync automatically.`);
  }

  return <details className="builder-sync-panel">
    <summary>Optional cloud sync{accessRole ? ` · ${accessRole} access` : ""}</summary>
    <p>Sync sends the Song Library to your configured server. The server authenticates account IDs with access tokens from its private environment configuration. This token stays in memory on this page and is not saved to browser storage.</p>
    <div className="song-builder-fields">
      <label>Sync server URL<input type="url" inputMode="url" maxLength={400} value={url} onChange={(event) => { setUrl(event.target.value); setPermissions({}); }} placeholder="https://your-server.example" /></label>
      <label>Shared library ID<input maxLength={100} value={libraryId} onChange={(event) => { setLibraryId(event.target.value); setPermissions({}); setAccessRole(""); }} /></label>
      <label>Account ID<input maxLength={100} value={accountId} onChange={(event) => { setAccountId(event.target.value); setPermissions({}); setAccessRole(""); }} autoComplete="username" /></label>
      <label>Account access token<input type="password" maxLength={500} value={accessToken} onChange={(event) => setAccessToken(event.target.value)} autoComplete="off" /></label>
      <button className="btn primary" type="button" disabled={busy} onClick={() => void syncNow()}>{busy ? "Syncing…" : "Save settings and sync"}</button>
    </div>
    <details className="builder-sync-access"><summary>Collaborator access · {Object.keys(permissions).length}</summary><p>Only the library owner can grant access. Collaborator account IDs must also be configured on the sync server.</p>
      <div className="song-builder-fields"><label>Collaborator account ID<input maxLength={100} value={memberAccountId} onChange={(event) => setMemberAccountId(event.target.value)} autoComplete="off" /></label><label>Permission<select value={memberRole} onChange={(event) => setMemberRole(event.target.value as "viewer" | "editor")}><option value="editor">Can edit</option><option value="viewer">Can view</option></select></label><button className="btn" type="button" disabled={!memberAccountId.trim() || busy || accessRole === "viewer"} onClick={() => void updateMemberAccess(memberAccountId.trim(), memberRole)}>Grant access</button></div>
      {Object.entries(permissions).length ? <ul>{Object.entries(permissions).map(([member, role]) => <li key={member}><strong>{member}</strong> · {role}<button className="text-button" type="button" disabled={busy || accessRole === "viewer"} onClick={() => void updateMemberAccess(member, null)}>Remove access</button></li>)}</ul> : <p>No collaborators have access yet.</p>}
    </details>
    <div className="builder-inline-actions"><button className={`btn ${live ? "primary" : ""}`} type="button" disabled={busy} aria-pressed={live} onClick={() => live ? setLive(false) : void startLive()}>{live ? "Stop live collaboration" : "Start live collaboration"}</button><span className="song-builder-muted">Live mode shares this library with the configured sync server until you stop it or leave the page.</span></div>
    {live && transport ? <section className="builder-shared-transport" aria-label="Shared Song Builder transport"><div><strong>Rehearse this song together</strong><small>{sharedClock?.songId === transport.songId ? `${sharedClock.songTitle} · ${sharedClock.status} · ${Math.floor(sharedClockElapsed(sharedClock, clockNow, clockCalibrationRef.current) / 1000)} sec` : `${transport.songTitle} · ${transport.bpm} BPM · ${transport.meter}`} · local audio plays on each device</small></div><div className="builder-inline-actions"><button className="btn primary" type="button" disabled={busy || accessRole === "viewer"} onClick={startSharedTransport}>{sharedClock?.songId === transport.songId && sharedClock.status === "paused" ? "Resume together" : "Start together"}</button><button className="btn" type="button" disabled={sharedClock?.songId !== transport.songId || sharedClock.status !== "running" || accessRole === "viewer"} onClick={pauseSharedTransport}>Pause together</button><button className="btn" type="button" disabled={sharedClock?.songId !== transport.songId || sharedClock.status === "stopped" || accessRole === "viewer"} onClick={stopSharedTransport}>Stop together</button></div><small className="song-builder-muted">{clockCalibrationMs ? `Server clock uncertainty ±${clockCalibrationMs} ms.` : "Clock calibration is unavailable; participants use their local clock estimates."} Each collaborator renders the score locally, so audio device latency may differ.</small></section> : null}
    {live ? <div className="builder-sync-presence" aria-label="Active collaborators"><strong>Working here now · {activeMembers.length}</strong>{activeMembers.length ? <ul>{activeMembers.map((person) => <li key={person.sessionId}><span>{person.accountId}</span><small>{person.songTitle || "Song Builder"} · {person.sectionTitle || "arranging"}{person.measure ? ` · bar ${person.measure}` : ""}{person.trackName ? ` · ${person.trackName}` : ""}{person.beat ? ` · beat ${person.beat}` : ""}{person.selection ? ` · ${person.selection}` : ""}</small></li>)}</ul> : <span className="song-builder-muted">You are the only active collaborator right now.</span>}</div> : null}
    {mergeConflicts.length ? <section className="builder-sync-conflicts" aria-label="Concurrent edit review"><strong>Review simultaneous edits · {mergeConflicts.length}</strong><p>Independent changes were combined. These fields changed in both copies; the synced value is active until you choose which value to keep.</p><ul>{mergeConflicts.slice(0, 30).map((conflict) => <li key={conflict.id}><span><strong>{describeSongBuilderConflict(conflict)}</strong><small>Your value: {JSON.stringify(conflict.localValue) ?? "removed"} · Synced value: {JSON.stringify(conflict.remoteValue) ?? "removed"}</small></span><div className="builder-inline-actions"><button className="btn" type="button" onClick={() => chooseConflict(conflict, "local")}>Keep mine</button><button className="btn" type="button" onClick={() => chooseConflict(conflict, "remote")}>Keep synced</button></div></li>)}</ul>{mergeConflicts.length > 30 ? <p>Showing the first 30 conflicts. Resolve these before the next sync to review the rest.</p> : null}</section> : null}
    <p className="song-builder-muted" role="status" aria-live="polite">{status}</p>
    <SongBuilderMediaSync url={url} libraryId={libraryId} accountId={accountId} accessToken={accessToken} accessRole={accessRole} songId={location.songId} backingTracks={library.backingTracks} onRestoreBacking={restoreBackingTrack} onMessage={onMessage} />
  </details>;
}
