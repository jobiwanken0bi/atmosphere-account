import { defineConfig } from "vite";
import { fresh } from "@fresh/plugin-vite";
import {
  assetVersion,
  buildReleaseProvenance,
} from "./lib/build-release-provenance.ts";

const provenance = await buildReleaseProvenance();

/** The last place Fresh looks before it asks Git, so a commit in CI still wins. */
if (!Deno.env.get("CI_COMMIT_SHA")) {
  Deno.env.set("CI_COMMIT_SHA", assetVersion(provenance.artifactDigest));
}

/** What starts an island up: Fresh's client, Preact and signals. */
const ISLAND_RUNTIME =
  /fresh:client-entry|\/@fresh\/core\/[^/]+\/src\/(?:runtime\/(?:client|shared)|jsonify\/)|\/preact\/(?:dist|hooks|jsx-runtime)\/|\/@preact\/signals(?:-core)?\//;

export default defineConfig({
  define: {
    __ATMOSPHERE_ARTIFACT_GIT_SHA__: JSON.stringify(provenance.gitSha),
    __ATMOSPHERE_ARTIFACT_GIT_BRANCH__: JSON.stringify(
      provenance.gitBranch,
    ),
    __ATMOSPHERE_ARTIFACT_DIGEST__: JSON.stringify(provenance.artifactDigest),
  },
  build: {
    rollupOptions: {
      external: ["sharp", "@libsql/client"],
    },
  },
  environments: {
    client: {
      build: {
        rollupOptions: {
          output: {
            /**
             * Every page with an island needs all of these. Left alone they
             * become six files that the browser only hears about once it has
             * read another, which costs a slow phone a second round trip.
             */
            manualChunks: (id) =>
              ISLAND_RUNTIME.test(id.replaceAll("\\", "/"))
                ? "client-entry"
                : undefined,
          },
        },
      },
    },
  },
  ssr: {
    /**
     * Load native dependencies from their installed packages. Bundling
     * Sharp can break its semver cycle and bundling libSQL loses the
     * platform binding required by local file databases.
     */
    external: ["sharp", "@libsql/client"],
  },
  plugins: [
    fresh(),
    {
      // Fresh asks for each entry file to export exactly what its source does.
      // Relax that, or the shared runtime is split off behind an empty file.
      name: "atmosphere-one-client-runtime",
      enforce: "post",
      apply: "build",
      config: () => ({
        environments: {
          client: {
            build: {
              rollupOptions: { preserveEntrySignatures: "allow-extension" },
            },
          },
        },
      }),
    },
    {
      name: "atmosphere-fresh-island-dev-imports",
      apply: "serve",
      enforce: "post",
      transformIndexHtml(html) {
        /**
         * Fresh's dev SSR currently emits inline module imports like
         * `from "fresh-island::AccountMenu.tsx"`. The Vite dev server can
         * serve those modules at `/@id/fresh-island::...`, but browsers try
         * to resolve the bare `fresh-island::` scheme directly and block it.
         * This keeps local island hydration working without affecting builds.
         */
        return html.replaceAll(
          /from "fresh-island::([^"]+)"/g,
          'from "/@id/fresh-island::$1"',
        );
      },
    },
  ],
  server: {
    /** Match local OAuth / site URL defaults; fail fast if another dev server is still bound. */
    port: 5173,
    strictPort: true,
    /** Disable browser caching during dev so every save is reflected on the next request
     *  without needing a hard refresh. Vite HMR still applies in-place for CSS and islands. */
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
      "Access-Control-Allow-Origin": "*",
    },
    /** Make sure HMR uses the same port so client/server stay in sync. */
    hmr: { port: 5173 },
    /** Reload the page when files outside the JS module graph change (e.g. assets/*.css
     *  imports, server route files). */
    watch: { usePolling: false },
  },
});
