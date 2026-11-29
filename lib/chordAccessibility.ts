const NOTE_PITCH: Record<string, number> = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const SHARP_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export function chordChartTextDescription(chord: { name: string; frets: readonly number[]; fingers?: readonly (number | null)[]; barre?: { fret: number; from: number; to: number } }, tuning: readonly string[], capo = 0, tuningOffsets: readonly number[] = []) {
  if (!Array.isArray(chord.frets) || !Array.isArray(tuning) || chord.frets.length !== tuning.length || tuning.length < 4 || tuning.length > 7) return "Chart description unavailable for this tuning.";
  const baseMidi = [40, 45, 50, 55, 59, 64, 71];
  const stringNotes = chord.frets.map((fret, index) => {
    const name = tuning[index] ?? "?";
    const finger = fret > 0 ? chord.fingers?.[index] : null;
    const action = fret < 0 ? "muted" : fret === 0 ? "open" : `fret ${fret}`;
    const fingerText = finger ? `, finger ${finger}` : "";
    const pitch = NOTE_PITCH[name];
    const offset = Number.isInteger(tuningOffsets[index]) ? tuningOffsets[index] : 0;
    const note = fret < 0 || pitch === undefined ? "" : `, sounding ${SHARP_NOTES[((pitch + fret + capo + offset) % 12 + 12) % 12]}${Math.floor((baseMidi[index] + fret + capo + offset) / 12) - 1}`;
    return `String ${tuning.length - index}: ${action}${fingerText}${note}`;
  });
  const barre = chord.barre ? ` Barre across strings ${tuning.length - chord.barre.to} through ${tuning.length - chord.barre.from} at fret ${chord.barre.fret}.` : "";
  return `${chord.name}. ${tuning.length}-string chart, capo ${Math.max(0, Math.round(capo))}. ${stringNotes.join("; ")}.${barre}`;
}
