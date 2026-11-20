import { TUNINGS } from "./trainerCatalogs.ts";

export type TrainerTuningId = "standard" | "dropD" | "dadgad" | "openG" | "custom";

function parseCustomTuning(customLabel: string) {
  const tokens = customLabel.trim().split(/[\s,]+/).filter(Boolean);
  if (tokens.length !== 6) return null;
  const parsed = tokens.map((token, index) => {
    const match = /^([A-G](?:#|b|♯|♭)?)(-?\d+)?$/i.exec(token);
    if (!match) return null;
    const pitch = match[1].replace(/^([a-g])/, (letter) => letter.toUpperCase());
    const fallbackOctave = TUNINGS.standard.notes[index].match(/-?\d+$/)?.[0] ?? "2";
    return `${pitch}${match[2] ?? fallbackOctave}`;
  });
  return parsed.every((note): note is string => note !== null) ? parsed : null;
}

/** Parse six custom string pitches, inheriting conventional string octaves when omitted. */
export function trainerTuningNotes(tuningId: TrainerTuningId, customLabel: string) {
  if (tuningId !== "custom") return TUNINGS[tuningId].notes;
  return parseCustomTuning(customLabel) ?? TUNINGS.standard.notes;
}

export function hasValidCustomTrainerTuning(customLabel: string) {
  return parseCustomTuning(customLabel) !== null;
}
