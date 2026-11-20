"use client";

import { useState } from "react";
import { exportSongCalendar, parseSongCalendar } from "../lib/songLibraryCalendar";
import type { LibraryCareEvent } from "../lib/songLibraryCare";

export default function SongLibraryCalendarTools({ events, onImport, onClose }: { events: LibraryCareEvent[]; onImport: (events: LibraryCareEvent[]) => void; onClose: () => void }) {
  const [message, setMessage] = useState("");
  const exportFile = () => {
    const text = exportSongCalendar(events);
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = "chord-hero-rehearsals.ics"; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setMessage("Calendar files must be 2 MB or smaller."); event.target.value = ""; return; }
    void file.text().then((text) => {
      const incoming = parseSongCalendar(text);
      const additions = incoming.filter((item) => !events.some((saved) => (item.externalUid && saved.externalUid === item.externalUid) || (saved.kind === item.kind && saved.title.trim().toLocaleLowerCase() === item.title.trim().toLocaleLowerCase() && Math.abs(Date.parse(saved.date) - Date.parse(item.date)) < 60_000)));
      onImport(additions);
      setMessage(additions.length ? "Imported " + additions.length + " event(s); duplicates were skipped." : "No new events; duplicates were skipped.");
    }).catch((error) => setMessage(error instanceof Error ? error.message : "Calendar import failed."));
    event.target.value = "";
  };
  return <section className="calendar-file-tools" aria-label="Calendar file exchange">
    <div className="chip-row"><button className="btn" type="button" onClick={exportFile} disabled={!events.length}>Export rehearsals and gigs</button><label className="btn">Import .ics<input type="file" accept=".ics,text/calendar" hidden onChange={importFile} /></label><button className="text-button" type="button" onClick={onClose}>Close</button></div>
    <p className="muted" role="status" aria-live="polite">{message || events.length + " local event(s) · duplicate imports are skipped."}</p>
  </section>;
}
