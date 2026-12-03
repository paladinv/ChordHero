"use client";

import { useEffect, useMemo, useState } from "react";
import { buildSongLibraryActionInbox, buildSongLibraryEntityIndex, searchSongLibraryEntities, type SongLibraryInboxAction, type SongLibrarySearchResult } from "../lib/songLibraryDiscovery";
import type { LibrarySong, SongLibraryState } from "../lib/songLibrary";
import styles from "./SongLibraryDiscoveryTools.module.css";

export function SongLibraryEntitySearch({ state, songs, onOpen }: { state: SongLibraryState; songs: LibrarySong[]; onOpen: (item: SongLibrarySearchResult) => void }) {
  const [query, setQuery] = useState("");
  const index = useMemo(() => buildSongLibraryEntityIndex(state, songs), [state, songs]);
  const results = useMemo(() => searchSongLibraryEntities(index, query), [index, query]);
  return <section className={styles.panel} aria-label="Search all Song Library items">
    <label className={styles.searchLabel}>Search songs and library items<input type="search" autoFocus value={query} maxLength={180} onChange={(event) => setQuery(event.target.value)} placeholder="Try a song, note, setlist, assignment, cue, or link" /></label>
    {query.trim() ? <div className={styles.results} role="list" aria-live="polite">{results.map((item) => <button className={styles.result} role="listitem" key={`${item.kind}:${item.id}`} type="button" onClick={() => onOpen(item)}><span><strong>{item.title}</strong><small>{item.detail}</small></span><span className={styles.kind}>{item.kind.replace("-", " ")}</span></button>)}{!results.length && <p className="muted">No matching library items. Search includes song text and metadata, collections, queues, setlists, notes, bookmarks, assignments, comments, cues, and references.</p>}</div> : <p className="muted">Search is local and includes library content, but excludes private care notes and collaborator-only threads you cannot view.</p>}
  </section>;
}

const READ_KEY = "chord-hero-song-library-inbox-read-v1";

export function SongLibraryActionInbox({ state, onOpen }: { state: SongLibraryState; onOpen: (item: SongLibraryInboxAction) => void }) {
  const [readAfter, setReadAfter] = useState("");
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(READ_KEY);
      const initial = saved && !Number.isNaN(Date.parse(saved)) ? saved : new Date().toISOString();
      setReadAfter(initial);
      if (!saved) window.localStorage.setItem(READ_KEY, initial);
    } catch { setReadAfter(new Date(0).toISOString()); }
  }, []);
  const actions = useMemo(() => buildSongLibraryActionInbox(state, readAfter, Date.now()), [readAfter, state]);
  const unread = actions.filter((item) => item.unread).length;
  const markRead = () => {
    const next = new Date().toISOString();
    setReadAfter(next);
    try { window.localStorage.setItem(READ_KEY, next); } catch { /* Inbox remains usable when local storage is unavailable. */ }
  };
  return <section className={styles.panel} aria-label="Song Library action inbox">
    <div className={styles.inboxHeading}><div><span className="label">Collaborator and rehearsal activity</span><h2>Action inbox <span className={styles.unread}>{unread} new</span></h2></div><button className="btn" type="button" onClick={markRead} disabled={!unread}>Mark new as read</button></div>
    <p className="muted">Combines shared comments, upcoming assignments and opted-in reminders, recent rehearsal changes, confirmed source metadata changes, and the latest pending sync operation. Read state stays on this device.</p>
    {actions.length ? <div className={styles.results} role="list">{actions.map((item) => <button className={`${styles.result} ${item.unread ? styles.isUnread : ""}`} role="listitem" key={item.id} type="button" onClick={() => onOpen(item)}><span><strong>{item.title}</strong><small>{item.detail} · {new Date(item.createdAt).toLocaleString()}</small></span><span className={styles.kind}>{item.kind}</span></button>)}</div> : <p className="muted">Nothing needs attention right now.</p>}
  </section>;
}

