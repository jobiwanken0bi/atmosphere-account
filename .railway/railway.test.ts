import { createRailwayContext, project } from "railway/iac";
import config, { partial } from "./railway.ts";

Deno.test("Railway manages only the apps and matches each release manifest", async () => {
  const definition = await config(
    createRailwayContext({ environment: "production" }),
    project,
  );
  const services = definition.resources?.flat() ?? [];
  const manifests = new Map([
    ["web", "web"],
    ["indexer", "indexer"],
    ["pds-inventory", "inventory"],
  ]);
  if (
    partial !== "atmosphere-account" ||
    definition.variables?.managed !== false ||
    services.length !== manifests.size
  ) {
    throw new Error("Unexpected Railway ownership or variable policy");
  }
  for (const service of services) {
    const suffix = manifests.get(service.name);
    if (
      service.type !== "service" || !suffix || service.variables ||
      service.volumeMounts || service.volumeAttachments
    ) {
      throw new Error(
        `Unexpected Railway resource or binding: ${service.name}`,
      );
    }
    manifests.delete(service.name);
    const path = `railway.${suffix}.json`;
    const manifest = JSON.parse(
      await Deno.readTextFile(new URL("../" + path, import.meta.url)),
    );
    for (const key of ["dockerfilePath", "builder", "watchPatterns"] as const) {
      if (
        JSON.stringify(service.build?.[key]) !==
          JSON.stringify(manifest.build[key])
      ) {
        throw new Error(`${service.name} must match ${path} build.${key}`);
      }
    }
    for (
      const key of [
        "healthcheckPath",
        "overlapSeconds",
        "drainingSeconds",
      ] as const
    ) {
      if (service.deploy?.[key] !== manifest.deploy[key]) {
        throw new Error(`${service.name} must match ${path} deploy.${key}`);
      }
    }
    if (
      JSON.stringify(service.deploy?.preDeployCommand) !==
        JSON.stringify([manifest.deploy.preDeployCommand])
    ) {
      throw new Error(`${service.name} must match ${path} pre-deploy command`);
    }
  }
});
