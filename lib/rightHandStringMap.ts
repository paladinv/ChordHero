export type RightHandStringMapSetup = { strings: 6 | 7 | 12; tuning: "standard" | "drop-d" | "dadgad" };

const OPEN_MIDI_HIGH_TO_LOW: Record<RightHandStringMapSetup["tuning"], number[]> = {
  standard: [64, 59, 55, 50, 45, 40],
  "drop-d": [64, 59, 55, 50, 45, 38],
  dadgad: [62, 57, 55, 50, 45, 38]
};

export function rightHandOpenStringMidi(setup: RightHandStringMapSetup) {
  const strings = [...OPEN_MIDI_HIGH_TO_LOW[setup.tuning]];
  if (setup.strings === 7) strings.push(setup.tuning === "standard" ? 35 : setup.tuning === "drop-d" ? 35 : 35);
  // A 12-string is displayed by its six courses. The paired octave strings
  // share a course lane, so do not pretend the mono mic can separate them.
  return strings;
}

/**
 * Return possible string/course numbers for a pitch. Fretboard overlap and
 * harmonics make this a listening hint, not an individual-string diagnosis.
 */
export function likelyRightHandStrings(frequencyHz: number, setup: RightHandStringMapSetup, targets: readonly number[] = []) {
  if (!Number.isFinite(frequencyHz) || frequencyHz < 20 || frequencyHz > 5000) return [];
  const heardMidi = 69 + 12 * Math.log2(frequencyHz / 440);
  const openStrings = rightHandOpenStringMidi(setup);
  const candidates = openStrings.flatMap((openMidi, index) => {
    let best = Infinity;
    for (const harmonic of [0, 12, 19, 24]) {
      const fret = heardMidi - harmonic - openMidi;
      if (fret < -0.6 || fret > 24.6) continue;
      best = Math.min(best, Math.abs(fret - Math.round(fret)));
    }
    return best <= 0.55 ? [{ string: index + 1, fit: best }] : [];
  }).sort((a, b) => a.fit - b.fit || a.string - b.string);
  const targetMatches = candidates.filter((item) => targets.includes(item.string));
  return (targetMatches.length ? targetMatches : candidates).slice(0, 3).map((item) => item.string);
}
