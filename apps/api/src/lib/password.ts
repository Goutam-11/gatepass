import { DomainError } from "./errors.js";

/**
 * Only WebCrypto is used here: `node:crypto` does not exist in workerd, and the
 * stored record is self-describing so the iteration count can be raised later
 * without invalidating existing hashes.
 */
const RECORD_PREFIX = "pbkdf2$sha256";
/**
 * workerd refuses PBKDF2 above 100 000 iterations:
 *   "Pbkdf2 failed: iteration counts above 100000 are not supported"
 * OWASP recommends 600 000 for PBKDF2-HMAC-SHA256, so this is a platform
 * ceiling rather than a choice; the count lives inside each stored record, so
 * raising it later only affects newly written hashes. Rate limiting (D29) is
 * what carries the remaining weight against offline guessing.
 */
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;
const HASH_BYTES = KEY_BITS / 8;

/**
 * A real record in this file's format that no password matches. Login verifies
 * against it when the email is unknown, so both failure paths pay one PBKDF2
 * derivation instead of only the wrong-password path doing the work.
 *
 * Generated once with `hashPassword` above from a random 32-byte plaintext that
 * was discarded immediately; the plaintext is not recoverable from this record
 * (or this repository) and is deliberately absent from this comment. It is a
 * fixed constant rather than a per-request hash because minting randomness on
 * every unknown-email login would add work without changing the cost.
 */
export const DUMMY_PASSWORD_HASH =
  "pbkdf2$sha256$100000$wt1gkan+dsYchxhXb9GIQg==$S6qs9A8n4GjmJOQhPfygUgkC5W47D0F+9+eJcjKIEXw=";

type PasswordRecord = {
  iterations: number;
  salt: Uint8Array;
  hash: Uint8Array;
};

export async function hashPassword(plain: string): Promise<string> {
  if (plain.length === 0) {
    throw new DomainError("VALIDATION", "Password must not be empty.", 400, {
      password: "is required",
    });
  }

  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await deriveHash(plain, salt, ITERATIONS);

  return encodeRecord(ITERATIONS, salt, hash);
}

/** Returns false for anything unparseable, so a corrupt row is a failed login and not a 500. */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const record = parseRecord(stored);
  if (record === null) {
    return false;
  }

  try {
    const candidate = await deriveHash(plain, record.salt, record.iterations);
    return constantTimeEquals(candidate, record.hash);
  } catch {
    return false;
  }
}

function encodeRecord(iterations: number, salt: Uint8Array, hash: Uint8Array): string {
  return `${RECORD_PREFIX}$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

async function deriveHash(
  plain: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(plain),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    KEY_BITS,
  );

  return new Uint8Array(bits);
}

function parseRecord(stored: string): PasswordRecord | null {
  const marker = `${RECORD_PREFIX}$`;
  if (!stored.startsWith(marker)) {
    return null;
  }

  const [iterationsText, saltText, hashText] = stored.slice(marker.length).split("$");
  if (iterationsText === undefined || saltText === undefined || hashText === undefined) {
    return null;
  }

  const iterations = Number(iterationsText);
  if (!Number.isInteger(iterations) || iterations < 1) {
    return null;
  }

  try {
    const salt = fromBase64(saltText);
    const hash = fromBase64(hashText);
    if (salt.length !== SALT_BYTES || hash.length !== HASH_BYTES) {
      return null;
    }
    return { iterations, salt, hash };
  } catch {
    return null;
  }
}

function constantTimeEquals(left: Uint8Array, right: Uint8Array): boolean {
  const length = Math.max(left.length, right.length);
  let difference = left.length ^ right.length;

  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }

  return difference === 0;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}
