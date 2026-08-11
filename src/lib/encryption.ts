import crypto from "crypto";

// Plaid access tokens are long-lived credentials that can pull a
// user's real financial data — storing them in plain text in the
// database is a real liability, not just a style nit. AES-256-GCM
// gives both encryption and tamper detection (the auth tag) in one
// primitive, which is the standard choice for this kind of secret.
const ALGORITHM = "aes-256-gcm";
const PREFIX = "enc:v1:";

function getKey(): Buffer {
  const raw = process.env.PLAID_TOKEN_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(
      "PLAID_TOKEN_ENCRYPTION_KEY is not set. Generate one with `openssl rand -hex 32` and add it to .env"
    );
  }
  const key = Buffer.from(raw, "hex");
  if (key.length !== 32) {
    throw new Error("PLAID_TOKEN_ENCRYPTION_KEY must be a 32-byte key (64 hex characters)");
  }
  return key;
}

export function encryptToken(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12); // GCM's recommended IV length
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Pack iv + authTag + ciphertext together so decryption is
  // self-contained — no separate column needed to store the IV.
  return PREFIX + Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

export function decryptToken(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    // A token saved before this encryption was added — return as-is
    // rather than failing, so accounts linked in earlier phases keep
    // working without forcing everyone to unlink and relink. Any
    // token written or re-saved from now on is always encrypted.
    return stored;
  }

  const key = getKey();
  const data = Buffer.from(stored.slice(PREFIX.length), "base64");
  const iv = data.subarray(0, 12);
  const authTag = data.subarray(12, 28);
  const ciphertext = data.subarray(28);

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}
