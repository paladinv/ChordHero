export type GuitarInstrument = "acoustic" | "electric";
export const RIGHT_HAND_CALIBRATION_PROFILES_KEY = "chord-hero:right-hand:microphone-calibration-profiles:v1";
export const RIGHT_HAND_SELECTED_CALIBRATION_PROFILE_KEY = "chord-hero:right-hand:microphone-calibration-profile:v1";
export const RIGHT_HAND_LEGACY_CALIBRATION_KEY = "chord-hero:right-hand:microphone-calibration:v1";
export const DEFAULT_RIGHT_HAND_TUNING = "E A D G B E";
export const CALIBRATION_STALE_DAYS = 30;

/** Keep chord signatures separate for guitars that share a tuning but have different pickups or response. */
export function rightHandChordCalibrationKey(setupId: string, instrument: GuitarInstrument, tuning: string) {
  return JSON.stringify([setupId.trim().slice(0, 80), instrument, tuning.trim().replace(/\s+/g, " ").toUpperCase().slice(0, 48)]);
}

export function legacyRightHandChordCalibrationKey(instrument: GuitarInstrument, tuning: string) {
  return `${instrument}:${tuning.trim().toUpperCase()}`;
}

export type RoomCalibration = {
  noiseFloor: number;
  calibratedAt: string;
  /** Legacy field name: tap-response diagnostic, not measured microphone input latency. */
  timingOffsetMs?: number;
  /** Speaker-to-mic loopback estimate; includes output, room and browser delay. */
  inputLatencyMs?: number;
};

export type RightHandCalibrationProfile = {
  id: string;
  name: string;
  instrument: GuitarInstrument;
  tuning: string;
  createdAt: string;
  updatedAt: string;
  calibration?: RoomCalibration;
};

const isDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const cleanTuning = (value: unknown) => typeof value === "string" && value.trim().length > 0 ? value.trim().slice(0, 48) : DEFAULT_RIGHT_HAND_TUNING;

function cleanCalibration(value: unknown): RoomCalibration | undefined {
  if (!value || typeof value !== "object") return undefined;
  const item = value as Partial<RoomCalibration>;
  if (typeof item.noiseFloor !== "number" || !Number.isFinite(item.noiseFloor) || item.noiseFloor < 0 || item.noiseFloor > 1 || !isDate(item.calibratedAt)) return undefined;
  return { noiseFloor: item.noiseFloor, calibratedAt: item.calibratedAt, ...(typeof item.timingOffsetMs === "number" && Number.isFinite(item.timingOffsetMs) && item.timingOffsetMs >= 0 && item.timingOffsetMs <= 500 ? { timingOffsetMs: item.timingOffsetMs } : {}), ...(typeof item.inputLatencyMs === "number" && Number.isFinite(item.inputLatencyMs) && item.inputLatencyMs >= 0 && item.inputLatencyMs <= 250 ? { inputLatencyMs: item.inputLatencyMs } : {}) };
}

export function normalizeRightHandCalibrationProfile(value: unknown): RightHandCalibrationProfile | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<RightHandCalibrationProfile>;
  if (typeof item.id !== "string" || !item.id.trim() || typeof item.name !== "string" || !item.name.trim() || (item.instrument !== "acoustic" && item.instrument !== "electric")) return null;
  const now = new Date().toISOString();
  return { id: item.id.slice(0, 80), name: item.name.trim().slice(0, 80), instrument: item.instrument, tuning: cleanTuning(item.tuning), createdAt: isDate(item.createdAt) ? item.createdAt : now, updatedAt: isDate(item.updatedAt) ? item.updatedAt : now, calibration: cleanCalibration(item.calibration) };
}

/** Convert the old single acoustic/electric record into a named local profile. */
export function migrateLegacyMicrophoneCalibration(value: unknown, now = new Date().toISOString()): RightHandCalibrationProfile | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Record<string, unknown>;
  if (item.profile !== "acoustic" && item.profile !== "electric") return null;
  const calibration = cleanCalibration({ noiseFloor: item.noiseFloor, calibratedAt: item.calibratedAt, timingOffsetMs: item.timingOffsetMs });
  return { id: `default-${item.profile}`, name: item.profile === "acoustic" ? "Acoustic guitar" : "Electric guitar", instrument: item.profile, tuning: DEFAULT_RIGHT_HAND_TUNING, createdAt: isDate(item.calibratedAt) ? item.calibratedAt : now, updatedAt: now, ...(calibration ? { calibration } : {}) };
}

export function readRightHandCalibrationProfiles(storage: Pick<Storage, "getItem">, now = new Date().toISOString()) {
  try {
    const raw = JSON.parse(storage.getItem(RIGHT_HAND_CALIBRATION_PROFILES_KEY) ?? "null");
    if (Array.isArray(raw)) {
      const profiles = raw.map(normalizeRightHandCalibrationProfile).filter((item): item is RightHandCalibrationProfile => Boolean(item));
      if (profiles.length) return profiles;
    }
  } catch { /* fall through to the legacy migration */ }
  try {
    const legacy = JSON.parse(storage.getItem(RIGHT_HAND_LEGACY_CALIBRATION_KEY) ?? "null");
    const migrated = migrateLegacyMicrophoneCalibration(legacy, now);
    return migrated ? [migrated] : [];
  } catch { return []; }
}

export function calibrationFreshness(calibration: RoomCalibration | undefined, now = Date.now()) {
  if (!calibration || !isDate(calibration.calibratedAt)) return "missing" as const;
  return now - Date.parse(calibration.calibratedAt) > CALIBRATION_STALE_DAYS * 86400000 ? "stale" as const : "fresh" as const;
}

export function writeRightHandCalibrationProfiles(storage: Pick<Storage, "setItem">, profiles: readonly RightHandCalibrationProfile[]) {
  storage.setItem(RIGHT_HAND_CALIBRATION_PROFILES_KEY, JSON.stringify(profiles));
}

/** Merge the parent-selected profile back into the editor's local list. */
export function mergeSelectedCalibrationProfile(profiles: readonly RightHandCalibrationProfile[], selected: RightHandCalibrationProfile | null) {
  if (!selected) return [...profiles];
  return profiles.map((profile) => {
    if (profile.id !== selected.id) return profile;
    const merged = { ...profile, ...selected };
    return profile.calibration && !selected.calibration ? { ...merged, calibration: profile.calibration } : merged;
  });
}
