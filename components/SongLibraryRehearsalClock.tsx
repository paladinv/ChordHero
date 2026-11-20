"use client";

import { useEffect, useRef, useState } from "react";
import { createSongSyncClient, type SongSyncClient, type SongSyncPresence } from "../lib/songSyncClient";
import { estimateClockCalibration, sharedClockBeat, sharedClockElapsed, type ClockCalibration, type SharedRehearsalClock } from "../lib/songLibraryRehearsalClock";

function normalizeServiceURL(value: string): string {
  const parsed = new URL(value.trim());
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))) throw new Error("Use an HTTPS sync URL (HTTP is allowed only for localhost). ");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("The sync URL must not contain credentials, a query, or a fragment.");
  return parsed.toString().replace(/\/$/, "");
}

export default function SongLibraryRehearsalClock({ songTitle, bpm, meter }: { songTitle: string; bpm: number; meter: string }) {
  const [url, setURL] = useState("");
  const [libraryId, setLibraryId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [token, setToken] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [calibration, setCalibration] = useState<ClockCalibration | null>(null);
  const [clock, setClock] = useState<SharedRehearsalClock | null>(null);
  const [now, setNow] = useState(Date.now());
  const [status, setStatus] = useState("Clock credentials are kept in this page's memory and are not saved to the library.");
  const clientRef = useRef<SongSyncClient | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const sessionRef = useRef("");
  const offsetRef = useRef(0);
  const ownedClockRef = useRef<SharedRehearsalClock | null>(null);
  const nowRef = useRef(Date.now());
  const match = meter.match(/^(\d{1,2})\/(\d{1,2})$/);
  const beatsPerBar = Math.max(1, Math.min(16, Number(match?.[1]) || 4));
  const denominator = Number(match?.[2]) || 4;
  const countBpm = Math.max(40, Math.min(240, Math.round(bpm * denominator / 4)));

  useEffect(() => {
    const timer = window.setInterval(() => { const current = Date.now(); nowRef.current = current; setNow(current); }, 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!connected) return;
    const heartbeat = window.setInterval(() => {
      const client = clientRef.current;
      const sessionId = sessionRef.current;
      if (client && sessionId) void client.presence({ sessionId, active: true, songTitle, clock: ownedClockRef.current ?? undefined }).catch(() => setStatus("Connection heartbeat failed; reconnect to restore shared updates."));
    }, 12_000);
    return () => window.clearInterval(heartbeat);
  }, [connected, songTitle]);

  useEffect(() => () => {
    unsubscribeRef.current?.();
    const client = clientRef.current;
    const sessionId = sessionRef.current;
    const source = ownedClockRef.current;
    const departingClock = source && source.status === "running" ? { ...source, status: "paused" as const, elapsedBeforeStartMs: sharedClockElapsed(source, nowRef.current, offsetRef.current), startedAtServerMs: undefined, updatedAt: new Date().toISOString() } : source ?? undefined;
    if (client && sessionId) void client.presence({ sessionId, active: false, songTitle, clock: departingClock }).catch(() => undefined);
  }, [songTitle]);

  const connect = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (connected || connecting) return;
    setConnecting(true);
    setStatus("Calibrating with the authenticated rehearsal server…");
    try {
      const base = normalizeServiceURL(url);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(libraryId.trim()) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(accountId.trim()) || token.length < 32) throw new Error("Enter a valid library ID, account ID, and access token (at least 32 characters).");
      const samples = [];
      for (let index = 0; index < 5; index += 1) {
        const sentAt = Date.now();
        const response = await fetch(`${base}/sync/${encodeURIComponent(libraryId.trim())}/time`, { headers: { authorization: `Bearer ${token}`, "x-account-id": accountId.trim() }, cache: "no-store" });
        const receivedAt = Date.now();
        if (!response.ok) throw new Error(response.status === 403 ? "This account does not have access to that shared library." : `Clock calibration failed (${response.status}).`);
        const data = await response.json() as { serverTimeMs?: number };
        if (!Number.isFinite(data.serverTimeMs)) throw new Error("The sync service returned an invalid clock sample.");
        samples.push({ sentAt, receivedAt, serverTime: data.serverTimeMs! });
      }
      const estimated = estimateClockCalibration(samples);
      if (!estimated) throw new Error("Clock calibration returned no usable samples.");
      const client = createSongSyncClient(base, libraryId.trim(), accountId.trim(), token);
      const sessionId = crypto.randomUUID();
      await client.presence({ sessionId, active: true, songTitle });
      const unsubscribe = client.subscribe(() => undefined, (presence: SongSyncPresence) => {
        if (presence.sessionId !== sessionId && presence.clock) setClock(presence.clock);
      });
      clientRef.current = client; unsubscribeRef.current = unsubscribe; sessionRef.current = sessionId; offsetRef.current = estimated.offsetMs;
      setCalibration(estimated); setConnected(true); setStatus(`Connected · clock uncertainty ±${estimated.uncertaintyMs} ms · authenticated collaborators see the same count-in.`);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not connect to the rehearsal clock."); }
    finally { setConnecting(false); }
  };

  const publish = (next: SharedRehearsalClock) => {
    setClock(next); ownedClockRef.current = next;
    const client = clientRef.current; const sessionId = sessionRef.current;
    if (client && sessionId) void client.presence({ sessionId, active: true, songTitle: next.songTitle, clock: next }).catch(() => setStatus("Could not publish the clock update; retry when connected."));
  };
  const start = () => {
    if (!connected) return;
    const elapsedBeforeStartMs = clock && clock.status !== "stopped" ? sharedClockElapsed(clock, now, offsetRef.current) : 0;
    publish({ runId: clock?.status === "paused" ? clock.runId : crypto.randomUUID(), status: "running", songTitle, bpm: countBpm, beatsPerBar, meter, startedAtServerMs: now + offsetRef.current, elapsedBeforeStartMs, updatedAt: new Date().toISOString() });
  };
  const pause = () => { if (!clock || clock.status !== "running") return; publish({ ...clock, status: "paused", elapsedBeforeStartMs: sharedClockElapsed(clock, now, offsetRef.current), startedAtServerMs: undefined, updatedAt: new Date().toISOString() }); };
  const stop = () => { if (!connected) return; publish({ runId: clock?.runId ?? crypto.randomUUID(), status: "stopped", songTitle, bpm: countBpm, beatsPerBar, meter, elapsedBeforeStartMs: 0, updatedAt: new Date().toISOString() }); };
  const elapsed = clock ? sharedClockElapsed(clock, now, offsetRef.current) : 0;
  const beat = clock ? sharedClockBeat(clock, elapsed) : undefined;
  const disconnect = () => {
    const client = clientRef.current; const sessionId = sessionRef.current;
    unsubscribeRef.current?.(); unsubscribeRef.current = null; clientRef.current = null; sessionRef.current = "";
    const source = ownedClockRef.current;
    const departingClock = source && source.status === "running" ? { ...source, status: "paused" as const, elapsedBeforeStartMs: sharedClockElapsed(source, now, offsetRef.current), startedAtServerMs: undefined, updatedAt: new Date().toISOString() } : source ?? undefined;
    if (client && sessionId) void client.presence({ sessionId, active: false, songTitle, clock: departingClock }).catch(() => undefined);
    ownedClockRef.current = null; setConnected(false); setToken(""); setCalibration(null); setStatus("Disconnected. Credentials were cleared from page memory.");
  };

  return <section className="library-management-card rehearsal-clock" aria-label="Shared rehearsal clock">
    <span className="label">Calibrated shared rehearsal clock</span><h3>{connected ? clock?.songTitle ?? songTitle : "Coordinate a count-in"}</h3>
    {!connected ? <form className="v7-stack-form" onSubmit={(event) => void connect(event)}><p className="muted">Uses the existing authenticated WebSocket presence service. The token stays in memory only. All participants should use the same shared library.</p><label>Sync service URL<input type="url" required maxLength={400} placeholder="https://sync.example.com" value={url} onChange={(event) => setURL(event.target.value)} autoComplete="url" /></label><div className="two-inputs"><label>Shared library ID<input required maxLength={100} value={libraryId} onChange={(event) => setLibraryId(event.target.value)} autoComplete="off" /></label><label>Account ID<input required maxLength={100} value={accountId} onChange={(event) => setAccountId(event.target.value)} autoComplete="username" /></label></div><label>Account access token<input type="password" required minLength={32} maxLength={500} value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" /></label><button className="btn primary" type="submit" disabled={connecting}>{connecting ? "Calibrating…" : "Calibrate and connect"}</button></form> : <><div className="rehearsal-clock-readout" role="timer" aria-live="off"><strong>{clock?.status === "running" ? `${String(beat?.bar ?? 1).padStart(2, "0")}:${beat?.beat ?? 1}` : clock?.status === "paused" ? "Paused" : "Ready"}</strong><span>{Math.floor(elapsed / 60)}:{String(Math.floor(elapsed / 1000) % 60).padStart(2, "0")} elapsed · {clock?.bpm ?? countBpm} beat/min · {clock?.meter ?? meter}</span></div><p className="muted">{calibration ? `Calibrated ±${calibration.uncertaintyMs} ms; display follows the server clock estimate.` : "Waiting for a shared clock update."} Last controller update wins if two people start at once.</p><div className="chip-row"><button className="btn primary" type="button" onClick={start}>{clock?.status === "paused" ? "Resume" : "Start count-in"}</button><button className="btn" type="button" onClick={pause} disabled={clock?.status !== "running"}>Pause</button><button className="btn" type="button" onClick={stop}>Reset / stop</button><button className="text-button" type="button" onClick={disconnect}>Disconnect</button></div></>}
    <p className="muted" role="status" aria-live="polite">{status}</p>
  </section>;
}
