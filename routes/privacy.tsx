import LegalPage from "../components/LegalPage.tsx";
import { buildAccountMenuProps } from "../lib/account-menu-props.ts";
import { define } from "../utils.ts";

export const handler = define.handlers({
  GET(ctx) {
    ctx.state.pageMeta = {
      title: "Privacy Policy — Atmosphere Account",
      description:
        "How Atmosphere Account handles account identifiers, public activity, OAuth sessions, cookies, and service data.",
      canonicalUrl: new URL("/privacy", ctx.url.origin).href,
    };
    return ctx.render(
      <PrivacyPage account={buildAccountMenuProps(ctx.state)} />,
    );
  },
});

export function PrivacyPage(
  { account }: {
    account: ReturnType<typeof buildAccountMenuProps>;
  },
) {
  return (
    <LegalPage
      account={account}
      title="Privacy Policy"
      summary="This policy explains what Atmosphere Account processes, why it is needed, where the AT Protocol fits, and the choices available to you."
    >
      <section>
        <h2>1. Scope</h2>
        <p>
          This policy covers atmosphereaccount.com, login.atmosphereaccount.com,
          and related Atmosphere Account services, including the host directory,
          account management pages, and Login with Atmosphere. It does not cover
          ATStore, independent apps, account hosts, personal data servers, or
          other sites you visit. Those services have their own privacy
          practices.
        </p>
      </section>

      <section>
        <h2>2. Information we process</h2>
        <h3>Account and profile information</h3>
        <p>
          We process AT Protocol identifiers such as your DID, handle, account
          host, and public profile information. When available, that can include
          a display name, description, and avatar from your Bluesky profile.
        </p>

        <h3>Authentication and account-selection information</h3>
        <p>
          We process session identifiers, OAuth grants issued to this service,
          the permissions attached to those grants, and signed account-selection
          state. A saved-accounts cookie can store your DID, handle, account
          host, and which profile picture to show, so this browser can offer
          that account again. We do not receive your account password; you enter
          it with your account host.
        </p>
        <p>
          When you choose an account in Login with Atmosphere, we tell the app
          which account you chose and do not keep a record of it. To pass your
          choice along, we hold your saved accounts, the app, and its return
          address while the picker is open. We delete your choice as soon as it
          is used, and anything left over within about a day. Choosing an
          account for an app, or creating one to use in apps, does not log you
          in to this site.
        </p>

        <h3>Content and activity</h3>
        <p>
          We process host profiles, host connections, login identities, and
          developer environments. We retain historical app listings, reviews,
          favorites, and reports from the former directory. Some of this
          information is intentionally public or is read from public AT Protocol
          records.
        </p>

        <h3>Operational and security information</h3>
        <p>
          We process request and response details needed to run and secure the
          service, such as timestamps, route information, error details, and
          rate-limit signals. An IP address may be processed transiently for
          abuse prevention; where a durable rate-limit or report-deduplication
          key is needed, the service stores a salted hash rather than the raw IP
          address.
        </p>
        <p>
          When you choose contact-email verification for an account host, we
          read the contact address and server DID published by that host’s PDS.
          The address is used to deliver the short-lived verification message;
          the service stores a keyed fingerprint and verification evidence,
          rather than the address or verification token, with the resulting host
          claim. A DNS recovery attempt can trigger a security notice only when
          the PDS still publishes the contact address recorded, as a keyed
          fingerprint, for the original email claim.
        </p>
      </section>

      <section>
        <h2>3. How we use information</h2>
        <p>We use this information to:</p>
        <ul>
          <li>authenticate you and keep your session working;</li>
          <li>
            display host profiles and the app identity you see when signing in;
          </li>
          <li>
            let you select an account and return that selection securely to a
            requesting app;
          </li>
          <li>
            verify app, host, domain, and developer-environment ownership;
          </li>
          <li>
            prevent abuse, investigate reports, and protect the service; and
          </li>
          <li>diagnose faults and improve reliability and usability.</li>
        </ul>
        <p>Account cookies are used for service features, not advertising.</p>
      </section>

      <section>
        <h2>4. When information is shared</h2>
        <p>Information can be shared in these circumstances:</p>
        <ul>
          <li>
            <strong>Public records and directory pages.</strong>{" "}
            Public records may appear here and on other AT Protocol services.
            App discovery links take you to ATStore, which has its own privacy
            practices.
          </li>
          <li>
            <strong>Account hosts and requesting apps.</strong>{" "}
            We communicate with your host to authenticate you and perform
            actions you approve. Login with Atmosphere returns the requesting
            app a short-lived, signed account-selection result; it does not send
            that app your password or this service’s OAuth refresh token.
          </li>
          <li>
            <strong>Bluesky.</strong>{" "}
            Profile pictures load from Bluesky’s servers, and we use its search
            to suggest accounts as you type a handle.
          </li>
          <li>
            <strong>Infrastructure providers.</strong>{" "}
            Hosting, database, content-delivery, transactional-email, and
            security providers process information on our behalf to operate the
            service.
          </li>
          <li>
            <strong>Safety and legal requests.</strong>{" "}
            We may disclose information when reasonably necessary to protect
            people or the service, investigate abuse, comply with law, or
            respond to valid legal process.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Cookies and browser storage</h2>
        <p>
          Essential cookies keep you logged in, remember your locale, protect
          OAuth flows, and—if you have used an account in this browser—offer
          that account again. The signed saved-accounts cookie contains account
          identifiers and lasts for up to one year after you last log in or open
          Login here. It is not an account password or an OAuth token.
        </p>
        <p>
          Short-lived browser storage can preserve an unfinished form across an
          authorization redirect. To remove a saved account, log out if you are
          logged in, then open <a href="/signin">Login</a>{" "}
          and choose Edit. You can also choose Edit in the account picker, or
          clear this site’s data in your browser.
        </p>
      </section>

      <section>
        <h2>6. Retention and the open network</h2>
        <p>
          We retain information for as long as needed to operate the feature,
          keep the service secure, resolve disputes, and meet legal obligations.
          A login here lasts up to 30 days. When you log out of your last one,
          we delete the permission your account host gave us and tell the host
          we no longer need it. If that login expires instead, we delete the
          permission soon after, and your host may list this service until it
          expires there too. You can also revoke that permission at your account
          host.
        </p>
        <p>
          Public AT Protocol and ATStore records can be independently indexed,
          replicated, or archived. Deleting a record or listing from this site
          does not guarantee that every independent copy elsewhere on the
          network is deleted.
        </p>
      </section>

      <section>
        <h2>7. Your choices</h2>
        <p>You can:</p>
        <ul>
          <li>
            manage host profiles, login identities, and developer environments
            here. Use ATStore for current app listings, reviews, and favorites;
          </li>
          <li>
            remove saved accounts and clear cookies or browser storage;
          </li>
          <li>
            revoke this service’s OAuth grant through your account host; and
          </li>
          <li>
            ask a privacy question or request help with information controlled
            by this service using the contact address below.
          </li>
        </ul>
      </section>

      <section>
        <h2>8. Security</h2>
        <p>
          We use technical and organizational safeguards designed to protect the
          service, including signed and time-limited state, scoped OAuth
          permissions, access controls, request limits, and security logging. No
          system is perfectly secure, so keep your account host secure and
          report suspected vulnerabilities privately.
        </p>
      </section>

      <section>
        <h2>9. Changes and contact</h2>
        <p>
          We may update this policy as the service changes. The current version
          will remain available here with its effective date.
        </p>
        <p>
          Privacy questions can be sent to{` `}
          <a href="mailto:contact@atmosphereaccount.com">
            contact@atmosphereaccount.com
          </a>. Report security vulnerabilities through the{` `}
          <a href="https://github.com/jobiwanken0bi/atmosphere-account/security/advisories/new">
            private security advisory form
          </a>.
        </p>
        <p>
          See the <a href="/terms">Terms of Service</a>{" "}
          for the rules that apply when you use Atmosphere Account.
        </p>
      </section>
    </LegalPage>
  );
}
