export type TrainerNotationMode = "catalog" | "sharps" | "flats" | "nashville";

const PITCH_CLASS: Record<string, number> = { C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4, "E#": 5, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11 };
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const ROOT_PATTERN = /^([A-G](?:#|b)?)(.*)$/;

function transposeRoot(name: string, names: string[]) {
  return name.replace(/(^|\/)([A-G](?:#|b)?)/g, (whole, slash: string, root: string) => PITCH_CLASS[root] === undefined ? whole : slash + names[PITCH_CLASS[root]]);
}

function nashvilleLabel(chord: string, key: string) {
  const rootMatch = ROOT_PATTERN.exec(chord.trim());
  const keyPitch = PITCH_CLASS[key];
  if (!rootMatch || keyPitch === undefined) return chord;
  const rootPitch = PITCH_CLASS[rootMatch[1]];
  const [quality, slashBass] = rootMatch[2].split("/");
  if (rootPitch === undefined) return chord;
  const interval = (rootPitch - keyPitch + 12) % 12;
  let degree = 0;
  let accidental = "";
  let nearest = 12;
  MAJOR_SCALE.forEach((step, index) => {
    const signed = ((interval - step + 18) % 12) - 6;
    if (Math.abs(signed) < nearest) { nearest = Math.abs(signed); degree = index; accidental = signed === 1 ? "#" : signed === -1 ? "b" : ""; }
  });
  const minor = /^(?:m(?!aj)|min)/i.test(quality);
  const diminished = /(?:dim|°)/i.test(quality);
  const augmented = /(?:aug|\+)/i.test(quality);
  const extension = quality.replace(/^(?:m|min)(?!aj)/i, "").replace(/(?:dim|°|aug|\+)/ig, "");
  let label = accidental + String(degree + 1) + (diminished ? "°" : augmented ? "+" : minor ? "m" : "") + extension;
  if (slashBass) label += "/" + nashvilleLabel(slashBass, key);
  return label;
}

export function formatTrainerChordName(name: string, mode: TrainerNotationMode, key = "C") {
  if (mode === "sharps") return transposeRoot(name, SHARP_NAMES);
  if (mode === "flats") return transposeRoot(name, FLAT_NAMES);
  if (mode === "nashville") return nashvilleLabel(name, key);
  return name;
}
