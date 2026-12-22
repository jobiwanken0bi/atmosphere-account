/**
 * The link behind each saved account in the picker. It carries the app's
 * request and the account, encrypted, so opening the picker writes nothing to
 * the database, and Back, refresh and a second tab all still work.
 *
 * Holding a link proves nothing. The account also has to be saved in the
 * browser that opens it.
 */
import type { LoginRequest } from "./atmosphere-login.ts";
import { seal, unseal } from "./secret-storage.ts";

const PURPOSE = "login_selection";
const TTL_MS = 30 * 60_000;
const MAX_LENGTH = 12_000;

interface LoginSelectionIntent {
  request: LoginRequest;
  did: string;
  expiresAt: number;
}

export async function createLoginSelectionIntent(
  request: LoginRequest,
  did: string,
  now = Date.now(),
): Promise<string> {
  if (
    !did.startsWith("did:") || !request.clientId || !request.returnUri ||
    !request.state
  ) throw new Error("invalid login selection intent");
  const intent: LoginSelectionIntent = {
    request,
    did,
    expiresAt: now + TTL_MS,
  };
  return await seal(PURPOSE, intent);
}

/** An expired link still says which app it was for, so the picker can simply
 * open again. */
export async function readLoginSelectionIntent(
  code: string,
  now = Date.now(),
): Promise<{ request: LoginRequest; did: string; expired: boolean } | null> {
  if (code.length > MAX_LENGTH) return null;
  const intent = await unseal<LoginSelectionIntent>(PURPOSE, code);
  return intent && {
    request: intent.request,
    did: intent.did,
    expired: intent.expiresAt < now,
  };
}
