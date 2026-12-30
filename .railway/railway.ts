import { defineRailway, github, project, service } from "railway/iac";

// Limit ownership to the application services. Storage, Postgres and
// environment variables are managed separately.
export const partial = "atmosphere-account";

export default defineRailway(() => {
  const atmosphereAccount = github("jobiwanken0bi/atmosphere-account");

  const indexer = service("indexer", {
    source: atmosphereAccount,
    build: {
      buildEnvironment: "V3",
      builder: "DOCKERFILE",
      dockerfilePath: "railway.indexer.Dockerfile",
      watchPatterns: [
        "/.dockerignore",
        "/deno.json",
        "/deno.lock",
        "/i18n/**",
        "/lexicons/**",
        "/lib/**",
        "/railway.indexer.Dockerfile",
        "/railway.indexer.json",
        "/scripts/migrate-db.ts",
        "/scripts/migrate-postgres.ts",
        "/scripts/prepare-postgres-release.ts",
        "/sql/**",
        "/utils.ts",
        "/worker/**",
      ],
    },
    start: "deno run -A --node-modules-dir=auto worker/indexer.ts",
    preDeploy: "deno task db:prepare:postgres",
    replicas: { "us-east4-eqdc4a": 1 },
    deploy: { restartPolicyType: "ALWAYS" },
  });
  const web = service("web", {
    source: atmosphereAccount,
    build: {
      buildEnvironment: "V3",
      builder: "DOCKERFILE",
      dockerfilePath: "railway.web.Dockerfile",
      watchPatterns: [
        "/.dockerignore",
        "/client.ts",
        "/components/**",
        "/deno.json",
        "/deno.lock",
        "/i18n/**",
        "/islands/**",
        "/lexicons/**",
        "/lib/**",
        "/main.ts",
        "/railway.web.Dockerfile",
        "/railway.web.json",
        "/routes/**",
        "/scripts/migrate-postgres.ts",
        "/scripts/prepare-postgres-release.ts",
        "/sql/**",
        "/static/**",
        "/utils.ts",
        "/vite.config.ts",
      ],
    },
    healthcheck: "/api/health/serving",
    preDeploy: "deno task db:prepare:postgres",
    replicas: { "us-east4-eqdc4a": 1 },
    deploy: {
      restartPolicyType: "ALWAYS",
      overlapSeconds: 30,
      drainingSeconds: 30,
    },
    domains: ["atmosphereaccount.com", "login.atmosphereaccount.com"],
  });
  const pdsInventory = service("pds-inventory", {
    source: atmosphereAccount,
    build: {
      buildEnvironment: "V3",
      builder: "DOCKERFILE",
      dockerfilePath: "railway.indexer.Dockerfile",
      watchPatterns: [
        "/.dockerignore",
        "/deno.json",
        "/deno.lock",
        "/i18n/**",
        "/lexicons/**",
        "/lib/**",
        "/railway.indexer.Dockerfile",
        "/railway.inventory.json",
        "/scripts/index-relay-pds-inventory.ts",
        "/scripts/migrate-db.ts",
        "/scripts/migrate-postgres.ts",
        "/scripts/prepare-postgres-release.ts",
        "/sql/**",
        "/utils.ts",
      ],
    },
    start: "deno task pds:index",
    preDeploy: "deno task db:prepare:postgres",
    replicas: { "us-east4-eqdc4a": 1 },
    deploy: { cronSchedule: "17 8 * * *", restartPolicyType: "NEVER" },
  });

  return project("Atmosphere Account", {
    variables: { managed: false },
    resources: [indexer, web, pdsInventory],
  });
});
