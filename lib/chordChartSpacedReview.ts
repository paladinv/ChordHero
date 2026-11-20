export type SpacedReviewKind = "chord" | "transition";
export type SpacedReviewOutcome = "clean" | "missed";
export type SpacedReviewItem = {
  key: string;
  kind: SpacedReviewKind;
  label: string;
  dueAt: string;
  intervalHours: number;
  cleanStreak: number;
  lapses: number;
  lastOutcome: SpacedReviewOutcome;
  lastReviewedAt: string;
};

export const MAX_SPACED_REVIEW_ITEMS = 240;

/** Local intervals change only after an explicit clean/missed player mark. */
export function recordSpacedReviewOutcome(value: unknown, item: Pick<SpacedReviewItem, "key" | "kind" | "label">, outcome: SpacedReviewOutcome, at = new Date().toISOString()) {
  const queue = normalizeSpacedReviewSchedule(value);
  const key = item.key.trim().slice(0, 180);
  if (!key) return queue;
  const previous = queue.find((entry) => entry.key === key);
  const cleanStreak = outcome === "clean" ? Math.min(30, (previous?.cleanStreak ?? 0) + 1) : 0;
  const intervalHours = outcome === "missed" ? 6 : [24, 72, 168, 336, 720][Math.min(4, Math.max(0, cleanStreak - 1))];
  const reviewedAt = validIsoTime(at) ?? new Date().toISOString();
  const next: SpacedReviewItem = {
    key, kind: item.kind, label: item.label.trim().slice(0, 120),
    dueAt: new Date(Date.parse(reviewedAt) + intervalHours * 3_600_000).toISOString(), intervalHours, cleanStreak,
    lapses: Math.min(9999, (previous?.lapses ?? 0) + (outcome === "missed" ? 1 : 0)), lastOutcome: outcome, lastReviewedAt: reviewedAt,
  };
  return [...queue.filter((entry) => entry.key !== key), next].slice(-MAX_SPACED_REVIEW_ITEMS);
}

function validIsoTime(value: unknown) {
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) return null;
  return new Date(Date.parse(value)).toISOString();
}

export function normalizeSpacedReviewSchedule(value: unknown): SpacedReviewItem[] {
  if (!Array.isArray(value)) return [];
  return value.slice(-MAX_SPACED_REVIEW_ITEMS).flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Partial<SpacedReviewItem>;
    const dueAt = validIsoTime(item.dueAt), lastReviewedAt = validIsoTime(item.lastReviewedAt);
    if (typeof item.key !== "string" || !item.key.trim() || !dueAt || !lastReviewedAt) return [];
    return [{
      key: item.key.trim().slice(0, 180), kind: item.kind === "transition" ? "transition" as const : "chord" as const,
      label: typeof item.label === "string" ? item.label.trim().slice(0, 120) : "", dueAt,
      intervalHours: Math.max(0.25, Math.min(24 * 365, Number(item.intervalHours) || 6)),
      cleanStreak: Math.max(0, Math.min(30, Math.round(Number(item.cleanStreak) || 0))),
      lapses: Math.max(0, Math.min(9999, Math.round(Number(item.lapses) || 0))),
      lastOutcome: item.lastOutcome === "clean" ? "clean" as const : "missed" as const, lastReviewedAt,
    }];
  });
}

export function selectDueSpacedReviews(value: unknown, now = new Date().toISOString(), limit = 40) {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) return [];
  return normalizeSpacedReviewSchedule(value).filter((item) => Date.parse(item.dueAt) <= nowMs)
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) || b.lapses - a.lapses)
    .slice(0, Math.max(1, Math.min(120, Math.round(limit))));
}
