export type TrainerGeographyMode = "note" | "interval";
export type TrainerGeographyReviewCard = {
  id: string;
  mode: TrainerGeographyMode;
  tuningId: string;
  customTuning: string;
  capo: number;
  stringIndex: number;
  relativeFret: number;
  answer: string | number;
  intervalSemitones?: number;
  due: string;
  intervalDays: 1 | 3 | 7 | 14;
  streak: number;
  reviews: number;
  lastResult: "clean" | "missed";
};
export type TrainerGeographyReviewInput = Omit<TrainerGeographyReviewCard, "id" | "due" | "intervalDays" | "streak" | "reviews" | "lastResult">;

const INTERVAL_DAYS = [1, 3, 7, 14] as const;
const VALID_TUNINGS = ["standard", "dropD", "dadgad", "openG", "custom"];
const VALID_NOTES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addDays(date: Date, days: number) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return dayKey(next);
}

export function trainerGeographyToday(date = new Date()) {
  return dayKey(date);
}

export function geographyReviewId(card: Pick<TrainerGeographyReviewCard, "mode" | "tuningId" | "customTuning" | "capo" | "stringIndex" | "relativeFret" | "answer" | "intervalSemitones">) {
  return [card.mode, card.tuningId, card.customTuning, card.capo, card.stringIndex, card.relativeFret, card.mode === "interval" ? card.intervalSemitones : card.answer].join(":").slice(0, 240);
}

/** A correct response grows 1→3→7→14-day spacing; a miss returns the item to tomorrow. */
export function recordTrainerGeographyReview(cards: readonly TrainerGeographyReviewCard[], item: TrainerGeographyReviewInput, correct: boolean, now = new Date()) {
  const id = geographyReviewId(item);
  const previous = cards.find((card) => card.id === id);
  const streak = correct ? Math.min(20, (previous?.streak ?? 0) + 1) : 0;
  const intervalDays = correct ? INTERVAL_DAYS[Math.min(INTERVAL_DAYS.length - 1, Math.max(0, streak - 1))] : 1;
  const next: TrainerGeographyReviewCard = {
    ...item,
    id,
    intervalDays,
    streak,
    reviews: Math.min(500, (previous?.reviews ?? 0) + 1),
    lastResult: correct ? "clean" : "missed",
    due: addDays(now, intervalDays),
  };
  const withoutPrevious = cards.filter((card) => card.id !== id);
  return [...withoutPrevious, next].slice(-60);
}

export function normalizeTrainerGeographyReviews(value: unknown): TrainerGeographyReviewCard[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value.slice(-60).flatMap((raw) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const item = raw as Partial<TrainerGeographyReviewCard>;
    if ((item.mode !== "note" && item.mode !== "interval") || typeof item.tuningId !== "string" || !VALID_TUNINGS.includes(item.tuningId) || typeof item.customTuning !== "string" || !Number.isInteger(item.capo) || item.capo! < 0 || item.capo! > 12 || !Number.isInteger(item.stringIndex) || item.stringIndex! < 0 || item.stringIndex! > 5 || !Number.isInteger(item.relativeFret) || item.relativeFret! < 0 || item.relativeFret! > 24 || item.relativeFret! + item.capo! > 24 || !/^\d{4}-\d{2}-\d{2}$/.test(String(item.due)) || ![1, 3, 7, 14].includes(Number(item.intervalDays)) || !Number.isInteger(item.streak) || !Number.isInteger(item.reviews) || (item.lastResult !== "clean" && item.lastResult !== "missed")) return [];
    if (item.mode === "note" && (typeof item.answer !== "string" || !VALID_NOTES.includes(item.answer))) return [];
    if (item.mode === "interval" && (typeof item.answer !== "number" || !Number.isInteger(item.intervalSemitones) || item.intervalSemitones! < 1 || item.intervalSemitones! > 12 || item.answer !== item.intervalSemitones)) return [];
    const id = geographyReviewId(item as TrainerGeographyReviewCard);
    if (seen.has(id)) return [];
    seen.add(id);
    return [{
      ...(item as TrainerGeographyReviewCard),
      id,
      tuningId: item.tuningId.slice(0, 20),
      customTuning: item.customTuning.slice(0, 80),
      answer: item.mode === "note" ? String(item.answer).slice(0, 4) : Math.max(1, Math.min(12, Math.round(Number(item.answer)))),
      capo: Math.max(0, Math.min(12, Math.round(item.capo!))),
      relativeFret: Math.max(0, Math.min(24, Math.round(item.relativeFret!))),
      streak: Math.max(0, Math.min(20, Math.round(item.streak!))),
      reviews: Math.max(0, Math.min(500, Math.round(item.reviews!))),
    }];
  });
}

export function dueTrainerGeographyReviews(cards: readonly TrainerGeographyReviewCard[], today = trainerGeographyToday()) {
  return cards.filter((card) => card.due <= today).sort((left, right) => left.due.localeCompare(right.due) || left.id.localeCompare(right.id));
}
