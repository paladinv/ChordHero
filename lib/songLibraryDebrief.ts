import { addRehearsalEvent, type LibrarySong, type SongLibraryState, type SongRehearsalEvent } from "./songLibrary";

export type RehearsalDebriefSummary = {
  from: string;
  to: string;
  sessions: number;
  minutes: number;
  averageMasteryDelta: number;
  songs: Array<{ id: string; title: string; sessions: number }>;
  sectionNotes: Array<{ songTitle: string; sectionTitle: string; improvement?: string; breakdown?: string; nextStep?: string }>;
  assignmentFollowUps: string[];
  highlights: string[];
};

const inRange = (value: string, fromMs: number, toMs: number) => {
  const time = Date.parse(value);
  return Number.isFinite(time) && time >= fromMs && time <= toMs;
};

/** Build a bounded, metadata-only debrief from recent sessions, journals, and open rehearsal assignments. */
export function buildRehearsalDebrief(state: SongLibraryState, songs: LibrarySong[], from: string, to: string, setlistId?: string): RehearsalDebriefSummary {
  const fromMs = Date.parse(from); const toMs = Date.parse(to);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs || toMs - fromMs > 31 * 86400000) throw new Error("Choose a valid rehearsal window of no more than 31 days.");
  const sessions = state.practiceSessions.filter((item) => inRange(item.startedAt, fromMs, toMs)).slice(0, 500);
  const practicedIds = new Set(sessions.map((item) => item.songId));
  for (const event of state.rehearsalEvents.slice(0, 500)) {
    if (inRange(event.createdAt, fromMs, toMs) && (!setlistId || !event.setlistId || event.setlistId === setlistId) && event.songId) practicedIds.add(event.songId);
  }
  const sessionsBySong = new Map<string, number>();
  for (const session of sessions) sessionsBySong.set(session.songId, (sessionsBySong.get(session.songId) ?? 0) + 1);
  const songById = new Map(songs.map((song) => [song.id, song]));
  const journal = state.journalEntries.filter((entry) => inRange(entry.createdAt, fromMs, toMs) && (!entry.songId || practicedIds.has(entry.songId))).slice(0, 100);
  const sectionNotes = journal.flatMap((entry) => {
    if (!entry.sectionId) return [];
    const song = entry.songId ? songById.get(entry.songId) : undefined;
    const sectionTitle = song?.sections.find((section) => section.id === entry.sectionId)?.title ?? entry.sectionId;
    return [{ songTitle: song?.title ?? "Song", sectionTitle, improvement: entry.improvement || undefined, breakdown: entry.breakdown || undefined, nextStep: entry.nextStep || undefined }];
  }).slice(0, 24);
  const assignmentFollowUps = state.rehearsalAssignments.filter((assignment) => !assignment.completedAt && (assignment.resourceType === "song" && practicedIds.has(assignment.resourceId) || assignment.resourceType === "setlist" && Boolean(setlistId) && assignment.resourceId === setlistId)).slice(0, 12).map((assignment) => {
    const role = state.rehearsalRoles.find((item) => item.id === assignment.roleId)?.name ?? "Bandmate";
    const title = assignment.resourceType === "song" ? songById.get(assignment.resourceId)?.title ?? "Song" : state.setlists.find((item) => item.id === assignment.resourceId)?.name ?? "Setlist";
    return `${role}: ${title}${assignment.dueAt ? ` · due ${new Date(assignment.dueAt).toLocaleDateString()}` : ""}`.slice(0, 180);
  });
  const highlights = journal.map((entry) => entry.improvement.trim()).filter(Boolean).slice(0, 8);
  const songsPracticed = [...practicedIds].slice(0, 100).map((id) => ({ id, title: songById.get(id)?.title ?? "Unknown song", sessions: sessionsBySong.get(id) ?? 0 }));
  const minutes = Math.round(sessions.reduce((sum, session) => sum + Math.max(0, Math.min(session.durationMs, 24 * 60 * 60 * 1000)), 0) / 60000);
  const averageMasteryDelta = sessions.length ? Math.round(sessions.reduce((sum, session) => sum + Math.max(-100, Math.min(100, session.masteryDelta)), 0) / sessions.length) : 0;
  return { from, to, sessions: sessions.length, minutes, averageMasteryDelta, songs: songsPracticed, sectionNotes, assignmentFollowUps, highlights };
}

export function saveRehearsalDebrief(state: SongLibraryState, summary: RehearsalDebriefSummary, reflection: string, followUp: string, setlistId?: string, now = new Date().toISOString(), anchorSongId?: string): SongLibraryState {
  const details = [
    `Window: ${summary.from} → ${summary.to}`,
    `Practice: ${summary.sessions} session(s), ${summary.minutes} minutes, average mastery change ${summary.averageMasteryDelta}.`,
    `Songs: ${summary.songs.map((song) => `${song.title} (${song.sessions})`).join(", ") || "none logged"}`,
    summary.highlights.length ? `Wins: ${summary.highlights.join("; ")}` : "",
    summary.assignmentFollowUps.length ? `Open assignments: ${summary.assignmentFollowUps.join("; ")}` : "",
    reflection.trim() ? `Reflection: ${reflection.trim()}` : "",
    followUp.trim() ? `Next: ${followUp.trim()}` : "",
  ].filter(Boolean).join("\n").slice(0, 400);
  const songIds = summary.songs.map((song) => song.id);
  const event: Omit<SongRehearsalEvent, "id" | "createdAt"> = {
    kind: "note",
    setlistId,
    songId: songIds.length === 1 ? songIds[0] : songIds.includes(anchorSongId ?? "") ? anchorSongId : undefined,
    summary: `Debrief · ${summary.songs.length} song(s) · ${summary.minutes} min`.slice(0, 240),
    note: details,
  };
  return addRehearsalEvent(state, event, now);
}
