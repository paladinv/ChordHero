import { encryptRightHandBackup, decryptRightHandBackup } from "./rightHandBackupCrypto";
import type { RightHandBackup } from "./rightHandBackup";
import { createRevisionSyncClient, type RevisionSyncClient } from "./songSyncClient";
import { RIGHT_HAND_CLOUD_STATE_SCHEMA, rightHandServerLibraryID, validateRightHandCloudSyncConfig, isRightHandCloudConflict, type RightHandCloudState, type RightHandCloudSyncConfig } from "./rightHandCloudSyncValidation";
export { RIGHT_HAND_CLOUD_STATE_SCHEMA, rightHandServerLibraryID, validateRightHandCloudSyncConfig, isRightHandCloudConflict };
export { RIGHT_HAND_CLOUD_LOCATION_KEY, readRightHandCloudLocation, validateRightHandCloudLocation, writeRightHandCloudLocation } from "./rightHandCloudSyncValidation";
export type { RightHandCloudEnvelope, RightHandCloudState, RightHandCloudSyncConfig } from "./rightHandCloudSyncValidation";

export async function encryptRightHandCloudBackup(backup: RightHandBackup, passphrase: string): Promise<RightHandCloudState> {
  return { schema: RIGHT_HAND_CLOUD_STATE_SCHEMA, encryptedBackup: await encryptRightHandBackup(JSON.stringify(backup), passphrase) };
}

export async function decryptRightHandCloudBackup(state: unknown, passphrase: string): Promise<string> {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("Cloud library payload is invalid.");
  const value = state as Partial<RightHandCloudState>;
  if (value.schema !== RIGHT_HAND_CLOUD_STATE_SCHEMA || typeof value.encryptedBackup !== "string") throw new Error("Cloud library is not a Right Hand encrypted backup.");
  return decryptRightHandBackup(value.encryptedBackup, passphrase);
}

export function createRightHandCloudSyncClient(config: RightHandCloudSyncConfig): RevisionSyncClient<RightHandCloudState> {
  return createRevisionSyncClient<RightHandCloudState>(config.serviceURL, rightHandServerLibraryID(config.libraryID), config.accountID, config.accessToken);
}
