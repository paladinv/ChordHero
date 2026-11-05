export type SequenceChord = { name: string };
export type SequenceTransitionRecord = { clean: number; missed: number; needsWork: number; score: number };
export type SequenceOptions = { balanceTransitions?: boolean; repeatLimit?: number; random?: () => number; excludedTransitions?: ReadonlySet<string> };

function key(from: string, to: string) {
  return `${from} → ${to}`;
}

function weightedChoice<T extends SequenceChord>(
  chords: T[],
  previous: T,
  records: Record<string, SequenceTransitionRecord>,
  counts: Map<string, number>,
  options: SequenceOptions
) {
  let candidates = chords.filter((chord) => chord.name !== previous.name);
  if (!candidates.length) candidates = chords;
  if (options.excludedTransitions?.size) {
    const relevant = candidates.filter((chord) => !options.excludedTransitions?.has(key(previous.name, chord.name)));
    candidates = relevant.length ? relevant : [previous];
  }
  if (options.balanceTransitions && candidates.length > 1) {
    const limit = Math.max(1, Math.min(8, Math.floor(options.repeatLimit ?? 2)));
    const fresh = candidates.filter((chord) => !counts.has(key(previous.name, chord.name)));
    const underLimit = candidates.filter((chord) => (counts.get(key(previous.name, chord.name)) ?? 0) < limit);
    candidates = fresh.length ? fresh : underLimit.length ? underLimit : candidates;
  }
  const weighted = candidates.map((chord) => {
    const record = records[key(previous.name, chord.name)];
    if (!record) return { chord, weight: 1.5 };
    const attempts = record.clean + record.missed + record.needsWork;
    const difficulty = attempts ? (record.missed * 1.25 + record.needsWork * 0.7) / attempts : 0.5;
    return { chord, weight: Math.max(0.35, 0.55 + difficulty * 4 + (1 - record.score)) };
  });
  const random = options.random ?? Math.random;
  let target = random() * weighted.reduce((sum, item) => sum + item.weight, 0);
  for (const item of weighted) {
    target -= item.weight;
    if (target <= 0) return item.chord;
  }
  return weighted[weighted.length - 1].chord;
}

export function buildTrainerSequence<T extends SequenceChord>(
  chords: T[],
  length: number,
  records: Record<string, SequenceTransitionRecord>,
  pair: [T, T] | null,
  options: SequenceOptions = {}
) {
  if (pair) return Array.from({ length }, (_, index) => pair[index % 2]);
  if (!chords.length || length <= 0) return [] as T[];
  const random = options.random ?? Math.random;
  const sequence = [chords[Math.floor(random() * chords.length)]];
  const counts = new Map<string, number>();
  while (sequence.length < length) {
    const previous = sequence[sequence.length - 1];
    const next = weightedChoice(chords, previous, records, counts, options);
    const transition = key(previous.name, next.name);
    counts.set(transition, (counts.get(transition) ?? 0) + 1);
    sequence.push(next);
  }
  return sequence;
}

export function buildNamedTrainerSequence<T extends SequenceChord>(chords: T[], names: string[], length: number) {
  const available = new Map(chords.map((chord) => [chord.name, chord]));
  const usable = Array.from(new Map(names.flatMap((name) => available.get(name) ? [[name, available.get(name)!] as const] : [])).values());
  if (usable.length < 2) return null;
  return Array.from({ length }, (_, index) => usable[index % usable.length]);
}

export function buildSurpriseTrainerSequence<T extends SequenceChord>(chords: T[], length: number, records: Record<string, SequenceTransitionRecord>, options: SequenceOptions = {}) {
  if (!chords.length) return [] as T[];
  const ranked = Object.entries(records)
    .filter(([transition]) => !transition.startsWith("Start ") && !options.excludedTransitions?.has(transition))
    .sort(([, left], [, right]) => left.score - right.score);
  const weakNames = ranked.slice(0, 4).flatMap(([transition]) => transition.split(" → "));
  const familiarNames = ranked.slice(-4).flatMap(([transition]) => transition.split(" → "));
  const selected = [...familiarNames, ...weakNames]
    .flatMap((name) => chords.find((chord) => chord.name === name) ?? [])
    .filter((chord, index, list) => list.findIndex((item) => item.name === chord.name) === index);
  return buildTrainerSequence(selected.length >= 2 ? selected : chords, length, records, null, options);
}

export function shuffleTrainerRoute<T>(route: T[], random: () => number = Math.random) {
  const shuffled = [...route];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  if (shuffled.length > 1 && shuffled.every((item, index) => item === route[index])) shuffled.push(shuffled.shift()!);
  return shuffled;
}

export function buildColdTransferRoute<T extends SequenceChord>(route: T[]) {
  const unique = route.filter((chord, index) => route.findIndex((item) => item.name === chord.name) === index);
  return unique.length >= 2 ? unique.reverse() : [];
}

/** Positive offsets shift a click later; negative offsets shift the beat grid earlier. */
export function shiftedTrainerBeatIndex(elapsedMs: number, beatDurationMs: number, offsetMs: number) {
  if (!(beatDurationMs > 0)) return 0;
  return Math.floor((elapsedMs - Math.max(-200, Math.min(200, offsetMs))) / beatDurationMs);
}

export function trainerEvidenceStrength(attempts: number) {
  if (attempts < 5) return "Provisional · fewer than 5 self-ratings";
  if (attempts < 12) return "Developing · limited sample";
  return "Established · based on repeated self-ratings";
}

export function summarizeTrainerFeedback(feedback: Record<number, "clean" | "missed" | "needsWork">) {
  return Object.values(feedback).reduce((summary, rating) => ({ ...summary, [rating]: summary[rating] + 1 }), { clean: 0, missed: 0, needsWork: 0 });
}

export function trainerRoundComparisonDetail(round: { effort?: string | null; freshCount?: number | null; repeatCount?: number | null; freshClean?: number | null; repeatClean?: number | null }) {
  const effort = round.effort ? `effort ${round.effort}` : "effort not reported";
  if (round.freshCount === null || round.freshCount === undefined || round.repeatCount === null || round.repeatCount === undefined) return `${effort} · fresh/repeat unknown`;
  return `${effort} · fresh ${round.freshClean ?? "unknown"}/${round.freshCount} clean · repeat ${round.repeatClean ?? "unknown"}/${round.repeatCount} clean`;
}

export function trainerShareVisualBits(value: string) {
  let seed = 2166136261;
  for (let index = 0; index < value.length; index += 1) seed = Math.imul(seed ^ value.charCodeAt(index), 16777619) >>> 0;
  return Array.from({ length: 21 }, (_, row) => Array.from({ length: 21 }, (_, column) => {
    const inFinder = (row < 7 && column < 7) || (row < 7 && column > 13) || (row > 13 && column < 7);
    if (inFinder) {
      const localRow = row < 7 ? row : row - 14;
      const localColumn = column < 7 ? column : column - 14;
      return localRow === 0 || localRow === 6 || localColumn === 0 || localColumn === 6 || (localRow >= 2 && localRow <= 4 && localColumn >= 2 && localColumn <= 4);
    }
    seed = Math.imul(seed ^ (row * 31 + column), 2246822519) >>> 0;
    return (seed & 3) === 0;
  }));
}
