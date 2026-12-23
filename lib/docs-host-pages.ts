import type { DocsOrigins, DocsPage } from "./platform-docs.ts";

export function hostDocsPages({ site }: DocsOrigins): DocsPage[] {
  return [
    {
      slug: "host-dashboard",
      group: "Hosts",
      navTitle: "List your host",
      title: "Connect your account host",
      description:
        "Claim your page in the host directory, and send people from there to the account page you run.",
      primaryCta: { label: "Claim Your Host", href: "/hosts/claim" },
      secondaryCta: { label: "Host Directory", href: "/hosts" },
      sections: [
        {
          id: "directory",
          title: "Claim your host",
          intro:
            "This proves the listing is yours. After that you can edit it here, and we publish the two records below for you.",
          blocks: [
            {
              type: "steps",
              items: [
                {
                  title: "Find it",
                  body:
                    "Open [Claim Your Host](/hosts/claim) and enter its address.",
                },
                {
                  title: "Log in as the host",
                  body:
                    "Use the Atmosphere account that represents it. That account owns the listing.",
                },
                {
                  title: "Add your addresses",
                  body:
                    "Save your PDS, your account page, and where people sign up and get help.",
                },
              ],
            },
          ],
        },
        {
          id: "boundary",
          title: "You stay in charge of accounts",
          intro:
            "Passwords, devices, connected apps, keys, backups, moving and deleting an account all happen on your account page. This site only links to it.",
          blocks: [
            {
              type: "paragraph",
              body:
                "If you don’t have an account page yet, AT Protocol has [a guide to building one](https://atproto.com/guides/account-management).",
            },
          ],
        },
        {
          id: "service-record",
          title: "The service record",
          intro:
            "`account.atmosphere.host.service`, published by the account that represents your host.",
          blocks: [
            {
              type: "table",
              columns: ["Field", "What to put"],
              rows: [
                ["`serviceEndpoint`", "Your PDS, as an HTTPS origin."],
                [
                  "`accountManagementUrl`",
                  "A working account page, usually `/account` on your PDS. Never your marketing homepage. Without it, your page here only has a link if we’ve already found one.",
                ],
                ["`signup`", "Whether people can join, and where."],
              ],
            },
            {
              type: "code",
              language: "json",
              caption: "account.atmosphere.host.service",
              code: `{
  "host": "host.example",
  "displayName": "Example Host",
  "serviceEndpoint": "https://pds.host.example",
  "accountManagementUrl": "https://pds.host.example/account",
  "signup": {
    "status": "account.atmosphere.host.defs#signupOpen",
    "url": "https://host.example/signup"
  },
  "createdAt": "2026-06-26T00:00:00.000Z"
}`,
            },
          ],
        },
        {
          id: "profile-record",
          title: "The profile record",
          intro:
            "`account.atmosphere.host.profile` is what people read when they’re choosing a host, so write it for them.",
          blocks: [
            {
              type: "code",
              language: "json",
              caption: "account.atmosphere.host.profile",
              code: `{
  "name": "Example Host",
  "description": "A friendly account host for builders and small communities.",
  "avatar": {
    "ref": { "$link": "bafk..." },
    "mimeType": "image/png"
  },
  "links": [
    { "uri": "https://host.example", "label": "Website" },
    { "uri": "https://host.example/support", "label": "Support" }
  ],
  "createdAt": "2026-06-26T00:00:00.000Z"
}`,
            },
          ],
        },
      ],
    },
    {
      slug: "conformance",
      group: "Hosts",
      navTitle: "Compatibility badge",
      title: "Get a compatibility badge",
      description:
        "Optional. Publish a file that says what your account page supports, and check it before you ask for the badge.",
      sections: [
        {
          id: "manifest",
          title: "Publish the file",
          intro:
            "Put it at `/.well-known/atmosphere-host-dashboard.json` on your host. It only describes your account page, and gives this site no control over accounts.",
          blocks: [
            {
              type: "paragraph",
              body:
                "Start from [the example](/examples/atmosphere-host-dashboard.example.json), and check it against [the schema](/atmosphere-host-dashboard.schema.json). Give each capability one of these states.",
            },
            {
              type: "table",
              columns: ["State", "Meaning"],
              rows: [
                ["`supported`", "It works in a standard way."],
                ["`host_owned`", "You have it, but not in a standard way yet."],
                ["`planned`", "It’s coming. We don’t show it as available."],
                ["`unknown`", "You don’t know, or would rather not say."],
              ],
            },
            {
              type: "table",
              columns: ["Capability", "What it covers"],
              rows: [
                ["`accountOverview`", "Profile, handle, DID and host."],
                [
                  "`connectedApps`",
                  "Apps they’ve let in, and what each can do.",
                ],
                ["`devices`", "Active sessions, devices and saved login keys."],
                ["`password`", "Changing and resetting it, and other ways in."],
                ["`accountDeletion`", "Pausing and deleting an account."],
                ["`rotationKeys`", "Recovery and rotation keys."],
                ["`repoExport`", "A signed copy of their data."],
                ["`blobExport`", "A copy of their pictures and videos."],
                [
                  "`backupStatus`",
                  "Whether backups are healthy and can be restored.",
                ],
                ["`restore`", "Restoring from a backup."],
                ["`migration`", "Moving to another host."],
                ["`support`", "Help, terms, privacy and contact pages."],
              ],
            },
          ],
        },
        {
          id: "api",
          title: "Check it",
          blocks: [
            {
              type: "endpoint",
              method: "GET",
              path: "/api/hosts/dashboard/validate?host=host.example",
              body: "Reads the file you’ve published and checks it.",
            },
            {
              type: "endpoint",
              method: "POST",
              path: "/api/hosts/dashboard/validate?host=host.example",
              body:
                "Checks the JSON you send, so you can test before you publish.",
            },
            {
              type: "code",
              language: "sh",
              caption: "Check a file on your computer",
              code: `curl -X POST \\
  "${site}/api/hosts/dashboard/validate?host=host.example" \\
  -H "content-type: application/json" \\
  --data-binary @manifest.json`,
            },
            {
              type: "code",
              language: "json",
              caption: "What comes back",
              code: `{
  "ok": false,
  "manifest": null,
  "issues": [
    {
      "severity": "error",
      "path": "$.capabilities.connectedApps.state",
      "message": "Capability state must be supported, host_owned, planned, or unknown."
    }
  ]
}`,
            },
            {
              type: "paragraph",
              body:
                "An `error` stops you getting the badge. A `warning` is worth tidying up.",
            },
          ],
        },
        {
          id: "badge",
          title: "How the badge works",
          blocks: [
            {
              type: "paragraph",
              body:
                "We show it once the file, your account page and your PDS all pass. A result lasts seven days, then we check again. You don’t need a badge to be in the directory: a host only has to be reachable and open about being public.",
            },
          ],
        },
      ],
    },
  ];
}
