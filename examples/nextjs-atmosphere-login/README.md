# Login with Atmosphere in Next.js

A whole login for the App Router: the picker, new accounts, your own AT Protocol
OAuth, a session and logging out. It runs on your computer with nothing to
register.

1. Copy `app` and `lib` into your project. If your project keeps `app` inside
   `src`, put `lib` there too.
2. Add the OAuth library, and the helper that checks the picker's answer:

   ```sh
   npm install @atproto/oauth-client-node
   curl -o lib/atmosphere-login-server.js \
     https://login.atmosphereaccount.com/sdk/1.1.0/atmosphere-login-server.js
   # Prints this value back if it's the file we published
   openssl dgst -sha384 -binary lib/atmosphere-login-server.js | openssl base64 -A |
     grep -xF fIoXLSyJBmuBI6he1hSLQJEoA39+C7/Luwm5S6q3llhNviqgSExOHBysN01QcFjg
   ```
3. Start it, then open `http://127.0.0.1:3000`, not `localhost`:

   ```sh
   npx next dev -H 127.0.0.1
   ```

| File                                      | What it does                                         |
| ----------------------------------------- | ---------------------------------------------------- |
| `app/page.tsx`                            | The buttons, or who's logged in                      |
| `app/login/route.ts`                      | Remembers this browser and opens the picker          |
| `app/signup/route.ts`                     | The same, for making a new account                   |
| `app/login/callback/route.ts`             | Checks who they chose and starts your OAuth          |
| `app/login/handle/route.ts`               | Starts your OAuth from a handle, without the picker  |
| `app/oauth/callback/route.ts`             | Finishes your OAuth. The only place anyone logs in   |
| `app/oauth/client-metadata.json/route.ts` | What hosts read about your app once it's online      |
| `app/oauth/jwks.json/route.ts`            | Your app's public key                                |
| `app/logout/route.ts`                     | Ends the session, and your access at their host      |
| `lib/oauth.ts`                            | Your OAuth client, and where logins are kept         |
| `lib/atmosphere.ts`                       | The picker's setup                                   |

The [full guide](https://atmosphereaccount.com/docs/nextjs) has the checks to
run, [the rules you can't skip](https://atmosphereaccount.com/docs/atmosphere-login#rules)
and [how to put it online](https://atmosphereaccount.com/docs/atmosphere-login#go-live).
