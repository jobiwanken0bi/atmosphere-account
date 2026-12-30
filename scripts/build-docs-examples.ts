/** Copies the example apps into the docs, so what people paste is what we test.
 * Run `deno task docs:examples` after changing anything in `examples/`. */
const FILES = [
  "node-atmosphere-login/server.js",
  "nextjs-atmosphere-login/lib/oauth.ts",
  "nextjs-atmosphere-login/lib/atmosphere.ts",
  "nextjs-atmosphere-login/app/login/route.ts",
  "nextjs-atmosphere-login/app/signup/route.ts",
  "nextjs-atmosphere-login/app/login/callback/route.ts",
  "nextjs-atmosphere-login/app/login/handle/route.ts",
  "nextjs-atmosphere-login/app/oauth/callback/route.ts",
  "nextjs-atmosphere-login/app/oauth/client-metadata.json/route.ts",
  "nextjs-atmosphere-login/app/oauth/jwks.json/route.ts",
  "nextjs-atmosphere-login/app/logout/route.ts",
  "nextjs-atmosphere-login/app/page.tsx",
  "python-atmosphere-login/login.py",
];

export async function docsExamplesModule(): Promise<string> {
  const entries = await Promise.all(FILES.map(async (file) => {
    const url = new URL(`../examples/${file}`, import.meta.url);
    const code = (await Deno.readTextFile(url)).trimEnd();
    return `  ${JSON.stringify(file)}: ${JSON.stringify(code)},`;
  }));
  return `// deno-fmt-ignore-file
/** Written by \`deno task docs:examples\` from \`examples/\`. Edit it there. */
export const DOCS_EXAMPLES = {
${entries.join("\n")}
} as const;
`;
}

if (import.meta.main) {
  await Deno.writeTextFile(
    new URL("../lib/docs-examples.ts", import.meta.url),
    await docsExamplesModule(),
  );
}
