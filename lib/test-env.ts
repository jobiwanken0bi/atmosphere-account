/** Run part of a test with these environment variables, then put back whatever
 * was there. */
export async function withEnv(
  values: Record<string, string>,
  run: () => Promise<void>,
): Promise<void> {
  const before = Object.keys(values).map((name) =>
    [name, Deno.env.get(name)] as const
  );
  for (const [name, value] of Object.entries(values)) Deno.env.set(name, value);
  try {
    await run();
  } finally {
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}
