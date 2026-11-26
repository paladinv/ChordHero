export type ClockSample = { sentAt: number; receivedAt: number; serverTime: number };
export type ClockCalibration = { offsetMs: number; uncertaintyMs: number; roundTripMs: number };
export type SharedRehearsalClock = {
  runId: string;
  status: "running" | "paused" | "stopped";
  songTitle: string;
  bpm: number;
  beatsPerBar: number;
  meter?: string;
  /** Optional Song Builder transport target; generic rehearsal clocks omit these fields. */
  songId?: string;
  scope?: string;
  tempoScale?: number;
  loop?: boolean;
  startedAtServerMs?: number;
  elapsedBeforeStartMs: number;
  updatedAt: string;
};

export function estimateClockCalibration(samples: ClockSample[]): ClockCalibration | undefined {
  const valid = samples.filter((sample) => Number.isFinite(sample.sentAt) && Number.isFinite(sample.receivedAt) && Number.isFinite(sample.serverTime) && sample.receivedAt >= sample.sentAt)
    .map((sample) => ({ roundTripMs: sample.receivedAt - sample.sentAt, offsetMs: sample.serverTime - (sample.sentAt + sample.receivedAt) / 2 }))
    .sort((a, b) => a.roundTripMs - b.roundTripMs)
    .slice(0, Math.max(1, Math.ceil(samples.length / 2)));
  if (!valid.length) return undefined;
  const offsetMs = valid.reduce((sum, sample) => sum + sample.offsetMs, 0) / valid.length;
  const spread = valid.reduce((sum, sample) => sum + Math.abs(sample.offsetMs - offsetMs), 0) / valid.length;
  const roundTripMs = Math.max(...valid.map((sample) => sample.roundTripMs));
  return { offsetMs: Math.round(offsetMs), roundTripMs: Math.round(roundTripMs), uncertaintyMs: Math.ceil(roundTripMs / 2 + spread) };
}

export function sharedClockElapsed(clock: SharedRehearsalClock, localNowMs: number, serverOffsetMs: number): number {
  const base = Math.max(0, Math.min(86_400_000, clock.elapsedBeforeStartMs || 0));
  if (clock.status !== "running" || !Number.isFinite(clock.startedAtServerMs)) return base;
  return Math.min(86_400_000, base + Math.max(0, localNowMs + serverOffsetMs - clock.startedAtServerMs!));
}

export function sharedClockBeat(clock: SharedRehearsalClock, elapsedMs: number): { beat: number; bar: number } {
  const beatsPerBar = Math.max(1, Math.min(16, Math.round(clock.beatsPerBar)));
  const beatIndex = Math.max(0, Math.floor(elapsedMs * Math.max(40, Math.min(240, clock.bpm)) / 60_000));
  return { beat: beatIndex % beatsPerBar + 1, bar: Math.floor(beatIndex / beatsPerBar) + 1 };
}
