import type { RightHandExercise, RightHandTechnique } from "./rightHandExercises";

export type PatternGenerationOptions = {
  seed?: number;
  /** Keep the written rests in their original positions while varying attacks. */
  preserveRests?: boolean;
};

function seededRandom(seed: number) {
  let state = (Math.trunc(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    return ((state ^ (state >>> 14)) >>> 0) / 4294967296;
  };
}

const clean = (token: string) => token.replace(/!$/, "");
const accented = (token: string, accent: boolean) => `${clean(token)}${accent ? "!" : ""}`;
const isRest = (token: string) => /^(?:·|-)!?$/.test(token);

function nextString(previous: number, step: number, maxString: number, random: () => number, difficulty: RightHandExercise["difficulty"]) {
  const radius = difficulty === "beginner" ? 1 : difficulty === "intermediate" ? 2 : 4;
  const delta = Math.floor(random() * (radius * 2 + 1)) - radius;
  return Math.max(1, Math.min(maxString, previous + (delta || (step % 2 ? -1 : 1))));
}

/**
 * Make a fresh, technique-valid variation from a drill's rhythmic skeleton.
 * This generator is deterministic when a seed is supplied, which keeps saved
 * variations reproducible and makes the rhythm grammar straightforward to test.
 */
export function generateRightHandPatternVariation(exercise: RightHandExercise, options: PatternGenerationOptions = {}): RightHandExercise {
  const random = seededRandom(options.seed ?? Math.floor(Math.random() * 0xffffffff));
  const preserveRests = options.preserveRests ?? true;
  const pattern = exercise.pattern.map((token, index) => {
    const base = clean(token);
    const accent = token.endsWith("!") || index === 0 || (exercise.difficulty === "expert" && index % 4 === 0);
    if (preserveRests && isRest(token)) return token;
    if (!preserveRests && exercise.difficulty !== "beginner" && random() < (exercise.difficulty === "expert" ? 0.2 : 0.1)) return "·";

    if (exercise.technique === "strumming") {
      const muteChance = exercise.difficulty === "beginner" ? 0.08 : exercise.difficulty === "intermediate" ? 0.18 : 0.27;
      const hit = base === "X" || random() < muteChance ? "X" : index % 2 === 0 ? "D" : "U";
      return accented(hit, accent);
    }

    if (exercise.technique === "plectrum") {
      const originalString = Number(base.match(/^[1-6]/)?.[0] ?? 4);
      const previousString = index ? Number(clean(exercise.pattern[index - 1]).match(/^[1-6]/)?.[0] ?? originalString) : originalString;
      const maxString = 6;
      const string = index === 0 || exercise.difficulty === "beginner" && random() < 0.55
        ? originalString
        : nextString(previousString, index, maxString, random, exercise.difficulty);
      const direction = exercise.difficulty === "beginner" ? (base.endsWith("U") ? "U" : "D") : index % 2 === 0 ? "D" : "U";
      return accented(`${string}${direction}`, accent);
    }

    if (base === "X") return accented("X", accent);
    if (/^(?:·|-)$/i.test(base)) return base;
    const thumb = (base.match(/P(\d)/i)?.[1] ?? String(6 - (index % 3))).slice(0, 1);
    const fingerCycle = ["i3", "m2", "a1"];
    const melody = fingerCycle[(index + Math.floor(random() * fingerCycle.length)) % fingerCycle.length];
    if (exercise.difficulty === "expert" && random() < 0.28) return accented(`P${thumb}+${melody}+${fingerCycle[(index + 1) % fingerCycle.length]}`, accent);
    if (exercise.difficulty === "beginner" && index % 2 === 1) return accented(melody, false);
    return accented(`P${thumb}`, accent);
  });

  // Avoid a generated phrase that accidentally turns into one repeated note.
  if (pattern.length > 1 && pattern.every((token) => token === pattern[0])) {
    const index = pattern.findIndex((token) => !isRest(token));
    if (index >= 0) pattern[index] = exercise.technique === "strumming" ? "U" : exercise.technique === "plectrum" ? "4U" : "i3";
  }

  const suffix = Math.floor(random() * 0xffffff).toString(16).padStart(6, "0");
  return {
    ...exercise,
    id: `generated-${exercise.id}-${suffix}`,
    title: `${exercise.title} · fresh variation`,
    focus: `Generated ${exercise.technique} variation; keep the same pulse and notice the changed route.`,
    coaching: "Play this variation slowly first. Keep the motion relaxed and return to the written pattern if it feels awkward.",
    pattern
  };
}

export function isValidGeneratedPattern(pattern: readonly string[], technique: RightHandTechnique) {
  if (!pattern.length || pattern.length > 32) return false;
  const tokenPattern = technique === "strumming"
    ? /^(?:[DUX]|·|-)!?$/
    : technique === "plectrum"
      ? /^(?:[1-6][DUX]|[DUX]|·|-)!?$/
      : /^(?:[Ppima]{1,3}(?:[1-6])?(?:\+(?:[Ppima]{1,3}(?:[1-6])?|[1-6]))*)!?$|^(?:·|-)$/;
  return pattern.every((token) => typeof token === "string" && tokenPattern.test(token));
}
