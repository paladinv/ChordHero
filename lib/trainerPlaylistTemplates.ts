export const TRAINER_PLAYLIST_KINDS = ["warmup", "focus", "rhythm", "finish"] as const;
export type TrainerPlaylistKind = typeof TRAINER_PLAYLIST_KINDS[number];
export type TrainerPlaylistTemplate = { id: string; name: string; stages: TrainerPlaylistKind[] };

export const DEFAULT_TRAINER_PLAYLIST: TrainerPlaylistKind[] = [...TRAINER_PLAYLIST_KINDS];

export function normalizeTrainerPlaylistStages(value: unknown): TrainerPlaylistKind[] {
  if (!Array.isArray(value)) return [...DEFAULT_TRAINER_PLAYLIST];
  const allowed = new Set<string>(TRAINER_PLAYLIST_KINDS);
  return [...new Set(value.filter((item): item is TrainerPlaylistKind => typeof item === "string" && allowed.has(item)))].slice(0, TRAINER_PLAYLIST_KINDS.length);
}

export function normalizeTrainerPlaylistTemplates(value: unknown): TrainerPlaylistTemplate[] {
  if (!Array.isArray(value)) return [];
  const templates: TrainerPlaylistTemplate[] = [];
  for (const raw of value.slice(0, 8)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<TrainerPlaylistTemplate>;
    if (typeof item.name !== "string" || !item.name.trim()) continue;
    const stages = normalizeTrainerPlaylistStages(item.stages);
    if (!stages.length) continue;
    templates.push({
      id: typeof item.id === "string" && item.id.length <= 80 ? item.id : "playlist-" + (templates.length + 1),
      name: item.name.trim().slice(0, 40),
      stages,
    });
  }
  return templates;
}

export function moveTrainerPlaylistStage(stages: TrainerPlaylistKind[], index: number, direction: -1 | 1) {
  const target = index + direction;
  if (index < 0 || index >= stages.length || target < 0 || target >= stages.length) return [...stages];
  const next = [...stages];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
