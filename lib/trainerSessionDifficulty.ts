export type TrainerDifficultyPace = number | "manual";
export type TrainerDifficultyId = "gentler" | "planned" | "stretch";
export type TrainerDifficultyOption = { id: TrainerDifficultyId; label: string; length: number; pace: TrainerDifficultyPace; warmUp: boolean; detail: string };

export function trainerDifficultyOptions(pace: TrainerDifficultyPace, length: number, warmUp: boolean): TrainerDifficultyOption[] {
  const safeLength = [5, 10, 20].includes(length) ? length : 10;
  const gentlerPace = pace === "manual" ? pace : Math.min(8, pace + 2);
  const stretchPace = pace === "manual" ? pace : Math.max(2, pace - 1);
  const stretchLength = safeLength === 5 ? 10 : 20;
  return [
    { id: "gentler", label: "Gentler", length: 5, pace: gentlerPace, warmUp: true, detail: `5 changes · ${gentlerPace === "manual" ? "manual pace" : `${gentlerPace}s per change`} · warm-up enabled` },
    { id: "planned", label: "Planned", length: safeLength, pace, warmUp, detail: `${safeLength} changes · ${pace === "manual" ? "manual pace" : `${pace}s per change`} · current setup` },
    { id: "stretch", label: "Stretch", length: stretchLength, pace: stretchPace, warmUp: false, detail: `${stretchLength} changes · ${stretchPace === "manual" ? "manual pace" : `${stretchPace}s per change`} · warm-up off` }
  ];
}
