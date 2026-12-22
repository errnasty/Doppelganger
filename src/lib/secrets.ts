import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

// Secrets kept for a person (a broker token) are sealed with AES-256-GCM. The
// key lives only in APP_ENCRYPTION_KEY, so a copy of the database can't be read.

function key(): Buffer {
  const secret = process.env.APP_ENCRYPTION_KEY?.trim() ?? "";
  if (secret.length < 32) {
    throw new Error("APP_ENCRYPTION_KEY must be set to 32 characters or more");
  }
  return createHash("sha256").update(secret).digest();
}

export const canSeal = () => (process.env.APP_ENCRYPTION_KEY?.trim().length ?? 0) >= 32;

/** Encrypts `text`. `context` (whose it is, and what for) must match to open it. */
export function seal(text: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

export function open(sealed: string, context: string): string {
  const [version, data] = sealed.split(".");
  if (version !== "v1" || !data) throw new Error("unknown secret format");
  const raw = Buffer.from(data, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12))
    .setAAD(Buffer.from(context))
    .setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}
