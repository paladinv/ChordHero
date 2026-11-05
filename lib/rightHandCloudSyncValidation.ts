export const RIGHT_HAND_CLOUD_STATE_SCHEMA = "chord-hero-right-hand-cloud-v1";
const identifier = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export type RightHandCloudSyncConfig = {
  serviceURL: string;
  libraryID: string;
  accountID: string;
  accessToken: string;
  passphrase: string;
};

export type RightHandCloudState = {
  schema: typeof RIGHT_HAND_CLOUD_STATE_SCHEMA;
  encryptedBackup: string;
};

export type RightHandCloudEnvelope = {
  accountId: string;
  revision: number;
  updatedAt: string;
  state: RightHandCloudState;
  permissions?: Record<string, "viewer" | "editor">;
  accessRole?: "owner" | "editor" | "viewer";
};

/** Keep Right Hand encrypted backups in a separate server namespace from Song Builder libraries. */
export function rightHandServerLibraryID(libraryID: string): string {
  return `rh-${libraryID}`;
}

export function validateRightHandCloudSyncConfig(input: Partial<RightHandCloudSyncConfig>): RightHandCloudSyncConfig {
  const serviceURL = input.serviceURL?.trim() ?? "";
  if (!serviceURL) throw new Error("Enter a sync service URL before enabling cloud backup.");
  let parsed: URL;
  try { parsed = new URL(serviceURL); } catch { throw new Error("Sync service URL must be a valid HTTPS URL."); }
  const localHost = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(localHost && parsed.protocol === "http:")) throw new Error("Sync service URL must use HTTPS (HTTP is allowed only for localhost development).");
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Sync service URL must not include credentials, query parameters or a fragment.");
  const libraryID = input.libraryID?.trim() ?? "";
  const accountID = input.accountID?.trim() ?? "";
  if (!identifier.test(libraryID)) throw new Error("Library ID must use letters, numbers, dots, underscores or hyphens.");
  if (libraryID.length > 96) throw new Error("Library ID must be no longer than 96 characters.");
  if (!identifier.test(accountID)) throw new Error("Account ID must use letters, numbers, dots, underscores or hyphens.");
  const accessToken = input.accessToken ?? "";
  if (accessToken.length < 32) throw new Error("Access token must be at least 32 characters.");
  const passphrase = input.passphrase ?? "";
  if (passphrase.length < 8) throw new Error("Use a cloud backup passphrase of at least 8 characters.");
  return { serviceURL: parsed.toString().replace(/\/$/, ""), libraryID, accountID, accessToken, passphrase };
}

export function isRightHandCloudConflict(error: unknown): error is Error & { conflict: RightHandCloudEnvelope } {
  return error instanceof Error && "conflict" in error && Boolean((error as { conflict?: unknown }).conflict);
}
