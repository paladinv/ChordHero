import { rolePermissions, type LibrarySong, type SongLibraryState } from "./songLibrary";

export type SongLibraryEntityKind = "song" | "collection" | "setlist" | "queue" | "journal" | "annotation" | "bookmark" | "assignment" | "comment" | "activity" | "source" | "reference" | "draft" | "stage-cue";
export type SongLibrarySearchResult = {
  id: string;
  kind: SongLibraryEntityKind;
  title: string;
  detail: string;
  songId?: string;
  collectionId?: string;
  setlistId?: string;
  queueId?: string;
  searchText: string;
};
export type SongLibrarySearchIndex = SongLibrarySearchResult[];

const normalize = (value: unknown) => String(value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
const bounded = (value: unknown, limit = 900) => String(value ?? "").slice(0, limit);
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function boundedSongContent(song: LibrarySong): string {
  const pieces: string[] = [];
  let remaining = 6000;
  for (const section of song.sections.slice(0, 64)) {
    if (remaining <= 0) break;
    const title = bounded(section.title, Math.min(160, remaining));
    pieces.push(title); remaining -= title.length;
    for (const block of section.blocks.slice(0, 64)) {
      if (remaining <= 0) break;
      const text = block.type === "chords" ? (block.chords ?? []).slice(0, 64).join(" ") : [block.text, ...(block.lines ?? [])].filter(Boolean).join(" ");
      const snippet = bounded(text, Math.min(600, remaining));
      pieces.push(snippet); remaining -= snippet.length;
    }
  }
  return pieces.join(" ");
}

/** Build a compact local index once per library revision. Private care notes are deliberately excluded. */
export function buildSongLibraryEntityIndex(state: SongLibraryState, songs: LibrarySong[]): SongLibrarySearchIndex {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const results: SongLibrarySearchIndex = [];
  const add = (item: Omit<SongLibrarySearchResult, "searchText">, searchable: unknown[]) => {
    const searchText = normalize(searchable.slice(0, 96).map((value) => bounded(value, 700)).join(" ").slice(0, 6000));
    results.push({ ...item, title: bounded(item.title, 180), detail: bounded(item.detail, 320), searchText });
  };

  for (const song of songs.slice(0, 1000)) {
    const aliases = state.songAliases[song.id] ?? [];
    add({ id: song.id, kind: "song", title: song.title, detail: `${song.artist} · ${song.key} · ${song.timeSignature}`, songId: song.id }, [song.title, song.artist, song.source, song.license, song.sourceUrl, song.key, song.timeSignature, ...song.tags, ...aliases, boundedSongContent(song)]);
    if (song.sourceUrl) add({ id: `source:${song.id}`, kind: "source", title: `${song.title} source`, detail: song.sourceUrl, songId: song.id }, [song.title, song.artist, song.sourceUrl, song.source, song.license]);
  }
  for (const collection of state.collections.slice(0, 100)) {
    const titles = collection.songIds.slice(0, 500).map((id) => byId.get(id)?.title ?? "");
    add({ id: collection.id, kind: "collection", title: collection.name, detail: `${collection.songIds.length} songs · ${collection.description}`, collectionId: collection.id }, [collection.name, collection.description, ...titles]);
  }
  for (const setlist of state.setlists.slice(0, 100)) {
    const titles = setlist.entries.slice(0, 100).map((entry) => `${byId.get(entry.songId)?.title ?? ""} ${entry.changeNotes ?? ""} ${entry.performance?.notes ?? ""}`);
    add({ id: setlist.id, kind: "setlist", title: setlist.name, detail: `${setlist.entries.length} ordered songs · ${setlist.targetDurationMinutes} min`, setlistId: setlist.id }, [setlist.name, ...titles]);
  }
  for (const queue of state.practiceQueues.slice(0, 100)) {
    const titles = queue.songIds.slice(0, 500).map((id) => byId.get(id)?.title ?? "");
    add({ id: queue.id, kind: "queue", title: queue.name, detail: `${queue.songIds.length} songs · practice queue`, queueId: queue.id }, [queue.name, ...titles]);
  }
  for (const entry of state.journalEntries.slice(0, 200)) add({ id: entry.id, kind: "journal", title: entry.improvement || "Practice journal", detail: [entry.breakdown, entry.nextStep].filter(Boolean).join(" · "), songId: entry.songId, setlistId: undefined }, [entry.improvement, entry.breakdown, entry.nextStep, byId.get(entry.songId ?? "")?.title, entry.sectionId]);
  for (const annotation of state.annotations.slice(0, 500)) add({ id: annotation.id, kind: "annotation", title: annotation.marker?.chord ? `${annotation.kind ?? "Note"} · ${annotation.marker.chord}` : annotation.kind ?? "Practice note", detail: annotation.body, songId: annotation.songId }, [byId.get(annotation.songId)?.title, annotation.sectionId, annotation.marker?.chord, annotation.marker?.measure, annotation.body]);
  for (const bookmark of state.sectionBookmarks.slice(0, 500)) add({ id: bookmark.id, kind: "bookmark", title: bookmark.label, detail: [bookmark.note, bookmark.marker?.measure ? `measure ${bookmark.marker.measure}` : "", bookmark.marker?.chord, bookmark.marker?.lyric].filter(Boolean).join(" · "), songId: bookmark.songId }, [byId.get(bookmark.songId)?.title, bookmark.sectionId, bookmark.label, bookmark.note, bookmark.marker?.measure, bookmark.marker?.chord, bookmark.marker?.lyric]);
  for (const assignment of state.assignments.slice(0, 200)) add({ id: assignment.id, kind: "assignment", title: `Assignment · ${byId.get(assignment.songId)?.title ?? "Song"}`, detail: `${assignment.assigneeId} · due ${assignment.dueAt}${assignment.feedback ? ` · ${assignment.feedback}` : ""}`, songId: assignment.songId }, [byId.get(assignment.songId)?.title, assignment.assigneeId, assignment.assignedBy, assignment.feedback, assignment.dueAt]);
  const maySeePrivateThreads = rolePermissions(state.preferences.localRole).canEditAssignmentFeedback;
  for (const comment of state.comments.slice(0, 500)) if (comment.visibility !== "teacher-only" || maySeePrivateThreads) add({ id: comment.id, kind: "comment", title: `Collaborator comment · ${byId.get(comment.songId)?.title ?? "Song"}`, detail: comment.body, songId: comment.songId }, [byId.get(comment.songId)?.title, comment.sectionId, comment.authorId, comment.body]);
  for (const comment of state.assignmentComments.slice(0, 500)) {
    if (comment.visibility === "teacher-only" && !maySeePrivateThreads) continue;
    const assignment = state.assignments.find((item) => item.id === comment.assignmentId);
    add({ id: comment.id, kind: "comment", title: `Assignment comment · ${byId.get(assignment?.songId ?? "")?.title ?? "Song"}`, detail: comment.body, songId: assignment?.songId }, [comment.body, comment.authorId, assignment?.assigneeId, byId.get(assignment?.songId ?? "")?.title]);
  }
  for (const item of state.rehearsalEvents.slice(0, 500)) add({ id: item.id, kind: "activity", title: item.summary, detail: item.note ?? item.kind, songId: item.songId, setlistId: item.setlistId }, [item.summary, item.note, item.kind, byId.get(item.songId ?? "")?.title, state.setlists.find((setlist) => setlist.id === item.setlistId)?.name]);
  for (const link of state.referenceLinks.slice(0, 500)) add({ id: link.id, kind: "reference", title: link.title, detail: `${link.kind} · ${link.source}`, songId: link.songId }, [link.title, link.url, link.source, link.license, byId.get(link.songId)?.title]);
  for (const item of state.listeningAssignments.slice(0, 200)) add({ id: item.id, kind: "assignment", title: item.referenceTitle, detail: `${item.assignedTo ?? "Listening task"} · ${item.prompt}`, songId: item.songId }, [item.referenceTitle, item.referenceUrl, item.assignedTo, item.prompt, byId.get(item.songId)?.title, ...item.sectionIds]);
  for (const draft of state.drafts.slice(0, 100)) add({ id: draft.id, kind: "draft", title: draft.title, detail: draft.idea || draft.chordIdeas.join(" "), songId: undefined }, [draft.title, draft.artist, draft.idea, ...draft.chordIdeas]);
  for (const cue of state.stageCues.slice(0, 500)) add({ id: cue.id, kind: "stage-cue", title: `${cue.kind} cue`, detail: cue.text, songId: cue.songId, setlistId: cue.setlistId }, [cue.text, cue.kind, cue.sectionId, byId.get(cue.songId)?.title, state.setlists.find((setlist) => setlist.id === cue.setlistId)?.name]);
  return results;
}

export function searchSongLibraryEntities(index: SongLibrarySearchIndex, query: string, limit = 40): SongLibrarySearchResult[] {
  const normalizedQuery = normalize(query).slice(0, 180);
  if (!normalizedQuery) return [];
  const terms = unique(normalizedQuery.match(/[\p{L}\p{N}#b]+/gu) ?? []);
  if (!terms.length) return [];
  return index.flatMap((item) => {
    if (!terms.every((term) => item.searchText.includes(term))) return [];
    const title = normalize(item.title);
    const score = (title === normalizedQuery ? 100 : title.startsWith(normalizedQuery) ? 80 : title.includes(normalizedQuery) ? 60 : 0) + terms.reduce((sum, term) => sum + (title.includes(term) ? 8 : 0), 0);
    return [{ ...item, score }];
  }).sort((left, right) => right.score - left.score || left.title.localeCompare(right.title)).slice(0, Math.max(1, Math.min(100, limit)));
}

export type SongLibraryInboxAction = { id: string; kind: "comment" | "assignment" | "reminder" | "sync" | "source" | "rehearsal"; title: string; detail: string; createdAt: string; songId?: string; setlistId?: string; queueId?: string; unread: boolean };

/** Derives a bounded inbox from existing shared/local state; read cursors are intentionally device-local. */
export function buildSongLibraryActionInbox(state: SongLibraryState, readAfter: string, now = Date.now()): SongLibraryInboxAction[] {
  const readTime = Number.isFinite(Date.parse(readAfter)) ? Date.parse(readAfter) : 0;
  const actions: SongLibraryInboxAction[] = [];
  const songTitle = (id?: string) => state.songs.find((song) => song.id === id)?.title ?? "Song";
  const push = (item: Omit<SongLibraryInboxAction, "unread">) => {
    if (Number.isNaN(Date.parse(item.createdAt))) return;
    actions.push({ ...item, unread: Date.parse(item.createdAt) > readTime });
  };
  const canSeePrivate = rolePermissions(state.preferences.localRole).canEditAssignmentFeedback;
  for (const comment of state.comments.slice(0, 500)) if (comment.authorId !== "local-player" && (comment.visibility !== "teacher-only" || canSeePrivate)) push({ id: `comment:${comment.id}`, kind: "comment", title: `New comment on ${songTitle(comment.songId)}`, detail: comment.body, createdAt: comment.createdAt, songId: comment.songId });
  for (const comment of state.assignmentComments.slice(0, 500)) if (comment.authorId !== "local-player" && (comment.visibility !== "teacher-only" || canSeePrivate)) {
    const assignment = state.assignments.find((item) => item.id === comment.assignmentId);
    push({ id: `assignment-comment:${comment.id}`, kind: "comment", title: `Assignment feedback · ${songTitle(assignment?.songId)}`, detail: comment.body, createdAt: comment.createdAt, songId: assignment?.songId });
  }
  for (const assignment of state.assignments.slice(0, 200)) {
    const due = Date.parse(assignment.dueAt);
    if (Number.isFinite(due) && due <= now + 7 * 86_400_000 && !assignment.feedback) push({ id: `assignment:${assignment.id}`, kind: "assignment", title: `Assignment due · ${songTitle(assignment.songId)}`, detail: `${assignment.assigneeId} · ${new Date(due).toLocaleDateString()}`, createdAt: assignment.updatedAt || assignment.createdAt, songId: assignment.songId });
  }
  for (const assignment of state.rehearsalAssignments.slice(0, 500)) {
    const due = assignment.dueAt ? Date.parse(assignment.dueAt) : NaN;
    if (!assignment.completedAt && Number.isFinite(due) && due <= now + 7 * 86_400_000) push({ id: `rehearsal-assignment:${assignment.id}`, kind: "assignment", title: "Rehearsal role follow-up", detail: state.rehearsalRoles.find((role) => role.id === assignment.roleId)?.name ?? "Assigned role", createdAt: assignment.updatedAt, songId: assignment.resourceType === "song" ? assignment.resourceId : undefined, setlistId: assignment.resourceType === "setlist" ? assignment.resourceId : undefined });
  }
  for (const scheduled of state.scheduledItems.slice(0, 200)) {
    const due = Date.parse(scheduled.dueAt);
    if (scheduled.notificationOptIn && Number.isFinite(due) && due <= now + 86_400_000) push({ id: `scheduled:${scheduled.id}`, kind: "reminder", title: due < now ? "Practice reminder overdue" : "Practice reminder coming up", detail: scheduled.note || scheduled.kind, createdAt: scheduled.dueAt, songId: scheduled.kind === "song" ? scheduled.resourceId : undefined, queueId: scheduled.kind === "queue" ? scheduled.resourceId : undefined });
  }
  for (const event of state.rehearsalEvents.slice(0, 500)) if (event.kind === "changed" || event.kind === "note") push({ id: `rehearsal:${event.id}`, kind: "rehearsal", title: event.summary, detail: event.note ?? "Rehearsal update", createdAt: event.createdAt, songId: event.songId, setlistId: event.setlistId });
  const changedSources = state.sourceHealth.flatMap((health) => (health.metadataHistory ?? []).filter((snapshot) => snapshot.changedFields.length).map((snapshot, index) => {
    const song = state.songs.find((item) => item.sourceUrl === health.url);
    return { id: `source:${health.url}:${snapshot.recordedAt}:${index}`, kind: "source" as const, title: `Source metadata changed · ${song?.title ?? "Imported song"}`, detail: `Verified fields changed: ${snapshot.changedFields.join(", ")}.`, createdAt: snapshot.recordedAt, songId: song?.id };
  }));
  changedSources.forEach(push);
  const newestPending = state.pendingSyncOps[0];
  if (newestPending) push({ id: `sync:${newestPending.id}`, kind: "sync", title: `${state.pendingSyncOps.length} local change(s) awaiting sync review`, detail: newestPending.description, createdAt: newestPending.createdAt });
  return actions.sort((left, right) => Number(right.unread) - Number(left.unread) || right.createdAt.localeCompare(left.createdAt)).slice(0, 80);
}
