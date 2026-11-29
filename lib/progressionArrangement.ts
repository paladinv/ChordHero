import type { ProgressionPack, ProgressionTimeline } from "./chords";

const cleanText = (value: unknown, max: number) => typeof value === "string"
  ? value.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max)
  : "";

export function normalizeProgressionTimeline(value: unknown, pack: Pick<ProgressionPack, "chordIds" | "progression">): ProgressionTimeline {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const steps = Array.isArray(source.steps) ? source.steps.slice(0, 40).flatMap((raw, index) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
    const step = raw as Record<string, unknown>;
    const chordId = cleanText(step.chordId, 180) || cleanText(pack.chordIds[index], 180);
    const progressionName = cleanText(pack.progression[index], 80);
    const fallbackSection = index < 8 ? "Verse" : "Chorus";
    return [{
      chordId,
      section: cleanText(step.section, 40) || fallbackSection,
      beats: Number.isFinite(step.beats) ? Math.max(1, Math.min(32, Math.round(step.beats as number))) : progressionName ? 4 : 4
    }];
  }) : pack.progression.slice(0, 40).map((_, index) => ({
    chordId: cleanText(pack.chordIds[index], 180),
    section: index < 8 ? "Verse" : "Chorus",
    beats: 4
  }));
  return {
    bpm: Number.isFinite(source.bpm) ? Math.max(40, Math.min(220, Math.round(source.bpm as number))) : 80,
    beatsPerBar: Number.isFinite(source.beatsPerBar) ? Math.max(2, Math.min(12, Math.round(source.beatsPerBar as number))) : 4,
    countInBars: Number.isFinite(source.countInBars) ? Math.max(0, Math.min(4, Math.round(source.countInBars as number))) : 1,
    repeatCount: Number.isFinite(source.repeatCount) ? Math.max(1, Math.min(8, Math.round(source.repeatCount as number))) : 1,
    steps
  };
}

export function progressionTimelineBeats(timeline: ProgressionTimeline) {
  return timeline.steps.reduce((total, step) => total + step.beats, 0) * timeline.repeatCount;
}

export function progressionTimelineEvents(timeline: ProgressionTimeline) {
  const events: Array<{ stepIndex: number; repeat: number; beat: number; section: string }> = [];
  let beat = timeline.countInBars * timeline.beatsPerBar;
  for (let repeat = 0; repeat < timeline.repeatCount; repeat += 1) {
    timeline.steps.forEach((step, stepIndex) => {
      events.push({ stepIndex, repeat, beat, section: step.section });
      beat += step.beats;
    });
  }
  return events;
}

