export type TrainerCoachCue = { id: string; target: string; section: string; note: string; updatedAt: number };

const SECTIONS = ["Any section", "Verse", "Chorus", "Bridge", "Turnaround"] as const;

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/** Validate coach annotations against the exact chord pairs in an exported review request. */
export function normalizeTrainerCoachResponse(value: unknown, knownTransitions: readonly string[], isSupportedChord: (name: string) => boolean, fallbackSongTitle: string, now = Date.now()): TrainerCoachCue[] {
  if (!record(value) || value.kind !== "chord-hero-coach-review" || value.version !== 1 || !Array.isArray(value.coachFeedback)) return [];
  const allowed = new Set(knownTransitions.slice(0, 80));
  if (Array.isArray(value.round)) value.round.slice(0, 40).forEach((raw) => {
    if (!record(raw) || typeof raw.from !== "string" || typeof raw.to !== "string") return;
    allowed.add(`${raw.from} → ${raw.to}`);
  });
  const responseSong = typeof value.songTitle === "string" ? value.songTitle.trim().slice(0, 80) : "";
  const cueSong = responseSong || fallbackSongTitle.trim().slice(0, 80) || "Practice";
  const cues = new Map<string, TrainerCoachCue>();
  value.coachFeedback.slice(0, 40).forEach((raw) => {
    if (!record(raw) || typeof raw.from !== "string" || typeof raw.to !== "string" || typeof raw.note !== "string") return;
    const from = raw.from.trim(); const to = raw.to.trim();
    if (!from || !to || from.length > 40 || to.length > 40) return;
    const target = `${from} → ${to}`;
    const section = typeof raw.section === "string" && SECTIONS.includes(raw.section as (typeof SECTIONS)[number]) ? raw.section : SECTIONS[0];
    const note = raw.note.trim().slice(0, 300);
    if (!note || !allowed.has(target) || !isSupportedChord(from) || !isSupportedChord(to)) return;
    const id = `${cueSong} · ${section} · ${target}`;
    cues.set(id, { id, target, section, note, updatedAt: now });
  });
  return [...cues.values()];
}
