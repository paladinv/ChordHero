export type TrainerTransferMode = "tempo" | "strumming";
export type TrainerTransferStrum = "none" | "down" | "downUp" | "island" | "shuffle";
export type TrainerTransferSetup = { pace: number | "manual"; strum: TrainerTransferStrum; rhythm: boolean; warmUp: boolean };

export function buildTrainerContextTransfer(setup: TrainerTransferSetup, roundPace: number | "manual", routeLength: number, mode: TrainerTransferMode, strummingPrompts: Record<TrainerTransferStrum, string>) {
  const basePace = typeof roundPace === "number" ? roundPace : typeof setup.pace === "number" ? setup.pace : 6;
  const shiftedPace = basePace >= 8 ? basePace - 1 : basePace + 1;
  const patterns: TrainerTransferStrum[] = ["down", "downUp", "island", "shuffle"];
  const currentIndex = patterns.indexOf(setup.strum);
  const shiftedStrum = patterns[currentIndex < 0 ? 0 : (currentIndex + 1) % patterns.length];
  return {
    setup: {
      length: routeLength,
      warmUp: false,
      pace: mode === "tempo" ? shiftedPace : setup.pace,
      strum: mode === "strumming" ? shiftedStrum : setup.strum,
      rhythm: mode === "strumming" ? true : setup.rhythm
    },
    label: mode === "tempo" ? `Cold transfer · ${shiftedPace}s pace` : `Cold transfer · ${strummingPrompts[shiftedStrum]}`
  };
}
