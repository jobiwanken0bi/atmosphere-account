import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { docsPages, getDocsPage } from "./platform-docs.ts";

Deno.test("first-time app setup CTAs open Developer settings", () => {
  const getStarted = requiredPage("get-started");
  const loginGuide = requiredPage("atmosphere-login");
  const registrationGuide = requiredPage("register-app");
  const productionGuide = requiredPage("production-checklist");

  assertEquals(getStarted.secondaryCta?.href, "/account/developer/apps");
  assertEquals(loginGuide.primaryCta?.href, "/account/developer/apps");
  assertEquals(registrationGuide.primaryCta?.href, "/account/developer/apps");
  assertEquals(productionGuide.primaryCta?.href, "/account/developer/apps");
});

Deno.test("registration guide explains how to create a login identity", () => {
  const guide = requiredPage("atmosphere-login");
  const registration = guide.sections.find((section) =>
    section.id === "register-app"
  );
  if (!registration) throw new Error("register-app section missing");
  const entry = registration.blocks.find((block) => block.type === "endpoint");
  if (!entry || entry.type !== "endpoint") {
    throw new Error("registration entry point missing");
  }

  assertEquals(entry.path, "/account/developer/apps");
  assertStringIncludes(entry.body, "login identity");
  assertStringIncludes(entry.body, "Developer settings");
});

Deno.test("registration docs derive identity and limit recommended hosts to the app's own", () => {
  const login = JSON.stringify(requiredPage("atmosphere-login"));
  const registration = JSON.stringify(requiredPage("register-app"));

  assertStringIncludes(
    login,
    "name, homepage, and logo from that identity",
  );
  assertStringIncludes(login, "a joinable host managed by the same DID");
  assertStringIncludes(registration, "Edit this in Developer settings");
  assertStringIncludes(registration, "joinable and managed by the app DID");
  assertEquals(`${login}${registration}`.includes("app-host"), false);
  assertEquals(
    registration.includes(
      "Create a development or production app registration with a name",
    ),
    false,
  );
});

Deno.test("the guide to staying logged in shows a client hosts will trust", () => {
  const guide = requiredPage("stay-logged-in");
  const code = guide.sections.flatMap(({ blocks }) => blocks)
    .filter((block) => block.type === "code");
  const metadata = JSON.parse(
    code.find(({ language }) => language === "json")!.code,
  );
  assertEquals(metadata.token_endpoint_auth_method, "private_key_jwt");
  assertEquals(metadata.grant_types.includes("refresh_token"), true);
  assertStringIncludes(code.at(-1)!.code, "oauthClient.revoke(did)");
  assertEquals(
    requiredPage("oauth-handoff").nextSteps?.[0].href,
    "/docs/stay-logged-in",
  );
});

Deno.test("public docs use the Login with Atmosphere product name", () => {
  const docs = JSON.stringify(docsPages);
  assertStringIncludes(docs, "Login with Atmosphere");
  assertEquals(docs.includes("Atmosphere Login"), false);
  assertEquals(docs.includes("Continue with Atmosphere"), false);
  assertEquals(docs.includes("Sign in with Atmosphere account"), false);
});

function requiredPage(slug: string) {
  const page = getDocsPage(slug);
  if (!page) throw new Error(`${slug} docs page missing`);
  return page;
}

Deno.test("discovery links externally and sign-in setup never requires a catalog", () => {
  assertEquals(
    requiredPage("app-records").primaryCta?.href,
    "https://atstore.fyi/",
  );
  assertStringIncludes(
    JSON.stringify(requiredPage("atmosphere-login")),
    "without an ATStore listing",
  );
  assertEquals(JSON.stringify(docsPages).includes('"/apps"'), false);
});
