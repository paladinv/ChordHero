export type RightHandStringMidiHit = { channel: number; note: number; string: number | null; matchesTarget: boolean | null };

/** Channel mapping is explicit user input; the helper never guesses from pitch. */
export function rightHandStringMidiHit(channel: number, note: number, channelByString: Readonly<Record<number, number>>, targetStrings: readonly number[], running: boolean): RightHandStringMidiHit | null {
  if (!Number.isInteger(channel) || channel < 1 || channel > 16 || !Number.isInteger(note) || note < 0 || note > 127) return null;
  const mapped = Object.entries(channelByString).find(([string, assigned]) => /^[1-6]$/.test(string) && assigned === channel)?.[0];
  const string = mapped ? Number(mapped) : null;
  return { channel, note, string, matchesTarget: string === null || !running ? null : targetStrings.includes(string) };
}
