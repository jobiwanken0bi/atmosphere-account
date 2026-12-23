/**
 * Host logins and half-finished sign-ins hold keys that act as the person who
 * signed in, so the database only ever gets them encrypted. A copy of the
 * database is no use without the server's own key.
 *
 * Rows are JSON, like the plain ones they replace. An older version of the
 * site then sees a login it can't use and asks people to log in again.
 */
import { sessionSecrets } from "./env.ts";
import { b64uDecode, b64uEncode } from "./jose.ts";

const VERSION = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

interface StorageKey {
  id: string;
  key: CryptoKey;
}

let keyringSource: string | null = null;
let keyring: Promise<StorageKey[]> | null = null;

/** `OAUTH_STORAGE_KEYS` lists 32-byte keys. The first one writes, the rest
 * still read. A key made from each session secret comes last, so it writes when
 * there's no list, and what it wrote still opens once there is one. */
function storageKeyring(): Promise<StorageKey[]> {
  const listed = Deno.env.get("OAUTH_STORAGE_KEYS")?.trim() ?? "";
  const secrets = sessionSecrets();
  const source = [listed, ...secrets].join("\n");
  if (!keyring || keyringSource !== source) {
    keyringSource = source;
    keyring = loadKeyring(listed, secrets);
  }
  return keyring;
}

async function loadKeyring(
  listed: string,
  secrets: string[],
): Promise<StorageKey[]> {
  const keys = [
    ...(listed
      ? listed.split(",").map((entry) => decodeKey(entry.trim()))
      : []),
    ...await Promise.all(secrets.map(keyFromSessionSecret)),
  ];
  return await Promise.all(keys.map(async (raw) => ({
    id: b64uEncode((await crypto.subtle.digest("SHA-256", raw)).slice(0, 12)),
    key: await crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]),
  })));
}

function decodeKey(encoded: string): Uint8Array<ArrayBuffer> {
  let bytes: Uint8Array | null = null;
  try {
    bytes = b64uDecode(encoded);
  } catch {
    // Reported below, without the value.
  }
  if (bytes?.byteLength !== KEY_BYTES) {
    throw new Error("OAUTH_STORAGE_KEYS needs base64url keys of 32 bytes each");
  }
  return new Uint8Array(bytes);
}

async function keyFromSessionSecret(
  secret: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    "HKDF",
    false,
    ["deriveBits"],
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: encoder.encode("atmosphereaccount.com/oauth-storage/v1"),
        info: encoder.encode("OAuth flow and grant encryption"),
      },
      material,
      KEY_BYTES * 8,
    ),
  );
}

/**
 * Encrypt a value into text that's safe in an address. `purpose` has to match
 * when it's opened, so one kind of value can't be passed off as another.
 */
export async function seal(purpose: string, value: unknown): Promise<string> {
  const [{ id, key }] = await storageKeyring();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(purpose) },
    key,
    encoder.encode(JSON.stringify(value)),
  );
  return [VERSION, id, b64uEncode(iv), b64uEncode(sealed)].join(".");
}

/** Null when it can't be read, such as after the key was replaced. */
export async function unseal<T>(
  purpose: string,
  text: string,
): Promise<T | null> {
  const [version, id, iv, sealed] = text.split(".");
  const key = (await storageKeyring()).find((entry) => entry.id === id)?.key;
  if (version !== VERSION || !key || !iv || !sealed) return null;
  try {
    const opened = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: new Uint8Array(b64uDecode(iv)),
        additionalData: encoder.encode(purpose),
      },
      key,
      new Uint8Array(b64uDecode(sealed)),
    );
    return JSON.parse(decoder.decode(opened)) as T;
  } catch {
    return null;
  }
}

/** `row` is where the value lives, so it can't be moved to another row. */
export async function sealForStorage(
  row: string,
  value: unknown,
): Promise<string> {
  return JSON.stringify({ enc: await seal(row, value) });
}

/** Plain rows from before encryption still open, and are sealed the next time
 * they save. */
export async function openFromStorage<T>(
  row: string,
  stored: string,
): Promise<T | null> {
  const parsed = JSON.parse(stored) as T & { enc?: unknown };
  return typeof parsed?.enc === "string"
    ? await unseal<T>(row, parsed.enc)
    : parsed;
}
