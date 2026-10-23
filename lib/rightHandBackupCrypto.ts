export const RIGHT_HAND_ENCRYPTED_BACKUP_SCHEMA = "chord-hero-right-hand-backup-encrypted-v1";
export const RIGHT_HAND_BACKUP_CRYPTO_ITERATIONS = 210000;
const MIN_BACKUP_PASSWORD_LENGTH = 8;
type EncryptedBackupEnvelope = { schema: typeof RIGHT_HAND_ENCRYPTED_BACKUP_SCHEMA; kdf: "PBKDF2-SHA-256"; iterations: number; salt: string; iv: string; ciphertext: string };
const bytesToBase64 = (bytes: Uint8Array) => { let text = ""; bytes.forEach((byte) => { text += String.fromCharCode(byte); }); return btoa(text); };
const base64ToBytes = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
const deriveBackupKey = async (password: string, salt: Uint8Array, cryptoApi: Crypto) => {
  if (password.length < MIN_BACKUP_PASSWORD_LENGTH) throw new Error(`Use a backup password of at least ${MIN_BACKUP_PASSWORD_LENGTH} characters.`);
  const material = await cryptoApi.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return cryptoApi.subtle.deriveKey({ name: "PBKDF2", salt: salt as unknown as BufferSource, iterations: RIGHT_HAND_BACKUP_CRYPTO_ITERATIONS, hash: "SHA-256" }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
};
export async function encryptRightHandBackup(json: string, password: string, cryptoApi: Crypto = globalThis.crypto) {
  if (!cryptoApi?.subtle) throw new Error("Encrypted backups are unavailable in this browser.");
  const salt = cryptoApi.getRandomValues(new Uint8Array(16)); const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt, cryptoApi); const ciphertext = await cryptoApi.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(json));
  return JSON.stringify({ schema: RIGHT_HAND_ENCRYPTED_BACKUP_SCHEMA, kdf: "PBKDF2-SHA-256", iterations: RIGHT_HAND_BACKUP_CRYPTO_ITERATIONS, salt: bytesToBase64(salt), iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) } satisfies EncryptedBackupEnvelope);
}
export function isEncryptedRightHandBackup(json: string) { try { return (JSON.parse(json) as Partial<EncryptedBackupEnvelope>).schema === RIGHT_HAND_ENCRYPTED_BACKUP_SCHEMA; } catch { return false; } }
export async function decryptRightHandBackup(json: string, password: string, cryptoApi: Crypto = globalThis.crypto) {
  if (!cryptoApi?.subtle) throw new Error("Encrypted backups are unavailable in this browser.");
  let envelope: EncryptedBackupEnvelope;
  try { const source = JSON.parse(json) as Partial<EncryptedBackupEnvelope>; if (source.schema !== RIGHT_HAND_ENCRYPTED_BACKUP_SCHEMA || source.kdf !== "PBKDF2-SHA-256" || source.iterations !== RIGHT_HAND_BACKUP_CRYPTO_ITERATIONS || typeof source.salt !== "string" || typeof source.iv !== "string" || typeof source.ciphertext !== "string") throw new Error("Invalid encrypted backup envelope."); envelope = source as EncryptedBackupEnvelope; } catch (error) { throw error instanceof Error ? error : new Error("Invalid encrypted backup envelope."); }
  try { const key = await deriveBackupKey(password, base64ToBytes(envelope.salt), cryptoApi); const plaintext = await cryptoApi.subtle.decrypt({ name: "AES-GCM", iv: base64ToBytes(envelope.iv) }, key, base64ToBytes(envelope.ciphertext)); return new TextDecoder().decode(plaintext); } catch { throw new Error("Encrypted backup password is incorrect or the file was tampered with."); }
}
