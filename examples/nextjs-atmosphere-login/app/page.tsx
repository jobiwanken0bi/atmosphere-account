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
        <p role="alert">That login didn’t work. Please try again.</p>
      )}
      {/* A plain link, so it works before any script has loaded. */}
      <a href="/login" data-atmosphere-login>Login with Atmosphere</a>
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
        src="https://login.atmosphereaccount.com/sdk/1.0.1/atmosphere-login.js"
        integrity="sha384-XcAltYo0WjRJpehHslQOEKu+3/WG8a208KrYpW4S9As8buWkUJqAjrV3LLAH1ucc"
        crossOrigin="anonymous"
      />
    </main>
  );
}
