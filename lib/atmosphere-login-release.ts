/** Written by `deno task login:release`. A released version never changes, so
 * an app can pin one and check its contents with the integrity value. */
export const LOGIN_SDK_RELEASE = {
  version: "1.0.1",
  integrity: {
    "atmosphere-login.js":
      "sha384-XcAltYo0WjRJpehHslQOEKu+3/WG8a208KrYpW4S9As8buWkUJqAjrV3LLAH1ucc",
    "atmosphere-login-server.js":
      "sha384-+qubCndfA649HswoNnFWZiT6BABKQq2ndabOycSWjjw+WyhxnbVIu5KfC871awYB",
  },
} as const;

export type LoginSdkFile = keyof typeof LOGIN_SDK_RELEASE.integrity;

export function loginSdkPath(file: LoginSdkFile): string {
  return `/sdk/${LOGIN_SDK_RELEASE.version}/${file}`;
}
