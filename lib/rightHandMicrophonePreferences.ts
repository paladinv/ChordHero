export const RIGHT_HAND_MICROPHONE_PREFERENCES_KEY = "chord-hero:right-hand:microphone-inputs:v1";

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type MicrophonePreferences = { version: 1; devices: Record<string, string> };

const PROFILE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function readPreferences(storage: StorageLike): MicrophonePreferences {
  try {
    const value: unknown = JSON.parse(storage.getItem(RIGHT_HAND_MICROPHONE_PREFERENCES_KEY) ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) return { version: 1, devices: {} };
    const input = value as { version?: unknown; devices?: unknown };
    if (input.version !== 1 || !input.devices || typeof input.devices !== "object" || Array.isArray(input.devices)) return { version: 1, devices: {} };
    const devices: Record<string, string> = {};
    for (const [profileId, deviceId] of Object.entries(input.devices)) {
      if (PROFILE_ID.test(profileId) && typeof deviceId === "string" && deviceId.length <= 512) devices[profileId] = deviceId;
    }
    return { version: 1, devices };
  } catch { return { version: 1, devices: {} }; }
}

export function readRightHandMicrophoneDevice(storage: StorageLike, profileId: string) {
  if (!PROFILE_ID.test(profileId)) return "";
  return readPreferences(storage).devices[profileId] ?? "";
}

export function writeRightHandMicrophoneDevice(storage: StorageLike, profileId: string, deviceId: string) {
  if (!PROFILE_ID.test(profileId) || typeof deviceId !== "string" || deviceId.length > 512) return false;
  const next = readPreferences(storage);
  if (deviceId) next.devices[profileId] = deviceId;
  else delete next.devices[profileId];
  try { storage.setItem(RIGHT_HAND_MICROPHONE_PREFERENCES_KEY, JSON.stringify(next)); return true; }
  catch { return false; }
}

/** Audio processing stays disabled so guitar transients remain available to the scorer. */
export function rightHandMicrophoneConstraints(deviceId = ""): MediaTrackConstraints {
  return {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    ...(deviceId ? { deviceId: { exact: deviceId } } : {})
  };
}
