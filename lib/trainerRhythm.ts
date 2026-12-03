export const TRAINER_METERS = ["2/4", "3/4", "4/4", "5/4", "6/8", "7/8"] as const;
export type TrainerMeter = (typeof TRAINER_METERS)[number];

export function isTrainerMeter(value: unknown): value is TrainerMeter {
  return typeof value === "string" && (TRAINER_METERS as readonly string[]).includes(value);
}

export function trainerMeterUnits(meter: TrainerMeter) {
  return Number(meter.split("/")[0]);
}

export function trainerMeterDescription(meter: TrainerMeter) {
  if (meter === "6/8") return "six eighth-note pulses per bar · group 1–2–3 / 4–5–6";
  if (meter === "7/8") return "seven eighth-note pulses per bar · grouped 2 + 2 + 3";
  return `${trainerMeterUnits(meter)} denominator-note pulses per bar`;
}
