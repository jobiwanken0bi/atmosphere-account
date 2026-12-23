/**
 * What a login has to find out before it can send someone to their host: who
 * they are, and how that host takes logins. It's several trips to other
 * servers, so the login screen asks as soon as a handle is chosen, and the
 * login itself picks up the answer, or joins the wait for it.
 *
 * Kept for moments only. Everything a host says at the end of a login is still
 * checked against what was found here.
 */
import {
  type AuthServerMetadata,
  discoverAuthServer,
  type ResolvedIdentity,
  resolveIdentity,
} from "./identity.ts";
import { shortMemory } from "./short-memory.ts";

const IDENTITY_MS = 60_000;
const HOST_MS = 5 * 60_000;

const identities = shortMemory(resolveIdentity, IDENTITY_MS);
const hosts = shortMemory((pdsUrl) => discoverAuthServer(pdsUrl), HOST_MS);

export function lookUpIdentity(identifier: string): Promise<ResolvedIdentity> {
  const id = identifier.trim().replace(/^@/, "");
  return identities(id.startsWith("did:") ? id : id.toLowerCase());
}

export function lookUpHost(pdsUrl: string): Promise<AuthServerMetadata> {
  return hosts(pdsUrl);
}

/** Find out about someone's host before it's needed. Nothing waits for this. */
export function getHostReady(pdsUrl: string): void {
  hosts(pdsUrl).catch(() => {});
}
