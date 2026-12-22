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
    ogImageAlt:
      "Atmosphere — The last social account you’ll ever need. A pink flip phone and glass cloud float in a blue sky.",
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
      hostedBy: (host: string): string => `Hosted by ${host}`,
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
    track: "Late Checkout",
    found: "found you here too!",
    hi: "heyyy ✌️",
    post: "i miss when the internet felt like this",
    caption: "last wave of the day",
    followed: "3 new followers",
    away: "brb",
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
    album: "Summer on film",
    title: "One more before dark",
    reply: "that sky!!",
    shared: "Shared a photo",
    selfie: "me, by me",
  },

  whatIs: {
    heading: "What is the Atmosphere?",
    paragraphs: [
      (): VNode => (
        <>
          The Atmosphere is an ecosystem of apps and services that all work
          together on the same open network. That means you can use{" "}
          <strong>one account</strong> across all of them.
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
      "On Instagram, TikTok, and X, your account isn’t really yours. When the feed gets worse, the ads pile up or a new owner moves in, you’re stuck.",
    alternative: (): VNode => (
      <>
        On the Atmosphere, it is. Switch apps and your content and follows come
        with you, so every app has to be worth staying for.{" "}
        <strong>Your friends don’t have to move.</strong>
      </>
    ),
    robot: "I’m not a robot",
    senator: "Senator, we run ads.",
    offer: "$44B for the group chat?",
    reply: "no ❤️",
    art:
      "Two memes. Mark Zuckerberg, staring blankly, fails an “I’m not a robot” check beside his 2018 answer to Congress, “Senator, we run ads.” A man in a tux signals to cut it out. Elon Musk offers $44 billion for the group chat. A dog gives him side-eye beside the reply, “no” with a heart.",
  },

  onePlace: {
    heading: "Everything in one place.",
    body:
      "Your account isn’t just for posts. If an app can make it, your account can hold it, even things nobody’s invented yet. It can all work together, and you choose what to share.",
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
    privateItems: ["Bookmarks", "Drafts", "Receipts"],
    keepPrivate: "(you might keep these private)",
    ideas: ["recipes", "mixtapes", "surf logs", "cat ratings"],
    next: "whatever’s next",
    note: (lock: ComponentChildren): VNode => (
      <>
        Just a few examples. You’d probably keep the ones with a {lock}{" "}
        to yourself.
      </>
    ),
    padlock: "padlock",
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
          "Your content lives with your account. You can back it up or move to a different account host and keep your identity.",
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
        "Open a new app, like Daytrip, and enter the handle you already have. Daytrip asks your host for permission, and your host’s own sign-in page opens for you. In this example, your host is Bluesky.",
        "Check the address before you sign in. For Bluesky, look for https://bsky.social. If the address doesn’t match your host’s sign-in site, stop.",
        "Type your password on your host’s page, and only there.",
        "Your host shows what access the app wants to your Atmosphere account. Some apps ask for more than others, like your email address or permission to post for you.",
        "If you approve, your host lets the app in. On Bluesky, choose Authorize only if you’re OK with the request, or Deny access to cancel sign-in.",
        "Daytrip only asks to confirm it’s you. If you approve, your host sends you straight back to Daytrip with a sign-in pass. Daytrip never sees your password, and it can’t use the pass to post for you.",
        "You can disconnect an app at your host at any time. On Bluesky, look for Connected apps and choose Revoke access. Your account and your other apps stay as they are.",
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
      note: "do not unplug!!",
    },
    footnote:
      "Whichever host you choose, your account works across Atmosphere apps. You can move to a new host later and keep your identity, content and follows.",
    handleExplainer: {
      eyebrow: "Your handle travels with you",
      body:
        "By default, your handle ends with your host’s domain, like @you.bsky.social or @you.eurosky.social. You can also use your own domain, like @you.com.",
      preview: "Try a different handle",
      pickerTitle: "Choose a handle",
      done: "Done",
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
    reset: "Clear Search",
    empty: "No account hosts match those filters.",
    noOptions:
      "Direct signup is unavailable right now. Please try again shortly.",
    directCount: (count: number): string =>
      `${count.toLocaleString("en")} ${
        count === 1 ? "host" : "hosts"
      } with direct signup`,
    signupWith: (name: string): string => `Sign up with ${name}`,
    viewAll: "View All Hosts",
    query: "Search account hosts…",
    filter: "Filter by who can join",
    aboutHost: (name: string): string => `About ${name}`,
    close: "Close",
    fullProfile: "View Full Host Page",
    newTab: "(opens in a new tab)",
  },

  hostsDirectory: {
    metaTitle: "Account hosts",
    metaDescription: "Where your account lives.",
    headline: "Where your account lives.",
    intro:
      "Your host keeps your account online for every app you use. Pick one you trust. You can move to another later and keep your identity.",
    searchLabel: "Search account hosts",
    searchPlaceholder: "Name, place, domain",
    search: "Search",
    clearSearch: "Clear Search",
    showAll: "Show All Hosts",
    retry: "Try Again",
    sortLabel: "Sort hosts",
    sortRecommended: "Popular",
    sortName: "A–Z",
    signupLabel: "Filter by who can join",
    signupAll: "All",
    signupOpen: "Open",
    signupInvite: "Invite Only",
    count: (count: number): string =>
      `${count.toLocaleString("en")} ${count === 1 ? "host" : "hosts"}`,
    matches: (count: number, query: string): string =>
      `${count.toLocaleString("en")} ${
        count === 1 ? "host matches" : "hosts match"
      } “${query}”`,
    noQueryMatch: (query: string): string => `No hosts match “${query}”.`,
    noFilterMatch: "No hosts match that.",
    loadError: "The host list didn’t load. Try again in a moment.",
    showMore: (count: number): string => `Show ${count} More…`,
    loadingMore: "Loading…",
    showing: (shown: number, total: number): string =>
      `Showing ${shown.toLocaleString("en")} of ${total.toLocaleString("en")}`,
    accounts: (count: number): string =>
      `${count.toLocaleString("en")} account${count === 1 ? "" : "s"}`,
    compactAccounts: (count: number): string =>
      `${
        new Intl.NumberFormat("en", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(count)
      } account${count === 1 ? "" : "s"}`,
    app: "App",
    apps: (count: number) => `${count} Apps`,
    appOnStore: (name: string) => `${name} app on ATStore`,
    appsOnStore: (count: number, host: string) => `${count} apps from ${host}`,
    managed: "Managed by its operator",
    temporarilyUnavailable: "Temporarily unavailable",
    /** The same words as the filter above the list. */
    signupShort: {
      open: "Open",
      invite_required: "Invite Only",
      closed: "Closed",
      unknown: "Unknown",
    },
    /** Read out before one of those. */
    signupSlot: "Sign-ups: ",
    missingHostTitle: "Run a host that isn’t here?",
    missingHostCopy:
      "Small personal hosts stay out of this list on their own. Claim yours and you decide whether it shows.",
    claimDetectedHost: "Claim Your Host",
  },

  samePost: {
    heading: "Same post, different apps.",
    intro:
      "A photo, a playlist, a hot take. Whatever it is, it isn’t stuck in the app you posted it from. Any app can pick it up and show it in its own way.",
    take: "cereal is soup",
    event: ["FRI", "13"],
    captions: {
      feed: "Feed shows it as a post.",
      album: "Photos adds it to an album.",
      journal: "Journal turns it into a page.",
    },
  },

  sharing: {
    heading: "Choose who you share with.",
    groups: "Atmosphere Groups",
    intro: (): VNode => (
      <>
        Share with everyone, or put it in a{" "}
        <strong>Space</strong>: you decide who gets in, and which apps can open
        it.
      </>
    ),
    groupsIntro: (groupsLink: ComponentChildren): VNode => (
      <>
        With{" "}
        {groupsLink}, the whole club can share one, even if you all use
        different apps.
      </>
    ),
    question: "Who sees it, and in which apps?",
    public: "Everyone",
    club: "Surf club",
    self: "Just you",
    publicNote: "It’s public, so any app can show it to anyone.",
    clubNote: "Only members can see it, and only in apps you allow.",
    selfNote: "Only you can see it, and only in apps you allow.",
    access: {
      question: "Which apps can open it?",
      stuck: "Nice try.",
      on: "ON",
      off: "OFF",
    },
    notInvited: "not on the list",
    either: "you neither",
    open: "come on in",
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
          "Move between apps and hosts while keeping your content, follows and followers — no more starting over. Creators can leave an app without losing their audience; your followers are yours, not rented from a platform.",
      },
    },
    cutscene: "All your posts are belong to you.",
    footnote:
      "Account ownership, moderation, and algorithmic choice — the system is locked open by design.",
  },

  faq: {
    heading: "Frequently asked questions.",
    intro: "Privacy, moving hosts and what happens when things go wrong.",
    heckle: "Disregard algorithms, acquire friends",
    heckler:
      "Joseph Ducreux’s 1793 self-portrait. He laughs, points at you and says, “Disregard algorithms, acquire friends.”",
    items: [
      {
        id: "bluesky",
        question: "I already use Bluesky. Do I need a new account?",
        answer: (): VNode => (
          <>
            No. Your Bluesky account is already an Atmosphere account. Use it to
            sign in to other Atmosphere apps.
          </>
        ),
      },
      {
        id: "private",
        question: "Are my posts private?",
        answer: (): VNode => (
          <>
            Posts, likes and follows are public unless an app tells you
            otherwise. Use a <a href="#sharing">Space</a>{" "}
            to share with just a group, keep something to yourself, or let only
            certain apps see it.
          </>
        ),
      },
      {
        id: "spaces",
        question: "Who can see what’s in a Space?",
        answer: (): VNode => (
          <>
            Everyone you let in, apps included, can see everything inside, so
            make another Space for a different crowd. What you add still lives
            in your own account. It’s a guest list, though, not{" "}
            <a href="#faq-encryption">encryption</a>.
          </>
        ),
      },
      {
        id: "more-than-posts",
        question: "Is it just for posts?",
        answer: (): VNode => (
          <>
            Not at all, and there’s no fixed list. One app might save your
            playlists, another your receipts, and someone’s probably inventing
            something new right now. It can all live in your account, where your
            other apps can pick it up too.
          </>
        ),
      },
      {
        id: "encryption",
        question: "Is it end-to-end encrypted?",
        answer: (): VNode => (
          <>
            No. Spaces decide who can see something, but they don’t lock it the
            way an encrypted messenger does. Your account host stores it, and
            anyone you let in can save a copy. For private chats, use an app
            built for them, like{" "}
            <a href="https://www.germnetwork.com/" rel="noreferrer">Germ</a>.
          </>
        ),
      },
      {
        id: "moving",
        question: "What comes with me if I switch hosts?",
        answer: (): VNode => (
          <>
            Your identity and your content, along with who you follow and who
            follows you. Some things, like direct messages, can live with an app
            instead, so they may not move.
          </>
        ),
      },
      {
        id: "shutdown",
        question: "What if my host shuts down?",
        answer: (): VNode => (
          <>
            With a backup and your own{" "}
            <a
              href="https://atproto.com/guides/account-recovery"
              rel="noreferrer"
            >
              recovery key
            </a>
            , you can move to a new host and stay you. Without them, you may
            need your old host’s help, so pick one you trust.
          </>
        ),
      },
      {
        id: "deleting",
        question: "Can I delete everything?",
        answer: (): VNode => (
          <>
            You can delete your account through your host, and apps should stop
            showing it. Like anywhere online, someone may already have a copy of
            what you posted publicly.
          </>
        ),
      },
      {
        id: "password",
        question: "Do you get my password?",
        answer: (): VNode => (
          <>
            No. You enter it with your account host, never here. Your host is
            also where you change it, or stop an app from using your account.
          </>
        ),
      },
      {
        id: "crypto",
        question: "Is this a crypto thing?",
        answer: (): VNode => (
          <>
            No. It isn’t a blockchain and doesn’t use one.
          </>
        ),
      },
      {
        id: "atproto",
        question: "What is AT Protocol?",
        answer: (): VNode => (
          <>
            <a href="https://atproto.com/guides/overview" rel="noreferrer">
              AT&nbsp;Protocol
            </a>{" "}
            (or “atproto”) is an open network with shared standards for accounts
            and data. <strong>The Atmosphere</strong>{" "}
            is the ecosystem of apps, websites, services, hosts and communities
            built on it. Public data can flow between them and be remixed in new
            ways.
          </>
        ),
      },
      {
        id: "catch",
        question: "Okay, what’s the catch?",
        answer: (): VNode => (
          <>
            It’s early, so some apps still have rough edges. For the full story,
            watch{" "}
            <a
              href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
              target="_blank"
              rel="noopener noreferrer"
            >
              this short video
            </a>
            .
          </>
        ),
      },
    ],
  },

  join: {
    lead: "Join",
    tail: "others and counting.",
    fallback: "Join the Atmosphere.",
    createAccount: "Create an account",
    countSource: "Account count from Jaz’s tracker (opens in a new tab)",
  },

  footer: {
    logoAlt: "Atmosphere",
    tagline: "Building a better internet for everyone.",
    blockedStamp: "Big Tech blocked",
    stamp: "Best viewed with friends",
    openWebStamp: "I love the open web",
    pauseGifs: "Pause the GIFs",
    artCredits: "Photo and GIF credits",
    artSources: (): VNode => (
      <>
        <p>
          <a href="https://commons.wikimedia.org/wiki/File:Mark_Zuckerberg_F8_2018_Keynote_(41793468502).jpg">
            Mark Zuckerberg F8 2018 Keynote
          </a>{" "}
          by Anthony Quintano
          (<a href="https://creativecommons.org/licenses/by/2.0/">
            CC BY 2.0
          </a>), cropped for the meme.
        </p>
        <p>
          <a href="https://commons.wikimedia.org/wiki/File:DOGE_Elon_Musk_in_2025_(cropped).jpg">
            Elon Musk
          </a>{" "}
          by Molly Riley, The White House (public domain), cropped for the meme.
        </p>
        <p>
          <a href="https://commons.wikimedia.org/wiki/File:Macaca_nigra_self-portrait.jpg">
            Self-portrait
          </a>{" "}
          by a crested macaque in Indonesia, who pressed the shutter (public
          domain in the US).
        </p>
        <p>
          <a href="https://commons.wikimedia.org/wiki/File:Joseph_Ducreux_-_Self-portrait_of_the_artist_as_a_mocker.jpg">
            Self-portrait of the artist as a mocker
          </a>{" "}
          by Joseph Ducreux, 1793 (public domain), cut out for the FAQ.
        </p>
        <p>
          The old-web GIFs come from GeoCities pages saved in the Internet
          Archive’s{" "}
          <a href="https://gifcities.org/">GifCities</a>. Most were never
          signed, and we’d love to credit whoever made them.
        </p>
        <p>
          The man at the window is from{" "}
          <a href="https://archive.org/details/Nosferatu1922">Nosferatu</a>
          , 1922 (CC0).
        </p>
        <p>
          The reaction GIFs belong to the shows, films and people in them.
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
      manage: "For Hosts and Developers",
      terms: "Terms",
      privacy: "Privacy",
    },
    quote: (): VNode => (
      <>
        “You never change things by fighting the existing reality. To change
        something, build a new model that makes the existing model obsolete.”
        <br />
        <span style={{ opacity: 0.9 }}>— Buckminster Fuller</span>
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
    signInLabel: "Atmosphere Handle",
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
      proactivePlaceholder: "example.com or did:plc:…",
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
