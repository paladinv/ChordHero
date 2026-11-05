export type TrainerStringFeel = "unsure" | "comfortable" | "hard" | "veryHard";
export type TrainerStringGauge = "unsure" | "light" | "medium" | "heavy";
export type TrainerInstrumentSetup = { stringFeel: TrainerStringFeel; gauge: TrainerStringGauge };

export function trainerInstrumentSetupAdvice(setup: TrainerInstrumentSetup): string {
  if (setup.stringFeel === "veryHard") return "If fretting feels unusually difficult, take a break and consider asking a guitar technician to check action, neck relief, and nut setup. This self-check cannot measure the instrument.";
  if (setup.stringFeel === "hard" && setup.gauge === "heavy") return "A technician can check whether the action is contributing and whether a lighter string gauge is suitable for your guitar and tuning. Change strings only with a compatible setup.";
  if (setup.stringFeel === "hard") return "Try a relaxed, minimum-pressure shape first. If the whole instrument still feels hard to fret, ask a qualified technician to check its setup.";
  if (setup.gauge === "heavy") return "Heavy strings can feel stiffer to some players. If that is uncomfortable, ask a technician whether a lighter gauge suits your instrument and tuning.";
  return "No setup concern marked. This is only a self-report; stop if playing hurts, and ask a qualified technician about persistent fretting difficulty.";
}
