export type TrainerChallengeCodeData = {
  label: string;
  chordNames: string[];
  tuningLabel: string;
  capoFret: number;
  pace: number | "manual";
  roundLength: number;
  strummingPrompt?: string;
};

const PREFIX = "CH3:";
const MAX_QR_BYTES = 250;

function utf8Length(value: string) {
  return new TextEncoder().encode(value).length;
}

/** Compact, scan-ready practice handoff. Coach notes and recordings are deliberately excluded. */
export function encodeTrainerChallengeCode(input: TrainerChallengeCodeData) {
  const chordNames = input.chordNames.slice(0, 8).filter((name) => typeof name === "string").map((name) => name.trim().slice(0, 24));
  const totalCount = chordNames.length;
  let included = chordNames.length;
  let label = input.label.trim().slice(0, 32);
  const tuningLabel = input.tuningLabel.trim().slice(0, 16);
  const data = {
    v: 1,
    l: label,
    c: chordNames.slice(0, included),
    t: tuningLabel,
    x: Math.max(0, Math.min(12, Math.round(input.capoFret))),
    p: input.pace === "manual" ? "manual" : Math.max(2, Math.min(8, Math.round(input.pace))),
    n: [5, 10, 20].includes(input.roundLength) ? input.roundLength : 10,
    s: ["none", "down", "downUp", "island", "shuffle"].includes(input.strummingPrompt ?? "") ? input.strummingPrompt : "none"
  };
  let code = `${PREFIX}${JSON.stringify(data)}`;
  while (utf8Length(code) > MAX_QR_BYTES && included > 2) {
    included -= 1;
    data.c = chordNames.slice(0, included);
    code = `${PREFIX}${JSON.stringify(data)}`;
  }
  while (utf8Length(code) > MAX_QR_BYTES && label.length > 8) {
    label = label.slice(0, Math.max(8, label.length - 4));
    data.l = label;
    code = `${PREFIX}${JSON.stringify(data)}`;
  }
  if (utf8Length(code) > MAX_QR_BYTES || included < 2) throw new Error("This challenge needs at least two short supported chord names to fit in a QR code.");
  return { code, includedCount: included, totalCount };
}

export function decodeTrainerChallengeCode(value: string): TrainerChallengeCodeData | null {
  if (typeof value !== "string" || value.length > MAX_QR_BYTES + PREFIX.length || !value.startsWith(PREFIX)) return null;
  try {
    const item = JSON.parse(value.slice(PREFIX.length)) as Record<string, unknown>;
    if (item.v !== 1 || !Array.isArray(item.c)) return null;
    const chordNames = item.c.slice(0, 8).filter((name): name is string => typeof name === "string" && name.length > 0 && name.length <= 24);
    if (chordNames.length < 2) return null;
    const pace = item.p === "manual" ? "manual" : typeof item.p === "number" && [2, 3, 4, 5, 6, 7, 8].includes(item.p) ? item.p as number : 3;
    const strummingPrompt = ["none", "down", "downUp", "island", "shuffle"].includes(String(item.s)) ? String(item.s) : "none";
    return {
      label: typeof item.l === "string" ? item.l.slice(0, 32) : "Shared practice challenge",
      chordNames,
      tuningLabel: typeof item.t === "string" ? item.t.slice(0, 16) : "Standard",
      capoFret: typeof item.x === "number" ? Math.max(0, Math.min(12, Math.round(item.x))) : 0,
      pace,
      roundLength: [5, 10, 20].includes(Number(item.n)) ? Number(item.n) : 10,
      strummingPrompt
    };
  } catch {
    return null;
  }
}
