"use client";

import type { RetentionQueueAction } from "../lib/trainerEnhancements";

type QueueItem = { id: string; due: string; label: string; pinned?: boolean; sequence?: string[]; shapeIds?: string[]; pace?: number };

function RetentionItem({ item, locked, onLoad, onAction }: { item: QueueItem; locked: boolean; onLoad: (id: string) => void; onAction: (id: string, action: RetentionQueueAction) => void }) {
  const exact = Boolean(item.sequence?.length && item.sequence.length === item.shapeIds?.length && typeof item.pace === "number");
  return <article><strong>{item.pinned ? "Pinned · " : ""}{item.label}</strong><span>Due {item.due} · {exact ? `exact saved route at ${item.pace}s` : "saved setup reminder"}</span><div className="trainer-inline-actions"><button className="btn" type="button" onClick={() => onLoad(item.id)} disabled={locked}>Load drill</button><button className="btn ghost" type="button" onClick={() => onAction(item.id, "postpone")}>Postpone 1 day</button><button className="btn ghost" type="button" onClick={() => onAction(item.id, "pin")}>{item.pinned ? "Unpin" : "Pin"}</button><button className="btn ghost" type="button" onClick={() => onAction(item.id, "skip")}>Skip</button></div></article>;
}

export default function TrainerRetentionQueue({ entries, today, locked, onLoad, onAction }: { entries: QueueItem[]; today: string; locked: boolean; onLoad: (id: string) => void; onAction: (id: string, action: RetentionQueueAction) => void }) {
  const due = entries.filter((item) => item.due <= today);
  const upcoming = entries.filter((item) => item.due > today);
  if (!entries.length) return null;
  return <aside className="trainer-retention-card" aria-label="Local retention queue"><strong>Retention queue · local only</strong><p>Load keeps an exact saved route when available. Postpone changes only its due date. Skip removes only this reminder. Pin protects it preferentially when the 20-item local queue is full. None of these actions changes ratings or adaptive scores.</p>{due.map((item) => <RetentionItem key={item.id} item={item} locked={locked} onLoad={onLoad} onAction={onAction} />)}{!due.length && <span>No checks are due today.</span>}{upcoming.length > 0 && <details><summary>Upcoming checks ({upcoming.length})</summary>{upcoming.map((item) => <RetentionItem key={item.id} item={item} locked={locked} onLoad={onLoad} onAction={onAction} />)}</details>}</aside>;
}
