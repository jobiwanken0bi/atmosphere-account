import type { ComponentChildren, VNode } from "preact";
import type { Locale } from "../locales.ts";

/**
 * Canonical English catalog. The shape exported here defines the `Messages`
 * type that every other locale must satisfy, so adding a key to English
 * automatically requires translating it everywhere else (TS enforced).
 *
 * Conventions:
 *   - Plain strings for short labels.
 *   - String arrays for body paragraphs without inline markup.
 *   - Render functions returning JSX for paragraphs that contain inline
 *     elements (<strong>, <a>, embedded icons, etc). Translators reproduce
 *     the function with the same call signature.
 */
const en = {
  meta: {
    title: "Atmosphere Account — The last social account you’ll ever need.",
    description:
      "Already use Bluesky, Blacksky, Spark, Tangled, or another AT Protocol service? You already have an Atmosphere account.",
    ogTitle: "Atmosphere Account",
    ogDescription:
      "One account for all your apps. Yours to keep, wherever you go.",
    ogImageAlt: "Atmosphere Account — sky, glass clouds, and hero headline",
  },

  nav: {
    skip: "Skip to main content",
    logoAlt: "Atmosphere",
    brand: "Atmosphere",
    explore: "Apps",
    hosts: "Hosts",
    apps: "Apps",
    docs: "Docs",
    protocol: "Protocol",
    account: {
      menuLabel: "Account menu",
      signedInAs: "Signed in as",
      signedOut: "Signed out",
      chooseAccount: "Choose account",
      chooseSavedAccounts: (count: number): string =>
        `Choose from ${count} saved accounts`,
      continueAs: (handle: string): string => `Continue as @${handle}`,
      continue: "Continue",
      accountOptions: "Account options",
      savedAccountHint:
        "You’re signed out. Continue with an account saved on this device.",
      signIn: "Login with Atmosphere",
      hostedBy: (host: string): string => `Hosted by ${host}`,
      manageAccount: "Manage account",
      managedProducts: "Hosts and login",
      signOut: "Sign out",
      avatarAlt: "Account",
      switchHeading: "Switch account",
      yourAccounts: "Saved accounts",
      switchTo: (handle: string): string => `Switch to @${handle}`,
      addAccount: "Add another account",
      useAnotherAccount: "Use another account",
      forget: "Forget",
      forgetConfirm: (handle: string): string =>
        `Forget @${handle} on this device? You’ll need to sign in again to switch back.`,
    },
  },

  hero: {
    learn: "How it works",
    headline: (): VNode => (
      <>
        The last social account <br />
        <em>you’ll ever need.</em>
      </>
    ),
    subhead: "One account for all your apps. Yours to keep, wherever you go.",
  },

  social: {
    name: "You",
    handle: "@you.bsky.social",
    playing: "On repeat",
    pausePhone: "Pause the flip phone",
    pauseGlobe: "Pause the spinning globe",
    pauseMaxwell: "Pause the spinning cat",
    track: "Late Checkout",
    found: "found you here too!",
    hi: "heyyy ✌︎",
    post: "i miss when the internet felt like this",
    caption: "last wave of the day",
    followed: "3 new followers",
    bio: "taking photos, making playlists, saying hi to dogs.",
    following: "Following",
    followers: "Followers",
    domain: "you.com",
    familiarFaces: "3 friends here",
    welcome: "welcome!",
    photos: "Photos",
    feed: "Feed",
    journal: "Journal",
    photoAlt: "A surfer catching a turquoise wave at sunset.",
    views: "Preview in different apps",
    album: "Summer on film",
    title: "One more before dark",
    reply: "that sky!!",
    shared: "Shared a photo",
  },

  whatIs: {
    heading: "What is the Atmosphere?",
    paragraphs: [
      (): VNode => (
        <>
          The Atmosphere is a new open network of apps and services that all
          work together. Instead of every app being its own walled garden,
          Atmosphere apps share a common foundation — so you only need{" "}
          <strong>one account</strong> to use them all.
        </>
      ),
      (): VNode => (
        <>
          Your <strong>Atmosphere Account</strong>{" "}
          is your passport to this entire ecosystem. One account unlocks every
          app — no more creating new logins, no more losing your stuff when you
          switch. Sign in once, and you’re home everywhere.
        </>
      ),
      (): VNode => (
        <>
          The Atmosphere isn’t owned or controlled by any single big-tech
          company. This isn’t just another “Sign in with Google”,{" "}
          <strong>it’s an open social internet</strong>.
        </>
      ),
    ],
    blueskyNote: (icon: ComponentChildren): VNode => (
      <>
        You might have heard of Bluesky {icon}{" "}
        — that’s the first Atmosphere app, but there are many more. Anyone can
        build one, and new ones appear every day.
      </>
    ),
  },

  openWeb: {
    heading: (): VNode => (
      <>
        No billionaire should own <em>your social life.</em>
      </>
    ),
    problem:
      "Apps like Instagram, TikTok, and X control your account and your data. When they pile on the ads, they’re betting you won’t start over.",
    alternative: (): VNode => (
      <>
        On the Atmosphere, you own your account. Switch apps and your content
        and follows come with you.{" "}
        <strong>Your friends don’t have to move.</strong>
      </>
    ),
    robot: "I’m not a robot",
    offer: "$44B for the group chat?",
    reply: "no ❤️",
    art:
      "Two memes. Mark Zuckerberg, his face covered in sunscreen, fails an “I’m not a robot” check. Elon Musk offers $44 billion for the group chat. A dog gives him side-eye beside the reply, “no” with a heart.",
  },

  onePlace: {
    heading: "Everything in one place.",
    body:
      "Your posts, photos and playlists stay with your account. You can use them in different apps and choose what you share.",
    examplesLabel:
      "A few examples — there’s no fixed list. New apps bring new kinds of data, all in one place.",
    items: [
      "Posts",
      "Likes",
      "Follows",
      "Comments",
      "Lists",
      "Videos",
      "Photos",
      "Blogs",
      "Reviews",
    ],
    moreTag: "…and many more",
  },

  features: {
    heading: "Built different.",
    items: {
      universalIdentity: {
        title: "Universal identity",
        description:
          "One login across Atmosphere apps, and the same @handle everywhere — so when someone mentions you, it’s the same you, recognized across the network.",
      },
      ownAccount: {
        title: "You own your account",
        description:
          "Your posts and photos live with your account. You can back them up or move to a different account host and keep your identity.",
      },
      anyoneBuilds: {
        title: "Anyone can build",
        description:
          "Developers can build new apps on the Atmosphere and tap into an existing network from day one.",
      },
      personalSites: {
        title: "Great for personal websites",
        description:
          "Your @handle can be your own domain. Your identity, your brand — no handle squatting.",
      },
    },
  },

  providers: {
    film: {
      title: "How sign-in works",
      watch: (seconds: number): string =>
        `Watch how sign-in works (${seconds} seconds)`,
      done: "Done",
      read: "Read",
      transcript: "Read the explanation",
      seek: "Video position",
      play: "Play",
      pause: "Pause",
      replay: "Replay",
      mute: "Mute sound",
      unmute: "Turn on sound",
      unavailable: "The video couldn’t load. Here’s how sign-in works.",
      steps: [
        "Your account lives with your host. That lets you use the same account across apps without giving each one your password.",
        "In Daytrip, choose Sign in and enter your handle. Daytrip takes you to your host. In this example, it’s Bluesky.",
        "Check the address before you sign in. For Bluesky, look for https://bsky.social. If the address doesn’t match your host’s sign-in site, stop.",
        "Check what each app wants to see and do. For example, a newsletter might ask for your email address to send you updates. A photo app might ask to post on your behalf.",
        "You usually approve or decline the request. Sometimes you can turn off extras like sharing your email.",
        "On Bluesky, choose Authorize only if you’re OK with the request. Choose Deny access to cancel sign-in.",
        "Daytrip only asks to confirm it’s you. If you approve, your host sends you back with a sign-in pass. Daytrip can’t use that pass to post for you.",
        "You can disconnect the app later in your host’s settings. On Bluesky, look for Connected apps and choose Revoke access.",
      ],
    },
    heading: "Choose your account host.",
    exploreHosts: "Explore hosts",
    intro: (): VNode => (
      <>
        Your Atmosphere account lives with an <strong>account host</strong>{" "}
        — a service that stores your data and makes it available to apps with
        access. That host might be an app you already use, or a service that
        only holds accounts. You pick who hosts your account, and you can switch
        any time.
      </>
    ),
    apps: {
      badge: "Most popular",
      name: "Apps",
      body: (blueskyLink: ComponentChildren): VNode => (
        <>
          Apps such as Bluesky {blueskyLink}{" "}
          are also account hosts. When you sign up, they create an account for
          you and host your data. Some apps are only apps: you sign in with an
          account hosted somewhere else.
        </>
      ),
      blueskyAriaLabel: "Bluesky website",
    },
    independent: {
      name: "Independent hosts",
      body:
        "Independent account hosts are not apps themselves; they only hold your account and data. A growing number of them offer Atmosphere accounts: some are community-run, some focus on privacy or geographic location.",
    },
    selfHost: {
      name: "Self-host",
      body:
        "Technical users can host their own account. Full control over your data, on your own infrastructure. The Atmosphere is open — anyone can host an account.",
    },
    footnote:
      "No matter which account host you choose, your account works everywhere and you can move to a different host at any time — no data lost.",
    handleExplainer: {
      eyebrow: "Your handle travels with you",
      body:
        "By default, your handle ends with your host’s domain, like @you.bsky.social or @you.eurosky.social. You can also use your own domain, like @you.com.",
      preview: "Try a different handle",
      examples: [
        { label: "Bluesky handle", prefix: "you.", suffix: "bsky.social" },
        { label: "Blacksky handle", prefix: "you.", suffix: "blacksky.app" },
        {
          label: "Self-hosted handle",
          prefix: "you.",
          suffix: "selfhosted.social",
        },
        { label: "Eurosky handle", prefix: "you.", suffix: "eurosky.social" },
        { label: "Custom domain", prefix: "you.", suffix: "com" },
      ],
    },
  },

  accountHostChooser: {
    reset: "Clear search and filters",
    empty: "No account hosts match those filters.",
    noOptions: "No signup options are available here right now.",
    browseHosts: "Browse account hosts",
    query: "Search account hosts…",
    aboutHost: (name: string): string => `About ${name}`,
    closeDetails: "Close host details",
    continueLabel: "Continue",
  },

  hostsDirectory: {
    applied: "Active filters",
    remove: (label: string) => `Remove ${label}`,
    clearFilters: "Clear all",
    openOnly: "Show open signup",
    retry: "Try again",
    metaTitle: "Account hosts",
    metaDescription: "Where your account lives.",
    eyebrow: "Account hosts",
    headline: "Where your account lives.",
    intro:
      "Your account host is the home for your Atmosphere account. It keeps your Atmosphere account online so you can use it across apps, and you can move to a new host later, like moving houses, without losing your identity.",
    searchLabel: "Search account hosts",
    searchPlaceholder: "Search account hosts…",
    search: "Search",
    filters: "Sort & filter",
    activeFilters: (count: number): string =>
      `${count} active ${count === 1 ? "setting" : "settings"}`,
    sortLabel: "Sort",
    sortRecommended: "Default",
    sortAccounts: "Most accounts",
    sortName: "Name",
    sortRecent: "Recently observed",
    signupLabel: "Signup",
    signupAll: "Any signup status",
    signupOpen: "Open signup",
    signupInvite: "Invite required",
    verificationLabel: "Directory status",
    verificationAll: "All hosts",
    verificationVerified: "Verified",
    verificationClaimed: "Claimed",
    verificationObserved: "Observed",
    apply: "Apply",
    count: (count: number): string =>
      `${count.toLocaleString()} account host${count === 1 ? "" : "s"}`,
    noQueryMatch: (query: string): string =>
      `No account hosts match \"${query}\".`,
    noFilterMatch: "No account hosts match these filters.",
    loadError: "We couldn't load account hosts. Try refreshing in a moment.",
    paginationLabel: "Host directory pages",
    previous: "Previous",
    next: "Next",
    page: (page: number, pageCount: number): string =>
      `Page ${page} of ${pageCount}`,
    factsLabel: "Host facts",
    accounts: (count: number): string =>
      `${count.toLocaleString()} account${count === 1 ? "" : "s"}`,
    compactAccountCount: (count: number): string =>
      new Intl.NumberFormat("en", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(count),
    accountCountUnavailable: "Account count unavailable",
    appIndicator: "App",
    appsIndicator: "apps",
    appIndicatorLabel: "Also listed as an app",
    operatesApp: (name: string) => `Also operates the ${name} app`,
    operatesApps: (count: number) => `Also operates ${count} apps`,
    hostDomain: "Host domain",
    availabilityLabel: "Host availability",
    temporarilyUnavailable: "Temporarily unavailable",
    compatibilityChecked: "Compatibility checked",
    view: "View",
    missingHostTitle: "Don’t see your PDS?",
    missingHostCopy:
      "It may have been detected as a personal PDS and kept out of the public directory. If you operate it, claim the detected PDS to have it listed.",
    claimDetectedHost: "Claim a detected PDS",
  },

  crossPollination: {
    heading: "Choose who you share with.",
    groups: "Atmosphere Groups",
    intro: (groupsLink: ComponentChildren): VNode => (
      <>
        Share a photo with everyone or just your surf club. With{" "}
        {groupsLink}, members can use different apps to see the same album.
      </>
    ),
    audience: "Where would you post this photo?",
    public: "Public",
    club: "Surf club",
    publicNote:
      "Anyone can see it. Post once and the same photo can show up in a feed, an album and a journal.",
    clubNote:
      "This album is for club members. In this example, Feed and Photos have access to it. Journal doesn’t.",
    unavailable: "Journal can’t see this photo",
    reason: "This app doesn’t have access to the club’s members-only album.",
    privacy: "Is everything in a group private?",
    privacyNote: (): VNode => (
      <>
        A group can have several{" "}
        <strong>Spaces</strong>, each with its own rules. Your club could have a
        public calendar and a members-only album. An app needs access to the
        album to show those photos.
      </>
    ),
    personal:
      "You can also have a Space just for yourself, like a journal. Spaces don’t encrypt posts by default, and anyone with access can save a copy.",
  },

  yourChoice: {
    heading: "Your account, your choice.",
    intro:
      "You can choose what shows up in your feed, who you follow and which apps feel right for you.",
    cards: {
      moderation: {
        title: "Moderation",
        body:
          "Subscribe to community-built moderation — labels, filters, and block lists made by the people who understand the problem best. Don’t like an app’s rules? Layer on your own, or switch apps entirely.",
      },
      algorithms: {
        title: "Algorithms",
        body:
          "Feeds are open — anyone can build one. Switch between them like playlists: friends-only, indie art, slow news, or something deeply niche. No single algorithm quietly decides culture for everyone.",
      },
      portability: {
        title: "Portability",
        body:
          "Move between apps and hosts while keeping your connections, posts, and followers — no more starting over. Creators can leave an app without losing their audience; your followers are yours, not rented from a platform.",
      },
    },
    footnote:
      "Account ownership, moderation, and algorithmic choice — the system is locked open by design.",
  },

  join: {
    lead: "Join",
    tail: "others and counting.",
    fallback: "Join the Atmosphere.",
    pauseDance: "Pause the dancing GIF",
    createAccount: "Create an account",
    countSource: "Account count from Jaz’s tracker (opens in a new tab)",
  },

  footer: {
    logoAlt: "Atmosphere",
    tagline: "Building a better internet for everyone.",
    blockedStamp: "Big Tech blocked",
    stamp: "Best viewed with friends",
    openWebStamp: "I love the open web",
    artCredits: "Photo and GIF credits",
    artSources: (): VNode => (
      <>
        <p>
          Mark Zuckerberg in sunscreen, AI-enhanced from a screenshot.{" "}
          <a href="https://www.usmagazine.com/celebrity-news/pictures/mark-zuckerberg-wears-too-much-sunscreen-on-face-twitter-reacts/">
            Us Weekly credits the photo series to MEGA.
          </a>
        </p>
        <p>
          <a href="https://commons.wikimedia.org/wiki/File:DOGE_Elon_Musk_in_2025_(cropped).jpg">
            Elon Musk
          </a>{" "}
          by Molly Riley, The White House (public domain), cropped for the meme.
        </p>
        <p>
          Our spinning cat uses{" "}
          <a href="https://sketchfab.com/3d-models/maxwell-the-cat-dingus-2ca7f3c1957847d6a145fc35de9046b0">
            Maxwell
          </a>{" "}
          by bean (alwayshasbean), animated here under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        </p>
      </>
    ),
    links: {
      atProtocol: "AT Protocol",
      exploreHosts: "Hosts",
      exploreApps: "Apps on ATStore",
      developerResources: "Developer resources",
      terms: "Terms",
      privacy: "Privacy",
    },
    quote: (): VNode => (
      <>
        "You never change things by fighting the existing reality. To change
        something, build a new model that makes the existing model obsolete."
        <br />
        <span style={{ opacity: 0.75 }}>— Buckminster Fuller</span>
      </>
    ),
    backToTop: "Back to top",
  },

  appShowcase: {
    heading: "Explore the Atmosphere.",
    intro:
      "A growing ecosystem of apps — all accessible with your one Atmosphere account.",
    footnote: "And many more being built every day.",
    categories: {
      microblogs: "Microblogs",
      video: "Video",
      photos: "Photos",
      blogging: "Blogging",
      events: "Events",
      musicReviews: "Music & Reviews",
      collections: "Collections",
      clients: "Clients",
    },
  },

  developerResources: {
    heading: "For developers.",
    intro:
      "Building an Atmosphere app? Let your users know they can use Login with Atmosphere.",
    badgeAlt: "Login with Atmosphere",
    downloadBadge: "Download badge (SVG)",
    downloadLogo: "Download logo (SVG)",
    badgeFootnote:
      "Add this badge to your login page to make the shared account experience clear.",
    lottieHeading: "Atmosphere Lottie animation",
    lottieIntro:
      "The original Lottie animation and the image assets embedded inside it (logos and artwork used in the sequence).",
    downloadLottie: "Download Lottie (JSON)",
    downloadIcons: "Download icons (ZIP)",
    icons: {
      heading: "Project SVG icons",
      intro:
        "Current verified project icons for developers building sign-in flows, app showcases, and directory experiences. This list follows profile updates automatically.",
      searchLabel: "Search icons",
      searchPlaceholder: "Search by project or handle",
      downloadZip: "Download all SVGs (ZIP)",
      downloadSvg: "Download SVG",
      downloadSvgBw: "Download B/W SVG",
      loading: "Loading current project icons…",
      count: "{count} SVG icons available",
      empty: "No verified project SVG icons are available yet.",
      emptyBw: "No verified projects have published a B/W icon yet.",
      noResults: "No icons match that search.",
      error: "Could not load icons: {error}",
      iconAlt: "{name} SVG icon",
      variantToggleLabel: "Icon variant",
      variantColor: "Color",
      variantBw: "B/W",
    },
  },

  lottie: {
    logoAlt: "Atmosphere logo",
    pause: "Pause the spinning logo and app ribbon",
    networkAlt:
      "The Atmosphere connects apps like Bluesky, Spark, Leaflet and Tangled",
    exploreApps: "Explore apps on ATStore",
  },

  localeSwitcher: {
    label: "Language",
    languageNames: {
      en: "English",
    },
  },

  /**
   * Category labels are intentionally singular — they tag *one* project
   * ("App", "Account host", etc.). The Explore tabs use the same
   * labels for consistency; "All" stays as the catch-all entry.
   */
  categories: {
    app: "App",
    accountProvider: "Account Host",
    moderator: "Moderation",
    infrastructure: "Infrastructure",
    developerTool: "Developer Tool",
    all: "All",
  },

  subcategories: {
    microblog: "Microblogs",
    photo: "Photos",
    video: "Video",
    blogging: "Blogging",
    music: "Music",
    events: "Events",
    clients: "Clients",
    tools: "Tools",
    social: "Social",
    reading: "Reading",
    productivity: "Productivity",
    research: "Research",
    science: "Science",
    reviews: "Reviews",
    gaming: "Gaming",
    community: "Community",
    food: "Food",
    location: "Location",
    liveStreaming: "Live-Streaming",
    niche: "Niche",
    content: "Content",
    art: "Art",
  },

  badges: {
    verified: "Verified",
    official: "Official",
    /** Tooltip / aria label for the verified-seal icon shown next to
     *  the project name once admin verification is granted. */
    verifiedTooltip: "Verified project",
  },

  /**
   * Display labels used by `lib/atmosphere-links.ts#resolveLink` when
   * an entry doesn’t carry its own label.
   */
  linkKinds: {
    bsky: "Bluesky",
    tangled: "Tangled",
    supper: "Supper",
    website: "Web",
    custom: "Link",
  },

  signin: {
    signInLabel: "Atmosphere handle",
    handlePlaceholder: "yourhandle.com",
    previewLoading: "Looking up account…",
    previewNotFound: "No account found for that handle.",
  },

  /**
   * Lightweight in-app moderation/curation dashboard. Routes are
   * gated by `ADMIN_DIDS` so non-admin users never see this copy.
   */
  admin: {
    backToOverview: "Back to admin overview",
    errorPrefix: "Error",
    overview: {
      headline: "Admin",
      subhead:
        "Review login identities and manage access to archived project media.",
      iconAccessTitle: "Verification requests",
      iconAccessBody:
        "Review project requests for access to the developer icon API.",
      takedownsTitle: "Taken down",
      takedownsBody: "Manage visibility for archived profiles and their media.",
    },
    statusBadge: {
      pending: "Pending review",
      approved: "Approved",
      rejected: "Rejected",
    },
    iconAccess: {
      headline: "Verification requests",
      subhead:
        "Projects asking to be verified. Granting puts a checkmark next to the project name on its listing and detail page, and unlocks /api/registry/icon/:did + the developer API’s `iconUrl`. Per-icon sanitisation still runs server-side. Denying (or revoking) drops the checkmark and hides any existing icon immediately.",
      pendingHeading: "Pending requests",
      proactiveHeading: "Verify a project",
      proactiveInputLabel: "Project handle or DID",
      proactivePlaceholder: "atmosphereaccount.com or did:plc:…",
      proactiveHelp:
        "Use this to verify a published profile even if the project has not submitted a request. Request emails still appear in the pending queue when projects ask for verification themselves.",
      proactiveSubmit: "Verify project",
      proactiveSuccessSuffix: "is now verified.",
      proactiveNotFound:
        "No active registry profile was found for that handle or DID.",
      unverifiedHeading: "Not yet verified",
      emptyUnverified:
        "Every active profile is either verified or waiting in the request queue.",
      unverifiedNeverRequestedStatus: "No verification request yet.",
      unverifiedDeniedStatus: "Previously denied or revoked.",
      grantedHeading: "Currently verified",
      emptyPending: "No requests in the queue.",
      emptyGranted: "No projects are verified yet.",
      grant: "Verify",
      deny: "Deny",
      revoke: "Revoke",
      denyPrompt:
        "Optional: tell the project owner why you’re denying / revoking. Press OK with the field empty to deny without a reason.",
      markedGranted: "Verified",
      markedDenied: "Denied",
      requestedAtLabel: "Requested",
      grantedAtLabel: "Verified",
      emailLabel: "Contact email",
      viewProfile: "View project page",
    },
    takedowns: {
      headline: "Taken-down profiles",
      subhead:
        "These profiles are hidden from the public media API. Restoring a profile keeps the original PDS record intact.",
      empty: "No profiles are currently taken down.",
      reasonLabel: "Reason",
      byLabel: "Taken down by",
      atLabel: "Taken down on",
      restore: "Restore",
      confirmRestore: "Restore public access to this profile’s media?",
      restored: "Restored",
    },
  },

  oauth: {
    errors: {
      generic: "Something went wrong with the sign-in flow. Please try again.",
      handleUnknown:
        "We couldn’t resolve that handle. Check the spelling and try again.",
      asUnreachable:
        "Your account’s authorization server is unreachable right now.",
      sessionExpired: "Your session has expired. Please sign in again.",
    },
  },
} as const;

/** Widen translated values while preserving every catalog key and tuple. */
type MessageShape<T> = T extends (...args: infer Args) => infer Result
  ? (...args: Args) => Result
  : T extends string ? string
  : T extends number ? number
  : T extends boolean ? boolean
  : T extends readonly unknown[] ? {
      readonly [Key in keyof T]: MessageShape<T[Key]>;
    }
  : T extends object ? { readonly [Key in keyof T]: MessageShape<T[Key]> }
  : T;

type BaseMessages = MessageShape<typeof en>;

/**
 * Contract implemented by every locale catalog.
 *
 * String literals are deliberately widened to `string`: a translated catalog
 * must preserve the English catalog's structure, not its English values.
 * Every catalog must also name every registered locale for the switcher.
 */
export type Messages = Omit<BaseMessages, "localeSwitcher"> & {
  readonly localeSwitcher:
    & Omit<
      BaseMessages["localeSwitcher"],
      "languageNames"
    >
    & {
      readonly languageNames: Readonly<Record<Locale, string>>;
    };
};

const messages: Messages = en;

export default messages;
