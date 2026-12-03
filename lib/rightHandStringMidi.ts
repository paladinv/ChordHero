export type RightHandStringMidiHit = { channel: number; note: number; string: number | null; matchesTarget: boolean | null };
export type RightHandStringMidiSummary = { usable: number; matched: number; unexpected: number; unmapped: number; accuracyPercent: number | null };
export const MAX_RIGHT_HAND_MIDI_STRING_LANES = 7;

/** Channel mapping is explicit user input; the helper never guesses from pitch. */
export function rightHandStringMidiHit(channel: number, note: number, channelByString: Readonly<Record<number, number>>, targetStrings: readonly number[], running: boolean): RightHandStringMidiHit | null {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16 || !Number.isInteger(note) || note < 0 || note > 127) return null;
  const mapped = Object.entries(channelByString).find(([string, assigned]) => /^[1-7]$/.test(string) && assigned === channel)?.[0];
  const string = mapped ? Number(mapped) : null;
  return { channel, note, string, matchesTarget: string === null || !running ? null : targetStrings.includes(string) };
}

/** Summarize only mapped events received during an active target step. */
export function summarizeRightHandStringMidiHits(hits: readonly RightHandStringMidiHit[]): RightHandStringMidiSummary {
  const active = hits.filter((hit) => hit.matchesTarget !== null);
  const matched = active.filter((hit) => hit.matchesTarget === true).length;
  const unexpected = active.length - matched;
  const unmapped = hits.filter((hit) => hit.string === null).length;
  return { usable: active.length, matched, unexpected, unmapped, accuracyPercent: active.length ? Math.round(matched / active.length * 100) : null };
}
