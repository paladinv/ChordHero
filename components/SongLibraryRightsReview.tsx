"use client";

import { useMemo } from "react";
import type { LibrarySong, SongSetlist } from "../lib/songLibrary";
import { assessSetlistRights } from "../lib/songLibraryExtensions";

const labels = { "reviewed-public-domain": "Attribution recorded", "user-provided": "Confirm your rights", "verify-license": "Verify sharing terms", "missing-metadata": "Needs metadata" } as const;
export default function SongLibraryRightsReview({ setlist, songs }: { setlist?: SongSetlist; songs: LibrarySong[] }) {
  const report = useMemo(() => setlist ? assessSetlistRights(setlist, songs) : undefined, [setlist, songs]);
  return <section className="library-management-card setlist-rights-review" aria-label="Setlist rights and attribution review"><span className="label">Share/export checklist</span><h3>Review attribution before sharing</h3>
    {!report ? <p className="muted">Choose a setlist to review its songs.</p> : <><p className="muted">{report.rows.length - report.reviewCount} item(s) have public-domain attribution recorded · {report.reviewCount} item(s) need a closer look. {report.sharingNote}</p><ul className="rights-review-list">{report.rows.map((row) => <li key={row.songId} data-rights-status={row.status}><strong>{row.title} · {labels[row.status]}</strong><span>{row.detail}</span>{row.containsLyricsOrTab && <small>Contains lyric or tab blocks; confirm redistribution rights before including the sheet content.</small>}</li>)}</ul>{!report.rows.length && <p className="muted">This setlist has no entries.</p>}</>}
  </section>;
}
