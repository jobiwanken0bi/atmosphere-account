import {
  assertEquals,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { renderToString } from "preact-render-to-string";
import type { AccountHost } from "../../lib/account-hosts.ts";
import type { DirectoryEntityAppLink } from "../../lib/directory-entity-links.ts";
import { AppsHostsPage, ManagedHostCard, redirect } from "./apps-hosts.tsx";

const APP = { id: "app-one", slug: "skywriter.example", name: "Skywriter" };
const HOST = {
  host: "pds.example.social",
  displayName: "Example PDS",
  avatarUrl: null,
  matchPatterns: [],
} as unknown as AccountHost;

const PENDING_LINK = {
  host: HOST.host,
  appListingId: APP.id,
  relationship: "same_operator",
  status: "pending",
  source: "claimed",
  hostOwnerDid: "did:plc:host",
  appOwnerDid: "did:plc:owner",
  hostApprovedAt: Date.now(),
  appApprovedAt: null,
  createdAt: Date.now(),
  updatedAt: Date.now(),
  appSlug: APP.slug,
  appName: APP.name,
  hostDisplayName: HOST.displayName,
} satisfies DirectoryEntityAppLink;

const ACCOUNT = {
  user: { did: "did:plc:owner", handle: "owner.example" },
  hasManagedAppProfile: true,
  hasManagedHostProfiles: false,
  hasManagedProfiles: true,
  accountType: "project" as const,
  avatarUrl: null,
  publicProfileHandle: null,
  accountHost: null,
  rememberedAccounts: [],
};

Deno.test("host settings show only owned hosts and optional local login identity", () => {
  for (const loginName of ["Skywriter", null]) {
    const html = renderToString(
      <AppsHostsPage
        account={ACCOUNT}
        hosts={[HOST]}
        hostLinks={{}}
        loginName={loginName}
      />,
    );
    assertStringIncludes(html, "Manage account hosts");
    assertStringIncludes(html, 'href="/hosts/pds.example.social/manage"');
    assertEquals(
      html.includes('href="/account/developer/apps"'),
      Boolean(loginName),
    );
    assertEquals(html.includes('href="/apps/'), false);
    assertEquals(html.includes("Your managed apps"), false);
    assertStringIncludes(html, 'href="https://atstore.fyi/"');
  }
  assertEquals(redirect("/account").headers.get("cache-control"), "no-store");
});

Deno.test("managed profile card actions align as full touch targets", async () => {
  const styles = await Deno.readTextFile(
    new URL("../../static/assets/pages.css", import.meta.url),
  );
  assertStringIncludes(
    styles,
    `.account-product-actions a,
.account-products-login-list a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2.75rem;`,
  );
  assertStringIncludes(
    styles,
    `.account-product-actions .account-product-action--primary {`,
  );
  assertStringIncludes(
    styles,
    `.account-product-actions {
    display: grid;
    grid-template-columns: minmax(0, 1fr);`,
  );
});

Deno.test("pending relationships are never described as connected", () => {
  const hostHtml = renderToString(
    <ManagedHostCard host={HOST} links={[PENDING_LINK]} />,
  );

  assertStringIncludes(hostHtml, "1 pending app");
  assertStringIncludes(hostHtml, `Pending: ${APP.name}`);
  assertEquals(hostHtml.includes("connected app"), false);
});
