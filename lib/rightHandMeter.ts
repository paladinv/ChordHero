export type RightHandMeterBar = { groups: number[]; denominator: 2 | 4 | 8; label: string; pulses: number };
export type RightHandMeterPosition = {
  barIndex: number;
  absoluteBar: number;
  pulse: number;
  subdivision: number;
  groupIndex: number;
  accent: boolean;
  pulseLabel: string;
};

export const DEFAULT_RIGHT_HAND_METER = "4/4";
export const RIGHT_HAND_METER_LIMIT = 4;

function defaultGroups(numerator: number, denominator: number) {
  if (denominator === 8 && numerator === 5) return [3, 2];
  if (denominator === 8 && numerator === 6) return [3, 3];
  if (denominator === 8 && numerator === 7) return [2, 2, 3];
  if (denominator === 8 && numerator === 8) return [3, 3, 2];
  if (denominator === 8 && numerator === 9) return [3, 3, 3];
  if (denominator === 8 && numerator === 12) return [3, 3, 3, 3];
  return Array.from({ length: numerator }, () => 1);
}

/**
 * Parses a meter cycle such as `7/8`, `3+2/8`, or `3/4 | 2/4`.
 * The metronome pulse follows the written denominator (eighth-note BPM in 7/8).
 */
export function parseRightHandMeter(value: string): RightHandMeterBar[] | null {
  if (typeof value !== "string" || value.length > 64) return null;
  const parts = value.split(/[|,]/).map((part) => part.trim());
  if (!parts.length || parts.length > RIGHT_HAND_METER_LIMIT || parts.some((part) => !part)) return null;
  const bars: RightHandMeterBar[] = [];
  for (const part of parts) {
    const match = /^(\d+(?:\s*\+\s*\d+)*)\s*\/\s*(2|4|8)$/.exec(part);
    if (!match) return null;
    const denominator = Number(match[2]) as 2 | 4 | 8;
    const explicit = match[1].includes("+");
    const groups = explicit
      ? match[1].split("+").map((item) => Number(item.trim()))
      : defaultGroups(Number(match[1]), denominator);
    const pulses = groups.reduce((sum, item) => sum + item, 0);
    if (!groups.length || groups.length > 16 || groups.some((item) => !Number.isInteger(item) || item < 1 || item > 16) || pulses > 16) return null;
    bars.push({ groups, denominator, pulses, label: `${explicit ? groups.join("+") : pulses}/${denominator}` });
  }
  if (bars.some((bar) => bar.denominator !== bars[0].denominator)) return null;
  return bars;
}

export function normalizeRightHandMeter(value: string) {
  const bars = parseRightHandMeter(value);
  return bars ? bars.map((bar) => bar.label).join(" | ") : null;
}

export function rightHandMeterPulseCount(value: string) {
  return parseRightHandMeter(value)?.[0]?.pulses ?? 4;
}

export function rightHandMeterPulseDurationMultiplier(value: string) {
  return 4 / (parseRightHandMeter(value)?.[0]?.denominator ?? 4);
}

export function rightHandMeterBarStepCount(value: string, subdivisionsPerQuarter: number) {
  const first = parseRightHandMeter(value)?.[0] ?? parseRightHandMeter(DEFAULT_RIGHT_HAND_METER)![0];
  return Math.ceil(first.pulses * 4 / first.denominator * Math.max(1, Math.min(4, Math.trunc(subdivisionsPerQuarter) || 1)));
}

export function rightHandMeterGridIsAligned(value: string, subdivisionsPerQuarter: number) {
  const bars = parseRightHandMeter(value);
  if (!bars) return false;
  const perQuarter = Math.max(1, Math.min(4, Math.trunc(subdivisionsPerQuarter) || 1));
  return bars.every((bar) => {
    let boundary = 0;
    return bar.groups.every((group) => {
      const aligned = Math.abs(boundary * 4 / bar.denominator * perQuarter - Math.round(boundary * 4 / bar.denominator * perQuarter)) < 1e-8;
      boundary += group;
      return aligned;
    }) && Math.abs(boundary * 4 / bar.denominator * perQuarter - Math.round(boundary * 4 / bar.denominator * perQuarter)) < 1e-8;
  });
}

export function rightHandMeterPosition(step: number, subdivisionsPerQuarter: number, value: string): RightHandMeterPosition {
  const bars = parseRightHandMeter(value) ?? parseRightHandMeter(DEFAULT_RIGHT_HAND_METER)!;
  const perQuarter = Math.max(1, Math.min(4, Math.trunc(subdivisionsPerQuarter) || 1));
  const quarterPerPulse = 4 / bars[0].denominator;
  const cycleQuarters = bars.reduce((sum, bar) => sum + bar.pulses * quarterPerPulse, 0);
  const absoluteStep = Math.max(0, Math.trunc(step));
  const absoluteQuarter = absoluteStep / perQuarter;
  const completedCycles = Math.floor((absoluteQuarter + 1e-8) / cycleQuarters);
  let remaining = absoluteQuarter - completedCycles * cycleQuarters;
  let barIndex = 0;
  while (barIndex < bars.length - 1 && remaining >= bars[barIndex].pulses * quarterPerPulse - 1e-8) {
    remaining -= bars[barIndex].pulses * quarterPerPulse;
    barIndex += 1;
  }
  const bar = bars[barIndex];
  const pulseOffset = remaining / quarterPerPulse;
  const pulse = Math.min(bar.pulses - 1, Math.floor(pulseOffset + 1e-8));
  const subdivisionCount = perQuarter * quarterPerPulse;
  const subdivision = Math.round((pulseOffset - pulse) * subdivisionCount);
  let groupIndex = 0;
  let groupStart = 0;
  for (let index = 0; index < bar.groups.length; index += 1) {
    if (pulse < groupStart + bar.groups[index]) { groupIndex = index; break; }
    groupStart += bar.groups[index];
    groupIndex = Math.min(index + 1, bar.groups.length - 1);
  }
  const atGroupStart = Math.abs(remaining - groupStart * quarterPerPulse) < 1e-8;
  const writtenSubdivisions = Math.round(subdivisionCount);
  return {
    barIndex,
    absoluteBar: completedCycles * bars.length + barIndex,
    pulse,
    subdivision,
    groupIndex,
    accent: atGroupStart,
    pulseLabel: subdivision === 0 ? String(pulse + 1) : writtenSubdivisions === 2 ? "&" : writtenSubdivisions === 3 ? ["trip", "let"][Math.min(subdivision - 1, 1)] : writtenSubdivisions === 4 ? ["e", "&", "a"][Math.min(subdivision - 1, 2)] : "&"
  };
}

export function rightHandMeterPulsePosition(pulseIndex: number, value: string) {
  const bars = parseRightHandMeter(value) ?? parseRightHandMeter(DEFAULT_RIGHT_HAND_METER)!;
  const cyclePulses = bars.reduce((sum, bar) => sum + bar.pulses, 0);
  const absolute = Math.max(0, Math.trunc(pulseIndex));
  let remaining = absolute % cyclePulses;
  let barIndex = 0;
  while (barIndex < bars.length - 1 && remaining >= bars[barIndex].pulses) { remaining -= bars[barIndex].pulses; barIndex += 1; }
  const bar = bars[barIndex];
  let groupStart = 0;
  let groupIndex = 0;
  for (let index = 0; index < bar.groups.length; index += 1) {
    if (remaining < groupStart + bar.groups[index]) { groupIndex = index; break; }
    groupStart += bar.groups[index]; groupIndex = Math.min(index + 1, bar.groups.length - 1);
  }
  return { barIndex, absoluteBar: Math.floor(absolute / cyclePulses) * bars.length + barIndex, pulse: remaining, groupIndex, accent: remaining === groupStart };
}
