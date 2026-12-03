"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./TrainerLiveCoachRoom.module.css";

type Role = "off" | "player" | "coach";
type Snapshot = { type: "player"; status: string; index: number; length: number; current?: string; next?: string; rating?: string; tuning?: string; capo?: number; at: number };
type Cue = { type: "cue"; text: string; transition?: string; at: number };
type Props = { status: string; index: number; length: number; current?: string; next?: string; rating?: string; tuning: string; capo: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object");
}

function isRecent(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value <= Date.now() + 5_000 && Date.now() - value <= 30_000;
}

function isPlayerSnapshot(value: unknown): value is Snapshot {
  if (!isRecord(value) || value.type !== "player" || typeof value.status !== "string" || value.status.length > 32 || !Number.isInteger(value.index) || !Number.isInteger(value.length) || Number(value.index) < -1 || Number(value.index) > 100 || Number(value.length) < 0 || Number(value.length) > 100 || !isRecent(value.at)) return false;
  return (value.current === undefined || typeof value.current === "string" && value.current.length <= 48)
    && (value.next === undefined || typeof value.next === "string" && value.next.length <= 48)
    && (value.rating === undefined || ["clean", "missed", "needsWork"].includes(String(value.rating)))
    && (value.tuning === undefined || typeof value.tuning === "string" && value.tuning.length <= 60)
    && (value.capo === undefined || typeof value.capo === "number" && Number.isFinite(value.capo) && value.capo >= 0 && value.capo <= 12);
}

function isCoachCue(value: unknown): value is Cue {
  return isRecord(value) && value.type === "cue" && typeof value.text === "string" && value.text.trim().length > 0 && value.text.length <= 240
    && (value.transition === undefined || typeof value.transition === "string" && value.transition.length <= 48)
    && isRecent(value.at);
}

export default function TrainerLiveCoachRoom({ status, index, length, current, next, rating, tuning, capo }: Props) {
  const [role, setRole] = useState<Role>("off");
  const [room, setRoom] = useState(() => Math.random().toString(36).slice(2, 8).toUpperCase());
  const [shareDetails, setShareDetails] = useState(false);
  const [latest, setLatest] = useState<Snapshot | null>(null);
  const [cueText, setCueText] = useState("");
  const [cueTransition, setCueTransition] = useState("");
  const [cueMessage, setCueMessage] = useState("");
  const [connection, setConnection] = useState("Not connected");
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    if (role === "off" || !/^[A-Z0-9-]{4,24}$/.test(room)) { setConnection(role === "off" ? "Not connected" : "Use a room code with 4–24 letters, numbers, or dashes."); return; }
    if (typeof BroadcastChannel === "undefined") { setConnection("This browser does not support same-device live rooms."); return; }
    const channel = new BroadcastChannel(`chord-hero-coach:${room}`);
    channelRef.current = channel;
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const message = event.data;
      if (role === "coach" && isPlayerSnapshot(message)) { setLatest(message); setConnection("Player update received in this browser profile."); }
      if (role === "player" && isCoachCue(message)) { setCueMessage(`${message.transition ? `${message.transition} · ` : ""}${message.text}`); setConnection("Coach cue received."); }
    };
    channel.postMessage({ type: "player", status: "room-open", index: -1, length: 0, at: Date.now() } satisfies Snapshot);
    setConnection("Room open · waiting for the other Trainer tab.");
    return () => { channel.close(); if (channelRef.current === channel) channelRef.current = null; };
  }, [role, room]);

  useEffect(() => {
    if (role !== "player" || !channelRef.current) return;
    const message: Snapshot = {
      type: "player", status, index, length, at: Date.now(),
      ...(shareDetails ? { current, next, rating, tuning, capo } : {}),
    };
    channelRef.current.postMessage(message);
  }, [capo, current, index, length, next, rating, status, tuning, role, shareDetails]);

  const sendCue = () => {
    const text = cueText.trim().slice(0, 240);
    if (!text || !channelRef.current) return;
    channelRef.current.postMessage({ type: "cue", text, transition: cueTransition.trim().slice(0, 48), at: Date.now() } satisfies Cue);
    setCueMessage("Cue sent to the player tab."); setCueText("");
  };

  return <section className={styles.root} aria-label="Live coach review room">
    <strong>Live coach room · same device, no server</strong>
    <p>Open Trainer in a second tab in this browser profile, enter the same room code, and choose Player or Coach. Only short session metadata and text cues use BroadcastChannel; media and recordings are never shared.</p>
    <div className={styles.controls}>
      <label>Role<select value={role} onChange={(event) => setRole(event.target.value as Role)}><option value="off">Off</option><option value="player">Player</option><option value="coach">Coach</option></select></label>
      <label>Room code<input value={room} maxLength={24} onChange={(event) => setRoom(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ""))} /></label>
      {role === "player" && <label><input type="checkbox" checked={shareDetails} onChange={(event) => setShareDetails(event.target.checked)} /> Share chord names and setup</label>}
    </div>
    <small role="status">{connection}</small>
    {role === "coach" && <>
      <div className={styles.remote}><strong>Player status: {latest?.status ?? "Waiting"}</strong><span>Item {latest && latest.index >= 0 ? latest.index + 1 : "—"} / {latest?.length ?? "—"}</span>{latest?.current && <span>{latest.current}{latest.next ? ` → ${latest.next}` : ""}{latest.rating ? ` · ${latest.rating}` : ""}</span>}{latest?.tuning && <small>{latest.tuning} · capo {latest.capo ?? 0}</small>}</div>
      <div className={styles.cue}><label>Transition<input value={cueTransition} maxLength={48} onChange={(event) => setCueTransition(event.target.value)} placeholder="G → C" /></label><label>Coach cue<input value={cueText} maxLength={240} onChange={(event) => setCueText(event.target.value)} placeholder="Keep finger 3 planted; soften the thumb." /></label><button className="btn primary" type="button" onClick={sendCue} disabled={!cueText.trim()}>Send cue</button></div>
    </>}
    {role === "player" && cueMessage && <p className={styles.cueMessage} role="status">Coach: {cueMessage}</p>}
  </section>;
}
