/** Written by `deno task login:release`. A released version never changes, so
 * an app can pin one and check its contents with the integrity value. */
export const LOGIN_SDK_RELEASE = {
  version: "1.1.0",
  integrity: {
    "atmosphere-login.js":
      "sha384-w9DpH8bVBXYCGoLyIJYxZdbjkpOp71285Zq+i0tNnj5AnY9C9FxWcZsYRr4rlDed",
    "atmosphere-login-server.js":
      "sha384-fIoXLSyJBmuBI6he1hSLQJEoA39+C7/Luwm5S6q3llhNviqgSExOHBysN01QcFjg",
  },
} as const;

export type LoginSdkFile = keyof typeof LOGIN_SDK_RELEASE.integrity;

export function loginSdkPath(file: LoginSdkFile): string {
  return `/sdk/${LOGIN_SDK_RELEASE.version}/${file}`;
}
