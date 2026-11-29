import type { RightHandBackup } from "./rightHandBackup";

/** Stable content fingerprint for opt-in background sync; export timestamps are intentionally ignored. */
export function rightHandBackupFingerprint(backup: RightHandBackup): string {
  const { exportedAt: _exportedAt, ...portable } = backup;
  return JSON.stringify(portable);
}

export function rightHandAutoSyncDecision(remoteRevision: number, expectedRevision: number, localChanged: boolean): "review" | "push" | "idle" {
  if (!Number.isInteger(remoteRevision) || !Number.isInteger(expectedRevision) || remoteRevision !== expectedRevision) return "review";
  return localChanged ? "push" : "idle";
}
