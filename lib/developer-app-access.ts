import { withDb } from "./db.ts";
import {
  LoginRequestError,
  normalizeLoginIdentityUrl,
} from "./atmosphere-login.ts";
import { validLoginName, writeLoginIdentity } from "./login-identity.ts";

export interface IdentityFields {
  name: string;
  homepage: string;
  logo: string;
  version: string;
  owner: string;
}

export async function saveDeveloperIdentity(
  ownerDid: string,
  fields: IdentityFields,
) {
  const edit = validateDeveloperIdentity(ownerDid, fields);
  const saved = await withDb((c) => writeLoginIdentity(c, ownerDid, edit));
  if (!saved) {
    throw new LoginRequestError(
      "This identity changed or is unavailable. Reload your developer settings before saving.",
      409,
    );
  }
}

export function validateDeveloperIdentity(
  ownerDid: string,
  fields: IdentityFields,
) {
  if (!ownerDid.startsWith("did:") || fields.owner !== ownerDid) {
    throw new LoginRequestError(
      "Your signed-in account changed. Reload before saving.",
      409,
    );
  }
  const name = fields.name.trim();
  if (!validLoginName(name)) {
    throw new LoginRequestError(
      "Use a name of 1 to 80 characters without control characters.",
    );
  }
  const expectedVersion = fields.version ? Number(fields.version) : null;
  if (
    expectedVersion !== null &&
    (!Number.isSafeInteger(expectedVersion) || expectedVersion <= 0)
  ) {
    throw new LoginRequestError("Reload your identity before saving.", 409);
  }
  return {
    name,
    expectedVersion,
    homepage: normalizeLoginIdentityUrl(fields.homepage, "Homepage"),
    logoUri: normalizeLoginIdentityUrl(fields.logo, "Logo URL"),
  };
}
