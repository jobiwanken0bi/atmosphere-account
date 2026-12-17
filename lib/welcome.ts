/**
 * Where people land after creating an account to use in apps. They aren't logged
 * in to this site, because there's nothing here they'd need that for.
 */
export const WELCOME_PATH = "/welcome";

/** Whether coming back from a host should log someone in to this site. */
export function logsInHere(
  result: {
    continuation?: string;
    mode?: string;
    returnTo?: string | null;
  },
): boolean {
  return result.continuation !== "login_selection" &&
    !(result.mode === "create" && result.returnTo === WELCOME_PATH);
}
