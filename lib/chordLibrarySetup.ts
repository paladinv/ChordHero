export type CourseLayout = "single" | "paired-unison" | "paired-octave";
export type StringGauge = "extra-light" | "light" | "medium" | "heavy";

export function normalizePartialCapoOffsets(value: unknown, stringCount = 6): number[] {
  const count = Math.max(1, Math.min(12, Math.floor(stringCount) || 6));
  if (!Array.isArray(value)) return Array(count).fill(0);
  let values: unknown[] = value;
  if (count === 7 && values.length === 6) values = [0, ...values];
  else if (count === 6 && values.length === 7) values = values.slice(-6);
  return Array.from({ length: count }, (_, index) => {
    const fret = values[index];
    return Number.isInteger(fret) ? Math.max(0, Math.min(12, fret as number)) : 0;
  });
}

export function tuningWithPartialCapo<T extends { semitoneOffsets: readonly number[] }>(tuning: T, offsets: unknown): Omit<T, "semitoneOffsets"> & { semitoneOffsets: number[] } {
  const affectedStrings = tuning.semitoneOffsets.length;
  const capoOffsets = normalizePartialCapoOffsets(offsets, affectedStrings);
  const firstAffectedString = tuning.semitoneOffsets.length - affectedStrings;
  return {
    ...tuning,
    semitoneOffsets: tuning.semitoneOffsets.map((offset, index) => offset + (index >= firstAffectedString ? capoOffsets[index - firstAffectedString] : 0))
  };
}

export function instrumentSetupAdjustment(gauge: StringGauge, courseLayout: CourseLayout) {
  const gaugePenalty: Record<StringGauge, number> = { "extra-light": 0, light: 1, medium: 3, heavy: 6 };
  const coursePenalty: Record<CourseLayout, number> = { single: 0, "paired-unison": 2, "paired-octave": 3 };
  return { penalty: gaugePenalty[gauge] + coursePenalty[courseLayout], gaugePenalty: gaugePenalty[gauge], coursePenalty: coursePenalty[courseLayout] };
}
