# Login with Atmosphere in Next.js

For the App Router. Copy the files in this folder into your project, then:

1. **Register your app** at
   [atmosphereaccount.com/account/developer/apps](https://atmosphereaccount.com/account/developer/apps).
   Do this first: the picker doesn't open for public apps it doesn't know. You
   need a client ID (`https://app.example/oauth/client-metadata.json`) and a
   return address (`https://app.example/login/callback`). Put both in
   [`lib/atmosphere.ts`](lib/atmosphere.ts).
2. **Save the helper** next to it. It's one file with nothing to install:

   ```sh
   curl -o lib/atmosphere-login-server.js \
     https://login.atmosphereaccount.com/sdk/1.0.0/atmosphere-login-server.js
   ```
3. **Connect your own OAuth** in `lib/oauth.ts`. It needs one function that
   starts it and returns the address to send people to. With
   [`@atproto/oauth-client-node`](https://www.npmjs.com/package/@atproto/oauth-client-node):

   ```ts
   export const startOAuth = (did: string) => oauthClient.authorize(did);
   ```

| File                           | What it does                                          |
| ------------------------------ | ----------------------------------------------------- |
| `app/page.tsx`                 | The button, which is a link to `/login`               |
| `app/login/route.ts`           | Remembers this browser and opens the picker           |
| `app/login/callback/route.ts`  | Checks the answer and starts your OAuth               |

## Don't skip your own OAuth

The picker tells you which account someone chose. It doesn't prove that the
account is theirs. Only sign them in when your OAuth finishes, and check that the
`sub` it returns is the DID you started with.

## More than one server

The helper refuses a login it has already seen, but only remembers inside one
process. On several servers, which includes most serverless hosting, give
`createAtmosphereLogin` a `replayStore` they share. With Postgres:

```ts
replayStore: {
  async consume(id, expiresAtSec) {
    const added = await sql`
      insert into used_logins (id, expires_at)
      values (${id}, to_timestamp(${expiresAtSec}))
      on conflict do nothing returning id`;
    return added.length === 1;
  },
},
```

## On your own computer

Local addresses don't need registering. Use `http://127.0.0.1:3000`, not
`localhost`, and change both values in `lib/atmosphere.ts`:

```ts
clientId: "http://localhost/?redirect_uri=" +
  encodeURIComponent("http://127.0.0.1:3000/login/callback"),
returnUri: "http://127.0.0.1:3000/login/callback",
```
