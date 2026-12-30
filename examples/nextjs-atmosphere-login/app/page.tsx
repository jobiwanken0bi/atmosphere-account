import Script from "next/script";
import { currentPerson } from "../lib/oauth";

export default async function Page(
  { searchParams }: { searchParams: Promise<{ login?: string }> },
) {
  const { login } = await searchParams;
  const person = await currentPerson();
  if (person) {
    return (
      <form method="post" action="/logout">
        <p>Logged in as {person.handle}</p>
        <button>Log Out</button>
      </form>
    );
  }
  return (
    <main>
      {login === "failed" && (
        <p role="alert">
          That didn’t work. Please try again. If you made an account, log in
          with it.
        </p>
      )}
      {/* Plain links, so they work before any script has loaded. */}
      <a href="/login" data-atmosphere-login>Login with Atmosphere</a>
      <a
        href="/signup"
        data-atmosphere-login="create"
        data-atmosphere-theme="light"
      >
        Create an Account
      </a>
      {/* This one skips the picker, so people can log in when it’s down. */}
      <form action="/login/handle">
        <label>
          Or enter your handle{" "}
          <input
            name="handle"
            autoComplete="username"
            spellCheck={false}
            required
          />
        </label>
        <button>Log In</button>
      </form>
      <Script
        src="https://login.atmosphereaccount.com/sdk/1.1.0/atmosphere-login.js"
        integrity="sha384-w9DpH8bVBXYCGoLyIJYxZdbjkpOp71285Zq+i0tNnj5AnY9C9FxWcZsYRr4rlDed"
        crossOrigin="anonymous"
      />
    </main>
  );
}
