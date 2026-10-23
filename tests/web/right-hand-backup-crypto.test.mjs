import assert from "node:assert/strict";
import { decryptRightHandBackup, encryptRightHandBackup, isEncryptedRightHandBackup } from "../../lib/rightHandBackupCrypto.ts";

const cryptoApi = globalThis.crypto;
const plaintext = JSON.stringify({ schema: "chord-hero-right-hand-backup-v1", progress: { safe: true } });
const encrypted = await encryptRightHandBackup(plaintext, "test-password");
assert.equal(isEncryptedRightHandBackup(encrypted), true);
assert.equal(await decryptRightHandBackup(encrypted, "test-password"), plaintext);
await assert.rejects(() => encryptRightHandBackup(plaintext, "short"), /at least 8/);
await assert.rejects(() => decryptRightHandBackup(encrypted, "wrong-password"), /incorrect|tampered/);
const envelope = JSON.parse(encrypted); envelope.ciphertext = `${envelope.ciphertext.slice(0, -2)}AA`;
await assert.rejects(() => decryptRightHandBackup(JSON.stringify(envelope), "test-password"), /incorrect|tampered/);
console.log("Right-hand backup encryption/decryption/tamper rejection passed.");
