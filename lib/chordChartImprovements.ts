import type { ChartAnchorKey, ChartTimeAnchor } from "./chordChartWorkflow";

export type OnsetEvent = ChartAnchorKey & { expectedSeconds: number };
export type SuggestedAnchor = { anchor: ChartTimeAnchor; confidence: "high" | "medium"; timingDeltaSeconds: number };

/** Detect transient starts using short-window RMS rise; runs only after an explicit local analysis request. */
export function detectAudioOnsets(channels: readonly ArrayLike<number>[], sampleRate: number, maxSeconds = 600) {
  if (!channels.length || !Number.isFinite(sampleRate) || sampleRate < 8_000) return [];
  const length = Math.min(...channels.map((channel) => channel.length), Math.floor(sampleRate * Math.max(1, Math.min(600, maxSeconds))));
  if (length < sampleRate * 0.2) return [];
  const frameSize = Math.max(64, Math.floor(sampleRate * 0.01));
  const frameCount = Math.floor(length / frameSize);
  const rms = new Float32Array(frameCount);
  for (let frame = 0; frame < frameCount; frame += 1) {
    const from = frame * frameSize;
    let sum = 0;
    for (let index = from; index < from + frameSize; index += 1) {
      let sample = 0;
      for (const channel of channels) sample += Number(channel[index]) || 0;
      sample /= channels.length;
      sum += sample * sample;
    }
    rms[frame] = Math.sqrt(sum / frameSize);
  }
  const rises = new Float32Array(frameCount);
  let maximum = 0;
  for (let frame = 1; frame < frameCount; frame += 1) {
    rises[frame] = Math.max(0, rms[frame] - rms[frame - 1]);
    maximum = Math.max(maximum, rises[frame]);
  }
  if (maximum < 0.003) return [];
  const threshold = Math.max(0.0018, maximum * 0.11);
  const minGapFrames = Math.max(12, Math.floor(0.16 * sampleRate / frameSize));
  const onsets: number[] = [];
  for (let frame = 2; frame < frameCount - 2; frame += 1) {
    if (rises[frame] < threshold || rises[frame] < rises[frame - 1] || rises[frame] < rises[frame + 1]) continue;
    const seconds = frame * frameSize / sampleRate;
    if (onsets.length && frame - Math.round(onsets.at(-1)! * sampleRate / frameSize) < minGapFrames) {
      const previousFrame = Math.round(onsets.at(-1)! * sampleRate / frameSize);
      if (rises[frame] > rises[previousFrame]) onsets[onsets.length - 1] = seconds;
      continue;
    }
    onsets.push(seconds);
    if (onsets.length >= 800) break;
  }
  return onsets;
}

/** Fit a simple offset/tempo ratio to local onsets and return proposals only. */
export function suggestAudioAnchorsFromOnsets(onsets: readonly number[], events: readonly OnsetEvent[], limit = 32): SuggestedAnchor[] {
  const safeOnsets = onsets.filter((value) => Number.isFinite(value) && value >= 0).slice(0, 800).sort((a, b) => a - b);
  const safeEvents = events.filter((event) => event.sectionId && Number.isFinite(event.expectedSeconds) && event.expectedSeconds >= 0).slice(0, 512);
  if (!safeOnsets.length || !safeEvents.length) return [];
  const nearestOnset = (target: number) => {
    let low = 0;
    let high = safeOnsets.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (safeOnsets[middle] < target) low = middle + 1;
      else high = middle;
    }
    const after = safeOnsets[low];
    const before = safeOnsets[low - 1];
    if (before === undefined) return after === undefined ? null : { seconds: after, delta: Math.abs(after - target) };
    if (after === undefined || Math.abs(before - target) <= Math.abs(after - target)) return { seconds: before, delta: Math.abs(before - target) };
    return { seconds: after, delta: Math.abs(after - target) };
  };
  let best = { offset: safeOnsets[0], scale: 1, matches: 0, error: Infinity };
  const offsets = safeOnsets.slice(0, Math.min(24, safeOnsets.length));
  for (const offset of offsets) for (const scale of [0.85, 0.9, 0.95, 1, 1.05, 1.1, 1.15]) {
    let matches = 0;
    let error = 0;
    for (const event of safeEvents) {
      const expected = offset + event.expectedSeconds * scale;
      const nearest = nearestOnset(expected);
      if (nearest && nearest.delta <= 0.6) { matches += 1; error += nearest.delta; }
    }
    if (matches > best.matches || (matches === best.matches && matches > 0 && error / matches < best.error)) best = { offset, scale, matches, error: matches ? error / matches : Infinity };
  }
  if (!best.matches) return [];
  const output: SuggestedAnchor[] = [];
  let lastTime = -1;
  for (const event of safeEvents) {
    const expected = best.offset + event.expectedSeconds * best.scale;
    const candidates = [nearestOnset(expected), nearestOnset(Math.max(expected, lastTime + 0.081))].filter((candidate): candidate is { seconds: number; delta: number } => Boolean(candidate && candidate.seconds > lastTime + 0.08)).sort((a, b) => a.delta - b.delta);
    const nearest = candidates[0];
    if (!nearest || nearest.delta > 0.6) continue;
    output.push({ anchor: { sectionId: event.sectionId, bar: event.bar, occurrence: event.occurrence, audioSeconds: Math.round(nearest.seconds * 1000) / 1000 }, confidence: nearest.delta <= 0.22 ? "high" : "medium", timingDeltaSeconds: Math.round(nearest.delta * 1000) / 1000 });
    lastTime = nearest.seconds;
    if (output.length >= Math.max(1, Math.min(32, limit))) break;
  }
  return output;
}

/** User-authored syllable breaks; no language guesser is used. */
export function parseLyricSyllables(value: unknown) {
  if (typeof value !== "string") return [];
  return value.split(/[|·]/).map((item) => item.trim().replace(/\s+/g, " ").slice(0, 48)).filter(Boolean).slice(0, 32);
}

export function formatLyricSyllables(value: unknown) {
  return parseLyricSyllables(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").join("|") : value).join(" | ");
}

/** Convert a chord's quarter-note duration and local tempo into a safe card-advance delay. */
export function rehearsalDelayMs(durationQuarterBeats: number, bpm: number, tempoUnit: "quarter" | "eighth" | "dotted-quarter" = "quarter") {
  const beats = Number.isFinite(durationQuarterBeats) ? Math.max(0.125, Math.min(256, durationQuarterBeats)) : 4;
  const tempo = Number.isFinite(bpm) ? Math.max(30, Math.min(300, bpm)) : 80;
  const pulseQuarterBeats = tempoUnit === "eighth" ? 0.5 : tempoUnit === "dotted-quarter" ? 1.5 : 1;
  return Math.max(250, Math.round(beats * 60_000 / (tempo * pulseQuarterBeats)));
}

type SectionRef = { id?: string; title: string };
type ArrangementRef<TSection extends SectionRef> = { sections: TSection[] };

/** Restore one historical section without overwriting the rest of the working arrangement. */
export function restoreArrangementSection<TSection extends SectionRef, TArrangement extends ArrangementRef<TSection>>(current: TArrangement | null, historical: TArrangement | null, section: TSection, maxSections = 40): TArrangement | null {
  if (!historical) return current;
  const key = (item: SectionRef) => (item.id || item.title).trim().toLocaleLowerCase();
  const source = historical.sections.find((item) => key(item) === key(section)) ?? section;
  if (!current) return { ...historical, sections: [source] } as TArrangement;
  const index = current.sections.findIndex((item) => key(item) === key(source));
  const sections = [...current.sections];
  if (index >= 0) sections[index] = source;
  else if (sections.length < Math.max(1, Math.min(80, maxSections))) sections.push(source);
  return { ...current, sections };
}

/** Restore one historical instrument part by its stable part id. */
export function restoreInstrumentPart<T extends { id: string }>(current: readonly T[], historical: readonly T[], partId: string, limit = 8) {
  const source = historical.find((item) => item.id === partId);
  if (!source) return [...current].slice(0, Math.max(1, Math.min(32, limit)));
  const next = [...current];
  const index = next.findIndex((item) => item.id === partId);
  if (index >= 0) next[index] = source;
  else if (next.length < Math.max(1, Math.min(32, limit))) next.push(source);
  return next.slice(0, Math.max(1, Math.min(32, limit)));
}

const NOTE_INDEX: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_TRIADS = ["major", "minor", "minor", "major", "major", "minor", "diminished"];
const MINOR_TRIADS = ["minor", "diminished", "major", "minor", "minor", "major", "major"];
const DIATONIC_SEVENTHS = { major: ["major7", "minor7", "minor7", "major7", "dominant7", "minor7", "half-diminished7"], minor: ["minor7", "half-diminished7", "major7", "minor7", "dominant7", "major7", "dominant7"] } as const;
const parseHarmonySymbol = (symbol: string) => {
  const match = symbol.trim().match(/^([A-G](?:#|b)?)(maj7|m7|ø7|dim7|dim|m|min|7|sus2|sus4|sus|add9)?(?:\/[A-G](?:#|b)?)?$/i);
  if (!match) return null;
  const suffix = (match[2] ?? "").toLowerCase();
  const quality = suffix === "maj7" ? "major7" : suffix === "m7" ? "minor7" : suffix === "ø7" ? "half-diminished7" : suffix === "dim7" ? "diminished7" : suffix === "dim" ? "diminished" : suffix === "m" || suffix === "min" ? "minor" : suffix === "7" ? "dominant7" : suffix.startsWith("sus") ? "suspended" : suffix === "add9" ? "add9" : "major";
  const rootName = `${match[1][0].toUpperCase()}${match[1].slice(1)}`;
  return { root: NOTE_INDEX[rootName], quality };
};

export type HarmonyReviewItem = { key: string; sectionId: string; section: string; index: number; symbol: string; kind: "diatonic" | "secondary-dominant" | "borrowed-or-color" | "chromatic"; explanation: string; intentional: boolean };

/** Whole-chart Roman-function audit; descriptions are candidates, never automatic corrections. */
export function reviewChartHarmony(key: string, mode: "major" | "minor", sections: readonly { id?: string; title: string; chords: readonly string[] }[], intentionalKeys: readonly string[] = []): HarmonyReviewItem[] {
  const tonic = NOTE_INDEX[`${key[0]?.toUpperCase() ?? ""}${key.slice(1)}`];
  if (tonic === undefined) return [];
  const scale = mode === "minor" ? MINOR_SCALE : MAJOR_SCALE;
  const triads = mode === "minor" ? MINOR_TRIADS : MAJOR_TRIADS;
  const sevenths = mode === "minor" ? DIATONIC_SEVENTHS.minor : DIATONIC_SEVENTHS.major;
  const flattened = sections.slice(0, 40).flatMap((section) => section.chords.slice(0, 32).map((symbol, index) => ({ section, symbol, index })));
  const marked = new Set(intentionalKeys.slice(0, 256));
  return flattened.flatMap(({ section, symbol, index }, flatIndex) => {
    const parsed = parseHarmonySymbol(symbol);
    if (!parsed) return [];
    const relative = ((parsed.root - tonic) % 12 + 12) % 12;
    const degree = scale.indexOf(relative);
    const expected = degree >= 0 ? parsed.quality.includes("7") ? sevenths[degree] : triads[degree] : null;
    if (degree >= 0 && expected === parsed.quality) return [];
    const next = flattened[flatIndex + 1] ? parseHarmonySymbol(flattened[flatIndex + 1].symbol) : null;
    const secondary = parsed.quality === "dominant7" && next && ((next.root - parsed.root) % 12 + 12) % 12 === 5;
    const kind: HarmonyReviewItem["kind"] = secondary ? "secondary-dominant" : degree >= 0 ? "borrowed-or-color" : "chromatic";
    const explanation = secondary
      ? `Potential secondary dominant: ${symbol} has dominant quality and resolves by fifth to ${flattened[flatIndex + 1].symbol}.`
      : degree >= 0
        ? `${symbol} uses an in-key root but a non-diatonic quality; it may be borrowed from the parallel mode or used as a color chord.`
        : `${symbol} uses a root outside ${key} ${mode}; it may be a secondary function, borrowed chord, or intentional chromatic color.`;
    const sectionId = section.id ?? section.title;
    const exceptionKey = `${sectionId}:${index}`;
    return [{ key: exceptionKey, sectionId, section: section.title, index, symbol, kind, explanation, intentional: marked.has(exceptionKey) }];
  }).slice(0, 160);
}

export type NextPracticeTask = { title: string; reason: string; minutes: number };
/** Turn explicit session evidence into a short, non-clinical next-session checklist. */
export function buildNextPracticeChecklist(session: { manualMiss?: number; recoveryLoops?: number; cardsAdvanced?: number }, transitions: readonly { from: string; to: string; outcome: string; durationMs?: number }[], instrumentParts: readonly { partId: string; chord: string; outcome: string }[] = []): NextPracticeTask[] {
  const tasks: NextPracticeTask[] = [];
  const missedTransitions = transitions.filter((item) => item.outcome === "missed").slice(-120);
  const worst = missedTransitions.at(-1);
  if (worst) tasks.push({ title: `Loop ${worst.from} → ${worst.to}`, reason: `${missedTransitions.length} explicit missed transition${missedTransitions.length === 1 ? "" : "s"} in recent history.`, minutes: 3 });
  const slow = transitions.filter((item) => Number.isFinite(item.durationMs) && (item.durationMs ?? 0) >= 1500).sort((a, b) => (b.durationMs ?? 0) - (a.durationMs ?? 0))[0];
  if (slow && (!worst || slow.from !== worst.from || slow.to !== worst.to)) tasks.push({ title: `Practice ${slow.from} → ${slow.to} at a relaxed tempo`, reason: `Last timed change took ${Math.round((slow.durationMs ?? 0) / 100) / 10}s.`, minutes: 2 });
  const missedPart = [...instrumentParts].reverse().find((item) => item.outcome === "missed");
  if (missedPart) tasks.push({ title: `Review ${missedPart.chord} on part ${missedPart.partId}`, reason: "Most recent explicit part-specific mark was missed.", minutes: 2 });
  if ((session.recoveryLoops ?? 0) > 0 && tasks.length < 4) tasks.push({ title: "Repeat the recovery pair, then return to the full chart", reason: `${session.recoveryLoops} recovery loop${session.recoveryLoops === 1 ? " was" : "s were"} used last session.`, minutes: 3 });
  if (!tasks.length && (session.cardsAdvanced ?? 0) > 0 && !(session.manualMiss ?? 0)) tasks.push({ title: "Run one clean pass at the current tempo", reason: "The last session advanced cards without an explicit miss; confirm the changes stay comfortable.", minutes: 4 });
  if (!tasks.length) tasks.push({ title: "Mark a few transitions clean or missed", reason: "There is not enough explicit session evidence to target a weaker spot yet.", minutes: 3 });
  return tasks.slice(0, 5);
}
