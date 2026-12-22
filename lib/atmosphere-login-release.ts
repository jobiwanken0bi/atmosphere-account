/** Written by `deno task login:release`. A released version never changes, so
 * an app can pin one and check its contents with the integrity value. */
export const LOGIN_SDK_RELEASE = {
  version: "1.0.0",
  integrity: {
    "atmosphere-login.js":
      "sha384-7SHusQhAkYBCqOl/E3n4/cdGPy3Slj3lOtBaAsumgxt7bq86U3HPO0hwF7hiICq/",
    "atmosphere-login-server.js":
      "sha384-Xlc8yBT6AYZ5ce4WqPjfTHPZfPM5D/wFzPorMUokifaDoYSH2sdhKfbTmm6RsjdP",
  },
} as const;

export type LoginSdkFile = keyof typeof LOGIN_SDK_RELEASE.integrity;

export function loginSdkPath(file: LoginSdkFile): string {
  return `/sdk/${LOGIN_SDK_RELEASE.version}/${file}`;
}
