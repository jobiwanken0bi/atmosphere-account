import Script from "next/script";

export default function Page() {
  return (
    <main>
      {/* A plain link, so it works before any script has loaded. */}
      <a href="/login" data-atmosphere-login>Login with Atmosphere</a>
      <Script src="https://login.atmosphereaccount.com/atmosphere-login.js" />
    </main>
  );
}
