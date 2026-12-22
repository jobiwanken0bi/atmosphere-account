import { webSourceDigest } from "./web-source-digest.ts";

export interface BuildReleaseProvenance {
  gitSha: string | null;
  gitBranch: string | null;
  artifactDigest: string;
}

interface BuildReleaseProvenanceOptions {
  commandOutput?: (args: string[]) => Promise<string | null>;
  env?: (key: string) => string | undefined;
  sourceDigest?: () => Promise<string>;
}

export async function buildReleaseProvenance(
  options: BuildReleaseProvenanceOptions = {},
): Promise<BuildReleaseProvenance> {
  const runGit = options.commandOutput ?? gitCommandOutput;
  const env = options.env ?? readBuildEnv;
  const artifactDigest = await (options.sourceDigest ?? webSourceDigest)();
  const status = await runGit(["status", "--porcelain"]);
  const repositoryIsUnavailable = status === null;
  const worktreeIsClean = status === "";
  const gitSha = worktreeIsClean
    ? normalizeFullGitSha(
      await runGit(["rev-parse", "--verify", "HEAD^{commit}"]),
    )
    : null;

  const explicitSha = repositoryIsUnavailable
    ? normalizeFullGitSha(
      firstBuildEnv(env, [
        "ATMOSPHERE_BUILD_GIT_SHA",
        "GITHUB_SHA",
        "RAILWAY_GIT_COMMIT_SHA",
      ]),
    )
    : null;
  const rawBranch = worktreeIsClean
    ? await runGit(["rev-parse", "--abbrev-ref", "HEAD"])
    : null;
  const commandBranch = normalizeGitBranch(rawBranch);
  const explicitBranch = repositoryIsUnavailable
    ? normalizeGitBranch(
      firstBuildEnv(env, [
        "ATMOSPHERE_BUILD_GIT_BRANCH",
        "GITHUB_REF_NAME",
        "RAILWAY_GIT_BRANCH",
      ]),
    )
    : null;

  return {
    gitSha: gitSha ?? explicitSha,
    gitBranch: commandBranch ?? explicitBranch,
    artifactDigest,
  };
}

/**
 * The version Fresh adds to the address of every script, style and picture, so
 * browsers can keep them for a year. Fresh takes it from the Git commit, and
 * the Railway image has none. Fresh then makes up a random one twice, and what
 * was named with the first is downloaded again on every page. The digest covers
 * every file we ship, so this changes only when one of them does.
 */
export function assetVersion(artifactDigest: string): string {
  const version = /:([0-9a-f]{64})$/.exec(artifactDigest)?.[1];
  if (!version) throw new Error("the web source digest has no SHA-256 in it");
  return version.slice(0, 12);
}

function firstBuildEnv(
  env: (key: string) => string | undefined,
  keys: string[],
): string | null {
  for (const key of keys) {
    const value = env(key)?.trim();
    if (value) return value;
  }
  return null;
}

function normalizeFullGitSha(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return /^[0-9a-f]{40}$/.test(normalized) ? normalized : null;
}

function normalizeGitBranch(value: string | null): string | null {
  if (!value) return null;
  const normalized = value.trim();
  if (
    !normalized || normalized === "HEAD" || normalized.length > 128 ||
    /\s/.test(normalized)
  ) return null;
  return normalized;
}

async function gitCommandOutput(args: string[]): Promise<string | null> {
  try {
    const output = await new Deno.Command("git", {
      args,
      stdout: "piped",
      stderr: "null",
    }).output();
    if (!output.success) return null;
    return new TextDecoder().decode(output.stdout).trim();
  } catch {
    return null;
  }
}

function readBuildEnv(key: string): string | undefined {
  try {
    return Deno.env.get(key);
  } catch {
    return undefined;
  }
}
