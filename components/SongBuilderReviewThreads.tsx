"use client";

import { useState } from "react";
import type { SongBuilderReviewReply, SongBuilderReviewThread, SongComposition, SongCompositionSection } from "@/lib/songLibrary";

type Props = {
  composition: SongComposition;
  section: SongCompositionSection;
  trackId: string;
  trackName: string;
  measureIndex: number;
  eventId: string;
  onChange: (composition: SongComposition) => void;
  onLocate: (sectionId: string, trackId: string, measureIndex: number) => void;
};

export default function SongBuilderReviewThreads({ composition, section, trackId, trackName, measureIndex, eventId, onChange, onLocate }: Props) {
  const [draft, setDraft] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const threads = section.reviewThreads ?? [];
  const openCount = threads.filter((thread) => !thread.resolvedAt).length;

  function updateThreads(change: (current: SongBuilderReviewThread[]) => SongBuilderReviewThread[]) {
    onChange({ ...composition, sections: composition.sections.map((item) => item.id === section.id ? { ...item, reviewThreads: change(item.reviewThreads ?? []) } : item) });
  }

  function addThread() {
    const text = draft.trim();
    if (!text) return;
    updateThreads((current) => [...current, { id: crypto.randomUUID(), author: "You", text: text.slice(0, 1200), createdAt: new Date().toISOString(), trackId, measureIndex, eventId: eventId || undefined }].slice(-200));
    setDraft("");
  }

  function addReply(thread: SongBuilderReviewThread) {
    const text = (replyDrafts[thread.id] ?? "").trim();
    if (!text) return;
    const reply: SongBuilderReviewReply = { id: crypto.randomUUID(), author: "You", text: text.slice(0, 1200), createdAt: new Date().toISOString() };
    updateThreads((current) => current.map((item) => item.id === thread.id ? { ...item, replies: [...(item.replies ?? []), reply].slice(-32) } : item));
    setReplyDrafts((current) => ({ ...current, [thread.id]: "" }));
  }

  return <details className="builder-review-threads">
    <summary>Arrangement review · {openCount} open · {threads.length} total</summary>
    <p>Attach a comment to the selected track and bar. Review notes stay with this composition and follow it when you share or sync the song.</p>
    <label>New review note for {trackName}, bar {measureIndex + 1}{eventId ? " and selected event" : ""}<textarea rows={3} maxLength={1200} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Describe a change, question, or rehearsal cue…" /></label>
    <button className="btn" type="button" disabled={!draft.trim()} onClick={addThread}>Add review note</button>
    {threads.length ? <ol className="builder-review-list">{threads.slice().reverse().map((thread) => {
      const anchoredTrack = composition.tracks.find((candidate) => candidate.id === thread.trackId);
      return <li key={thread.id} className={thread.resolvedAt ? "resolved" : ""}>
        <div className="builder-review-meta"><strong>{thread.author}</strong><time dateTime={thread.createdAt}>{new Date(thread.createdAt).toLocaleString()}</time><span>{anchoredTrack?.name ?? "Track"} · bar {thread.measureIndex + 1}{thread.eventId ? " · selected event" : ""}{thread.resolvedAt ? " · resolved" : ""}</span></div>
        <p>{thread.text}</p>
        <div className="builder-inline-actions"><button className="text-button" type="button" onClick={() => onLocate(section.id, thread.trackId, thread.measureIndex)}>Go to bar</button><button className="text-button" type="button" onClick={() => updateThreads((current) => current.map((item) => item.id === thread.id ? { ...item, resolvedAt: item.resolvedAt ? undefined : new Date().toISOString() } : item))}>{thread.resolvedAt ? "Reopen" : "Resolve"}</button><button className="text-button" type="button" onClick={() => updateThreads((current) => current.filter((item) => item.id !== thread.id))}>Delete</button></div>
        {thread.replies?.length ? <ol className="builder-review-replies">{thread.replies.map((reply) => <li key={reply.id}><strong>{reply.author}</strong><time dateTime={reply.createdAt}>{new Date(reply.createdAt).toLocaleString()}</time><p>{reply.text}</p></li>)}</ol> : null}
        <div className="builder-review-reply"><label>Reply to {thread.author}<textarea rows={2} maxLength={1200} value={replyDrafts[thread.id] ?? ""} onChange={(event) => setReplyDrafts((current) => ({ ...current, [thread.id]: event.target.value }))} placeholder="Add a reply…" /></label><button className="text-button" type="button" disabled={!(replyDrafts[thread.id] ?? "").trim()} onClick={() => addReply(thread)}>Reply</button></div>
      </li>;
    })}</ol> : <p>No review notes for this section yet.</p>}
  </details>;
}
