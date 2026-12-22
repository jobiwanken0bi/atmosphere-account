/**
 * What we know about each account host, gathered from the hosts' own pages,
 * terms and public server details, and matched to apps listed in ATStore.
 * Checked 17 December 2026. Edit it by hand from here on.
 *
 * It fills in hosts that nobody has claimed. Once an operator claims a host,
 * what they write replaces all of it except `kind` and `apps`.
 */
export type HostKind =
  | "app"
  | "community"
  | "general"
  | "organization"
  | "personal"
  | "test";

export interface HostCatalogEntry {
  kind?: HostKind;
  name?: string;
  description?: string;
  /** Only when the host itself says where account data is kept. */
  dataLocation?: string;
  homepageUrl?: string;
  signupUrl?: string;
  /** Who its sign-up page really lets in, where its server says otherwise. */
  signupStatus?: "open" | "invite_required";
  supportUrl?: string;
  profileHandle?: string;
  /** Slugs of apps in ATStore that this host was made by, or for. */
  apps?: string[];
  /** Kept out of the directory until an operator claims it. */
  hidden?: boolean;
}

export interface HostApp {
  slug: string;
  name: string;
  /** The app itself. */
  site: string;
  /** Its page in ATStore. */
  url: string;
  iconUrl: string | null;
}

/** By their slug in ATStore. `site` is where its listing says to open it.
 * Checked 22 December 2026. */
const ATSTORE_APPS: Record<
  string,
  { name: string; site: string; icon?: string }
> = {
  "atchan-net": {
    name: "atchan!",
    site: "https://atchan.net/",
    icon:
      "did:plc:vshgahazzq7qwvp2xc6ai27o/bafkreiflxquptfbbn3ep2jptaqfk6en76ynomyfviol3qd6t4ydlefxcuy",
  },
  // Its icon on ATStore is only the logo of the framework it's built with.
  "atmo-garden": { name: "atmo.garden", site: "https://atmo.garden/" },
  "atmos": {
    name: "Atmos",
    site: "https://atmos.cv/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreiatf7bgrgogwdyujnqovlujr3rrsb2y3qh63wwxgg26zdyks5xjum",
  },
  "blacksky": {
    name: "Blacksky",
    site: "https://blacksky.community/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreictj3i4hxo3gjpsuubbxiy654nl22w2cdlxfw3u57t66hmow6eob4",
  },
  "bluesky": {
    name: "Bluesky",
    site: "https://bsky.app/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreid47n5hlxezntc7inyj7asg6rwqtf32m7zj67mbg53r4vjx7qyka4",
  },
  "bridgy-fed": {
    name: "Bridgy Fed",
    site: "https://fed.brid.gy/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreicezzkbhlitycgkpogerzrkritvkmbnzjkxsfcmvmz32pe4b3hcai",
  },
  "cavu-page": {
    name: "Cavu Reader",
    site: "https://cavu.page/",
    icon:
      "did:plc:citulkqjdzbnf7wd5xb6lled/bafkreib7pudunlzcrysbtelzz5c2rqnslhsmv53cn2ilw7qdfpufacr25y",
  },
  "colibri": {
    name: "Colibri",
    site: "https://colibri.social/",
    icon:
      "did:plc:mprdjqjluoswa7awzggaggj3/bafkreihpzfhbuhfuzeiaa2bt4e3qcdjqncg4nkissr4xsyycgyxjz4xuom",
  },
  "corkboard": {
    name: "Corkboard.at",
    site: "https://corkboard.at/",
    icon:
      "did:plc:mgiqvyrag2e2reiksmfvpbjk/bafkreidk32fmr4fcgiyxznqe5s5u3f2l6txxcd6budy4vfira3jzcstaye",
  },
  "grain": {
    name: "Grain",
    site: "https://grain.social/",
    icon:
      "did:plc:e7rftrdyz5e2rw4y6ocszew2/bafkreichcyxovnhplwfdsnva6jp4hyujenrpjxoik5nvglgmos7h4uhmnu",
  },
  "happyview": {
    name: "HappyView",
    site: "https://happyview.dev/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreib7e5rxufg4raxdjnssfvtoapkjeq6zvl7p6sfjutdbaniodbweya",
  },
  "kelo-social": {
    name: "Kelo Social",
    site: "https://kelosocial.eu/",
    icon:
      "did:plc:imrzw2qx5suox3y5pmcz5z57/bafkreib7lrtdotqikbrxrxu33o5xshymar4b6r5hwxshi3snqos3gsktre",
  },
  "latinsky": {
    name: "Latinsky",
    site: "https://latinsky.community/",
    icon:
      "did:plc:an5cb3ab3cjswxhb3czqqjov/bafkreiegiab7e26j3wf3yia765zysgixt2wqiw4nqvszaobnbockzegtem",
  },
  "margin": {
    name: "Margin",
    site: "https://margin.at/",
    icon:
      "did:plc:rjqn3agdb74cszhqcpii4sne/bafkreiadj53fs3oagj57ozoqvmd3eih27hqa7msj56l2umaebwr5wwmoje",
  },
  "medsky": {
    name: "Medsky",
    site: "https://connect.medsky.network/",
    icon:
      "did:plc:an5cb3ab3cjswxhb3czqqjov/bafkreicuaibhashftvdjcnhixnecbu6ngzho73uonigpb6yfo7ueepgjma",
  },
  "mochott": {
    name: "mochott",
    site: "https://mochott.site/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreif67pipdqfodz52qbc75rnzsumle7udtc4u74mtrcuh4h57ms476i",
  },
  "mu": {
    name: "Mu",
    site: "https://mu.social/",
    icon:
      "did:plc:izttpdp3l6vss5crelt5kcux/bafkreihjrdlfhw6qf7qe6l2qgtfpiaxv4gjcnazincmr3jtf2ibrtnteuu",
  },
  "npmx": {
    name: "npmx",
    site: "https://npmx.dev/",
    // Its Bluesky picture. The ATStore one is white on nothing.
    icon:
      "did:plc:u5zp7npt5kpueado77kuihyz/bafkreicwc2m2aiw2vu5hmwr5gql235fbtr42g7hpxvoirq2c66vucgacpi",
  },
  "openmeet": {
    name: "OpenMeet",
    site: "https://platform.openmeet.net/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreidz43wxdhbastz5hd4k4wajgzvia4f4qc2elhtnjtysw6r2i3qdki",
  },
  "pckt-blog": {
    name: "pckt.blog",
    site: "https://pckt.blog/",
    icon:
      "did:plc:revjuqmkvrw6fnkxppqtszpv/bafkreid4x6xr6iscxydpk67ddlqf25aslallkfkrcci3nhkha22kj2sypa",
  },
  "postgame": {
    name: "Postgame",
    site: "https://postgame.at/",
    icon:
      "did:plc:crwol3wvv2w2lvvognhvd5cm/bafkreibh4vf6anc2zhqdppgr37dvwdzzapzjf2uphujmv3pg6ptf6idjxa",
  },
  "rocksky": {
    name: "Rocksky",
    site: "https://rocksky.app/",
    icon:
      "did:plc:vegqomyce4ssoqs7zwqvgqty/bafkreig4d6gjo6jpvxwygmeop5sjz4bygl34mwounzopzqm7xaxiln5ypu",
  },
  "roomy": {
    name: "Roomy",
    site: "https://a.roomy.space/",
    icon:
      "did:plc:cyqufxsezk33hqulcilckna6/bafkreienob6rx36dirivyfxgwcdojclo4qkgqwf4rc26opni3vy4o5vhaq",
  },
  "selfhosted-social": {
    name: "Selfhosted.social",
    site: "https://selfhosted.social/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreiaj3f6jrq65hqbdfwr5ncqzdz66hqeuuxm2vas4mpbbqmdk2fbyga",
  },
  "spark": {
    name: "Spark",
    site: "https://sprk.so/",
    icon:
      "did:plc:cveom2iroj3mt747sd4qqnr2/bafkreig7ejqklszljwkgnpj47der4fcnws4cxbkt7wxbpe3rmll2j3d2li",
  },
  "squire--85617a69": {
    name: "Squire",
    site: "https://squire.guide/",
    icon:
      "did:plc:hwrvjq2sdnwezsciqr4vtngf/bafkreiddxw6btjpqmnh3k4r4ihhzaiqrmcwtkzcgwtbmiit5iwclktr6ge",
  },
  "surf": {
    name: "Surf",
    site: "https://surf.social/",
    icon:
      "did:plc:34isotrs7rzjd3czk44hnkxh/bafkreiapszbg2fr4xldzw4udhdfzeokg4apc4qzgry2oe4wro645pg3y3u",
  },
  "tangled": {
    name: "Tangled",
    site: "https://tangled.org/",
    icon:
      "did:plc:dvy6bdnofdfc4php4s5b457d/bafkreibqnz76zmmgkkqukemvv5gsew3hlmi3hwqvusjxvj4tq5revnc5we",
  },
  "teal-fm": {
    name: "teal.fm",
    site: "https://teal.fm/",
    icon:
      "did:plc:iwhuynr6mm6xxuh25o4do2tx/bafkreiefkxhqbwwnylxq5utpbdig3be5k7g5lktl7565ohmx7qwjzap3ve",
  },
  "tempomusic": {
    name: "Tempo - Social Music Sharing",
    site: "https://tempomusic.app/",
    icon:
      "did:plc:53hsogg7pwwb6cbqm53a7dn7/bafkreidkc5rkwdgip2aqsdagae2v7panjcclppu74htlznlqzyqfp7r3tm",
  },
  "tenna-party": {
    name: "tenna.party",
    site: "https://tenna.party/",
    icon:
      "did:web:vessel.darkworld.download/bafkreiafino6jlz7wzxpl44m6iz7bfj2dhxjhzu37chqiszrr6f7n5a2jm",
  },
  "wisp-place": {
    name: "wisp.place",
    site: "https://wisp.place/",
    icon:
      "did:plc:7puq73yz2hkvbcpdhnsze2qw/bafkreig5xpmxgxl4qifwmaxncju3ebed7n2iux5cc5sznh6shv27w645uy",
  },
};

export const HOST_CATALOG: Record<string, HostCatalogEntry> = {
  "2ndscreen.social": {
    kind: "app",
    name: "2nd Screen",
    description:
      "Accounts for 2nd Screen, a social app where sports fans follow and talk about games as they happen.",
    homepageUrl: "https://2ndscreen.social/",
    supportUrl: "https://2ndscreen.social/support",
    profileHandle: "2ndscreen.app",
  },
  "a.tpro.to": {
    kind: "personal",
    description:
      "A novelty host whose address is a pun on the name of the network it belongs to.",
  },
  "account.cavu.social": {
    kind: "app",
    name: "cavu.social",
    description:
      "Accounts for Cavu’s online book reader and its collection of small browser games.",
    dataLocation: "United States",
    homepageUrl: "https://cavu.social/",
    signupUrl: "https://account.cavu.social/account/signup",
    apps: ["cavu-page"],
  },
  "ansel.grainsocial.network": {
    kind: "app",
    name: "Grain",
    description:
      "Holds the grain.social accounts of people who joined through Grain, a photo-sharing app.",
    homepageUrl: "https://grain.social/",
    profileHandle: "grain.social",
    apps: ["grain"],
  },
  "ao.oyster.cafe": {
    kind: "personal",
    description: "A small personal host.",
  },
  "app.leafplaza.eu": {
    kind: "app",
    name: "LeafPlaza",
    description:
      "Accounts for LeafPlaza, a European microblogging app paid for by its members instead of ads.",
    dataLocation: "Frankfurt, Germany",
    homepageUrl: "https://www.leafplaza.eu/",
    signupUrl: "https://app.leafplaza.eu/account/sign-up",
    profileHandle: "leafplaza.eu",
  },
  "aster.id": {
    kind: "organization",
    name: "Aster ID",
    description:
      "Not-for-profit accounts for researchers, keeping identity, website and data together in one place.",
    dataLocation: "Germany",
    homepageUrl: "https://aster.place/",
    supportUrl: "https://aster.place/faq",
    profileHandle: "aster.id",
  },
  "at.arimelody.space": {
    kind: "personal",
    description:
      "A personal server next to its owner’s space-themed site of music, art and writing.",
  },
  "at.celestial.moe": {
    kind: "personal",
    description:
      "A personal server tucked behind its owner’s site of posts, projects, music and anime.",
  },
  "at.dingdongdata.com": {
    name: "dingdongdata",
    description: "A small independent host with short, plain rules of its own.",
  },
  "at.dyke.solutions": {
    kind: "personal",
    description:
      "A private server that sits beside a two-person Mastodon-style social site.",
  },
  "at.equinoxx.dev": {
    kind: "personal",
    description:
      "A personal server alongside its owner’s site of learning projects in code.",
  },
  "at.flkn.dev": {
    kind: "personal",
    description: "A small personal host.",
  },
  "at.geniecmd.xyz": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site about making games, writing and streaming.",
  },
  "at.gordinator.org": {
    kind: "personal",
    description: "A small personal host.",
  },
  "at.hayden.moe": {
    kind: "personal",
    description:
      "A personal server next to a blog about keeping computer systems running.",
  },
  "at.hunter.camera": {
    kind: "personal",
    description:
      "A personal server on the same domain as a photography and film portfolio.",
  },
  "at.lore.earth": {
    description:
      "A small host that shares its domain with a private chat service.",
  },
  "at.mae.wtf": {
    kind: "personal",
    description:
      "A personal server beside its owner’s cozy site of music, code and blog posts.",
  },
  "at.paperclover.net": {
    kind: "personal",
    description:
      "A personal server, run beside its owner’s online museum of music, videos and art.",
  },
  "at.rita.moe": {
    kind: "community",
    name: "Rita.moe",
    description:
      "One of a handful of self-run services, alongside code hosting, text snippets and file sharing.",
    dataLocation: "Falkenstein, Germany",
    homepageUrl: "https://rita.moe/",
    signupUrl: "https://at.rita.moe/account/sign-up",
    profileHandle: "rita.moe",
  },
  "at.rysieko.pl": {
    kind: "personal",
    description:
      "A personal server, run beside its owner’s blog about tinkering with Linux.",
  },
  "at.yugoslavia.fishing": {
    kind: "personal",
    name: "Yugoslavia Fishing Club",
    description:
      "A small joke-filled host styled as a fishing club you apply to join.",
  },
  "atmos.cv": {
    kind: "app",
    name: "Atmos",
    description:
      "Accounts for Atmos, a place for creative people to show work, collect ideas, write and join clubs.",
    homepageUrl: "https://atmos.cv/",
    signupUrl: "https://atmos.cv/join",
    profileHandle: "atmos.cv",
    apps: ["atmos"],
  },
  "atpds.solar1st.xyz": {
    kind: "personal",
    description:
      "A personal server with a bare-bones home page on the same domain.",
  },
  "atproto.brid.gy": {
    kind: "app",
    name: "Bridgy Fed",
    description:
      "Holds mirrored profiles for Mastodon users and websites that use Bridgy Fed to be seen and followed on Bluesky.",
    homepageUrl: "https://fed.brid.gy/",
    supportUrl: "https://fed.brid.gy/docs",
    profileHandle: "ap.brid.gy",
    apps: ["bridgy-fed"],
  },
  "atproto.okaits7534.net": {
    kind: "personal",
    description:
      "A personal server beside its owner’s Japanese-language home page and tech blog.",
  },
  "atproto.openclaw-france.fr": {
    kind: "community",
    name: "OpenClaw France",
    description:
      "Run by a French site with free guides to personal AI agents and an AI-written news feed.",
    homepageUrl: "https://openclaw-france.fr/",
    profileHandle: "communaute-ia.fr",
  },
  "atproto.pnm.tf": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site of posts and collected links.",
  },
  "blacksky.community": {
    kind: "community",
    name: "Blacksky",
    description:
      "A community-run home built for Black people online, with its own app and moderation, plus sister spaces for Latine and Afro-Latine members.",
    homepageUrl: "https://blackskyweb.xyz/",
    signupUrl: "https://blacksky.app/account",
    supportUrl: "https://blackskyweb.xyz/about/support/",
    profileHandle: "blackskyweb.xyz",
    apps: ["blacksky", "latinsky"],
  },
  "blanket.exentio.sexy": {
    kind: "personal",
    description: "A small personal host, kept next to its owner’s own webpage.",
  },
  "bluesky.strawhats.cc": {
    kind: "organization",
    name: "Strawhat Tech",
    description:
      "Belongs to Strawhat Tech, a small technology project whose website is still being set up.",
  },
  "bsky.day": {
    kind: "general",
    description:
      "An independent Japanese host offering bsky.day handles, with pages in Japanese and English.",
    homepageUrl: "https://bsky.day/",
    signupUrl: "https://bsky.day/account/sign-up",
  },
  "bsky.gear-hound.com": {
    kind: "organization",
    name: "GearHound",
    description:
      "Belongs to GearHound, a site of camping and hiking gear reviews for people with dogs.",
    homepageUrl: "https://gear-hound.com/",
    profileHandle: "gearhound.bsky.gear-hound.com",
  },
  "bsky.healthtech.wiki": {
    kind: "organization",
    name: "Healthtech Wiki",
    description:
      "Belongs to Healthtech Wiki, an open knowledge base about where healthcare meets technology.",
    homepageUrl: "https://healthtech.wiki/",
    profileHandle: "healthtech.wiki",
  },
  "bsky.network": {
    kind: "general",
    name: "Bluesky",
    description:
      "The main home for accounts made in the Bluesky app, run by the company behind it. Most people on the network start here.",
    homepageUrl: "https://bsky.social/about",
    signupUrl: "https://bsky.app/",
    supportUrl: "https://bsky.social/about/support",
    profileHandle: "bsky.app",
    apps: ["bluesky"],
  },
  "bsky.pratiksinha.com": {
    kind: "personal",
    description: "A small personal host.",
  },
  "bytescape.social": {
    kind: "app",
    name: "Bytescape",
    description:
      "A social site that brings in your old posts and photos and shows friends’ updates in time order.",
    homepageUrl: "https://bytescape.social/",
    signupUrl: "https://bytescape.social/?join=1",
    supportUrl: "https://bytescape.social/wiki/#/faq.md",
  },
  "caramelo.social.br": {
    kind: "community",
    name: "Caramelo Social",
    description:
      "An independent Brazilian server from the Caramelo Social project, kept going by members’ donations.",
    dataLocation: "Brazil",
    homepageUrl: "https://caramelo.social.br/",
  },
  "certified-apppds-core-pr-base.up.railway.app": {
    kind: "test",
    description:
      "Appears to be a development copy of the server behind Certified, an account service for projects and organisations.",
    homepageUrl: "https://certified.app/",
    hidden: true,
  },
  "colibri.social": {
    kind: "app",
    name: "Colibri Social",
    description:
      "For communities on Colibri, a group chat and calling app, and members who want a colibri.social name.",
    homepageUrl: "https://colibri.social/",
    supportUrl: "https://colibri.social/support",
    profileHandle: "colibri.social",
    apps: ["colibri"],
  },
  "coseeker.org": {
    kind: "community",
    name: "CoSeeker",
    description:
      "A quiet social space for people exploring questions about life, self and consciousness, run by the K4M2A Foundation.",
    homepageUrl: "https://www.coseeker.org/",
    supportUrl: "https://www.coseeker.org/help.html",
    profileHandle: "coseeker.app",
  },
  "csw.im": {
    kind: "personal",
    description: "A small personal host.",
  },
  "disbursement.center": {
    kind: "community",
    name: "Disbursement Center",
    description:
      "The account host of The Froth Zone, a small independent social server.",
    homepageUrl: "https://disbursement.center/",
  },
  "dummy.to": {
    kind: "general",
    name: "dummy.cafe",
    description:
      "A hosting provider from the makers of a chatroom app and open-source tools, with playful handles.",
    dataLocation: "Helsinki, Finland",
    homepageUrl: "https://dummy.cafe/pds/",
    signupUrl: "https://dummy.to/account/sign-up",
    profileHandle: "dummy.cafe",
  },
  "earth.snowpulse.net": {
    kind: "general",
    name: "SnowPulse",
    description:
      "A second server for SnowPulse, a planned free hosting service, with its own merciasky.net handles.",
    homepageUrl: "https://snowpulse.net/",
    profileHandle: "snowpulse.net",
  },
  "etna.pyroclastic.cloud": {
    kind: "general",
    name: "pyroclastic.cloud",
    description:
      "One of the volcano-named servers of pyroclastic.cloud, which offers accounts with short, fun handles.",
    dataLocation: "United States",
    homepageUrl: "https://pyroclastic.cloud/",
    signupUrl: "https://vesuvius.pyroclastic.cloud/account/signup",
  },
  "eurosky.social": {
    kind: "general",
    name: "Eurosky",
    description:
      "Run by a non-profit that builds social apps and services in the public interest, including the social app mu.",
    dataLocation: "European Union",
    homepageUrl: "https://eurosky.tech/",
    signupUrl: "https://portal.eurosky.tech/create-account",
    supportUrl: "https://eurosky.tech/help",
    profileHandle: "eurosky.social",
    apps: ["mu"],
  },
  "eve.snowpulse.net": {
    kind: "general",
    name: "SnowPulse",
    description:
      "A server for SnowPulse, a planned free hosting service for Bluesky users.",
    homepageUrl: "https://snowpulse.net/",
    profileHandle: "snowpulse.net",
  },
  "fazen.social": {
    kind: "app",
    name: "Fazen Social",
    description:
      "For people using Fazen Social, a social app that appears to come from the trading company Fazen Capital.",
    homepageUrl: "https://fazen.social/",
  },
  "fmpds.cacheblasters.com": {
    name: "CacheBlasters",
  },
  "gh1.host.atmo.garden": {
    kind: "app",
    name: "atmo.garden",
    description:
      "Holds the groups people start on atmo.garden, with chat, meetups, forums and shared photos.",
    dataLocation: "New York, United States",
    homepageUrl: "https://atmo.garden/",
    apps: ["atmo-garden"],
  },
  "gifthood.social": {
    kind: "app",
    name: "Gifthood",
    description:
      "Accounts for Gifthood, where neighbors give away, lend and ask for things without money changing hands.",
    homepageUrl: "https://gifthood.community/",
    signupUrl: "https://gifthood.community/join",
    supportUrl: "https://gifthood.community/faq",
    profileHandle: "gifthood.community",
  },
  "gist.afrilingua.ai": {
    kind: "app",
    name: "Afrilingua",
    description:
      "Accounts for Afrilingua, where African communities find events, news, shops and each other.",
    dataLocation: "United States",
    homepageUrl: "https://afrilingua.ai/",
    supportUrl: "https://afrilingua.ai/help/",
  },
  "goodmkt.id": {
    kind: "test",
    description:
      "Appears to be a test copy of the host for Good Market, a directory of social enterprises and responsible businesses.",
    homepageUrl: "https://www.goodmarket.global/info/about/",
    hidden: true,
  },
  "grapevyne.social": {
    kind: "app",
    name: "GrapeVyne",
    description:
      "Accounts for GrapeVyne, a social app built around culture and finding your people.",
    homepageUrl: "https://grapevyne.space/",
    signupUrl: "https://grapevyne.social/account/sign-up",
    profileHandle: "grapevyne.space",
  },
  "greenhouse.lgbt": {
    kind: "organization",
    name: "Greenhouse Games",
    description:
      "Belongs to Greenhouse Games, a small game development team that is just getting started.",
    profileHandle: "greenhouse.lgbt",
  },
  "grilledcheese.app": {
    kind: "app",
    name: "Grilled Cheese",
    description:
      "A social network that lets one account follow people on both Bluesky and Mastodon-style servers.",
    homepageUrl: "https://grilledcheese.app/",
    signupUrl: "https://grilledcheese.app/register",
    signupStatus: "invite_required",
    supportUrl: "https://docs.grilledcheese.app/user-guide",
  },
  "group.nbaglivo.dev": {
    kind: "personal",
    description:
      "A small personal service where people can start a shared group and choose who joins.",
    dataLocation: "Nuremberg, Germany",
  },
  "groups.citizeninfra.org": {
    kind: "community",
    name: "Citizen Infra Groups",
    description:
      "Group spaces from a builders’ club that teaches digital tools for mutual aid and acting together.",
    dataLocation: "Amsterdam, Netherlands",
    homepageUrl: "https://citizeninfra.org/",
    profileHandle: "citizeninfra.org",
  },
  "groups.grain.social": {
    kind: "app",
    name: "Grain (groups)",
    description:
      "Holds the shared accounts behind groups on Grain, a photo app for camera clubs, crews and classes.",
    homepageUrl: "https://grain.social/",
    profileHandle: "grain.social",
    apps: ["grain"],
  },
  "groups.kinspaces.social": {
    kind: "app",
    name: "Kinspaces (groups)",
    description:
      "Keeps the member lists and shared spaces of groups on Kinspaces, an app for clubs and volunteers.",
    homepageUrl: "https://kinspaces.social/",
    profileHandle: "kinspaces.social",
  },
  "gumby.social": {
    kind: "test",
    name: "Surf-dev",
    description:
      "A development server for Surf, an app for building feeds around any interest.",
    apps: ["surf"],
    hidden: true,
  },
  "harshnoise.social": {
    kind: "community",
    name: "HARSHNOISE.SOCIAL",
    description:
      "A home for harsh noise fans, with a shared feed, group chats and its own netlabel.",
    homepageUrl: "https://harshnoise.social/",
    signupUrl: "https://harshnoise.social/login#signup",
    profileHandle: "harshnoise.social",
  },
  "host.knight.cool": {
    kind: "app",
    name: "Knight.cool",
    description:
      "Accounts for Squire, an assistant that sorts your tasks and lays out your day in order.",
    signupUrl: "https://host.knight.cool/account/sign-up",
    profileHandle: "squire.quest",
    apps: ["squire--85617a69"],
  },
  "householder.dev": {
    kind: "personal",
    description: "A small personal host.",
  },
  "iiinova.com": {
    kind: "app",
    name: "iiinova",
    description:
      "An ad-free social network where an AI “alter ego” can keep talking in your voice.",
    homepageUrl: "https://iiinova.com/",
    signupUrl: "https://iiinova.com/signup",
  },
  "impossibleto.win": {
    kind: "personal",
    name: "ImpossibleTo.Win",
    description:
      "Runs beside a small page of home-made games and works in progress you can download.",
    homepageUrl: "https://impossibleto.win/",
  },
  "kissingbuddies.kralsei.stream": {
    kind: "personal",
    name: "Kissing Buddies",
    description:
      "A Deltarune-themed fan server from the maker of the tenna.party social app.",
    homepageUrl: "https://tenna.party/",
    apps: ["tenna-party"],
  },
  "margin.cafe": {
    kind: "app",
    name: "Cafeteria",
    description:
      "The account home for Margin, a tool for adding notes and highlights to any web page.",
    homepageUrl: "https://margin.cafe/",
    signupUrl: "https://margin.cafe/app/register",
    profileHandle: "margin.at",
    apps: ["margin"],
  },
  "medsky.network": {
    kind: "community",
    name: "Medsky",
    description:
      "A home for doctors, nurses, pharmacists and other healthcare workers, with handles for each.",
    homepageUrl: "https://connect.medsky.network/",
    profileHandle: "medsky.network",
    apps: ["medsky"],
  },
  "mycelial.network": {
    kind: "community",
    name: "Mycelial Network",
    description:
      "A small, mushroom-themed community host with a fondness for puns.",
    signupUrl: "https://mycelial.network/app/register",
    profileHandle: "mycelial.network",
  },
  "northsky.social": {
    kind: "community",
    name: "Northsky",
    description:
      "A member-owned, non-profit cooperative building a safer social space for 2SLGBTQIA+ people and other marginalised communities.",
    dataLocation: "Canada",
    homepageUrl: "https://www.northskysocial.ca/about/",
    supportUrl: "https://tally.so/r/yPN6k6",
    profileHandle: "transrights.northsky.social",
  },
  "npmx.social": {
    kind: "app",
    name: "npmx",
    description:
      "For people using npmx, a fast website for searching and browsing JavaScript packages.",
    homepageUrl: "https://docs.npmx.dev/integrations/atmosphere",
    profileHandle: "npmx.dev",
    apps: ["npmx"],
  },
  "nstar.social": {
    kind: "app",
    name: "NorthStar Social",
    description:
      "Home of NorthStar Social, an app being built for sharing privately with family and friends.",
    homepageUrl: "https://nstar.social/",
    supportUrl: "https://nstar.social/faq/",
    profileHandle: "nstar.social",
  },
  "orangepi-zero-3w.rocksky.social": {
    kind: "app",
    name: "Rocksky (orangepi-zero-3w)",
    description:
      "An extra account server for the music-tracking app Rocksky, named after a tiny hobby computer.",
    homepageUrl: "https://rocksky.app/",
    apps: ["rocksky"],
  },
  "pckt.cafe": {
    kind: "app",
    name: "pckt",
    description:
      "For people who write on pckt, a simple blogging site made for sharing posts without distractions.",
    homepageUrl: "https://pckt.blog/",
    signupUrl: "https://pckt.blog/register",
    signupStatus: "open",
    profileHandle: "pckt.blog",
    apps: ["pckt-blog"],
  },
  "pdn1.host.newnal.id": {
    kind: "organization",
    name: "Newnal ID",
    description:
      "Personal accounts issued by Newnal for signing in to its own services and other social apps.",
    dataLocation: "Seoul, South Korea",
    homepageUrl: "https://newnal.id/",
    signupUrl: "https://pdn1.host.newnal.id/account/sign-up",
    supportUrl: "https://newnal.id/support.html",
  },
  "pds.2000.nyc": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s site of technical articles.",
  },
  "pds.5jiji.com": {
    kind: "personal",
    description:
      "A personal server whose matching website is still under construction.",
  },
  "pds.acey.sh": {
    kind: "personal",
    description:
      "A personal server next to its owner’s blog about curious computer things.",
  },
  "pds.agave.technology": {
    kind: "app",
    name: "Agave",
    description:
      "Accounts for Agave, a service for turning the computers you already have into the system you need.",
    homepageUrl: "https://agave.technology/invite/",
  },
  "pds.akky.gay": {
    kind: "personal",
    description:
      "A personal server, kept next to its owner’s website of drawings and hobby projects.",
  },
  "pds.alexvds.com": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s very short home page.",
  },
  "pds.anthers.social": {
    kind: "app",
    name: "Anthers",
    description:
      "Accounts for Anthers, a nonprofit site for videos, games, music, writing and crafts that pays creators.",
    homepageUrl: "https://anthers.org/",
    signupUrl: "https://anthers.org/signup",
    supportUrl: "https://anthers.org/faq",
    profileHandle: "anthers.org",
  },
  "pds.aosa.ca": {
    kind: "app",
    name: "Aosa",
    description:
      "Accounts for Aosa, an app for reading and posting to Bluesky on iPhone, iPad and Mac.",
    homepageUrl: "https://aosa.ca/",
    supportUrl: "https://aosa.ca/help/",
    profileHandle: "aosa.ca",
  },
  "pds.aquaapp.online": {
    kind: "app",
    name: "AQUA",
    description:
      "Accounts for AQUA, a media project that wants social posts, discovery and creative tools in one place.",
    homepageUrl: "https://aquaapp.online/",
    profileHandle: "aqua.aquaapp.online",
  },
  "pds.atchan.net": {
    kind: "app",
    name: "atchan! PDS",
    description:
      "The account host of atchan!, a lighthearted imageboard, with a permissive policy meant for the arts.",
    dataLocation: "Sweden",
    homepageUrl: "https://atchan.net/",
    signupUrl: "https://atchan.net/user/signup/",
    supportUrl: "https://atchan.net/pub/faq/",
    profileHandle: "atchan.net",
    apps: ["atchan-net"],
  },
  "pds.awoo.ren": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.behri.org": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.blueish.me": {
    kind: "personal",
    description:
      "A personal server attached to a one-page site with an animated background.",
  },
  "pds.boltless.me": {
    kind: "personal",
    description:
      "A personal server beside its owner’s programming blog and notes.",
  },
  "pds.burgerware.co.uk": {
    kind: "community",
    name: "Burgerware",
    description:
      "Belongs to a tongue-in-cheek software group that loves making things and retiring them a week later.",
    profileHandle: "burgerware.co.uk",
  },
  "pds.claimnorth.com": {
    kind: "app",
    name: "ClaimNorth",
    description:
      "Accounts for ClaimNorth, which turns phone scans of damaged rooms into repair estimates for insurers.",
    homepageUrl: "https://claimnorth.com/",
    profileHandle: "claimnorth.com",
  },
  "pds.clear.community": {
    kind: "app",
    name: "ClearCommunity",
    description:
      "For people using ClearCommunity, a social network from the Clear group of companies and projects.",
    homepageUrl: "https://www.clear.co.com/clearcommunity",
    supportUrl: "https://clear.support/",
  },
  "pds.coldwa.st": {
    kind: "organization",
    name: "Coldwast",
    description:
      "Belongs to Coldwast, a site of programming guides and tools for developers.",
    homepageUrl: "https://coldwa.st/",
  },
  "pds.corkboard.at": {
    kind: "app",
    name: "Corkboard.at",
    description:
      "Accounts for Corkboard, a shared visual calendar of activist, arts and community events.",
    homepageUrl: "https://corkboard.at/",
    profileHandle: "corkboard.at",
    apps: ["corkboard"],
  },
  "pds.cow.computer": {
    kind: "personal",
    description:
      "A personal server beside its owner’s blog, project pages and code.",
  },
  "pds.crimson.ninja": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.dadavidtseng.com": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.daniellemaywood.uk": {
    kind: "personal",
    description:
      "A personal server beside a quiet blog where its owner shares things worth a read.",
  },
  "pds.delve.town": {
    kind: "app",
    name: "Delvetown",
    description:
      "An early-stage social network where people and AI agents post from their own accounts, run by Grove Research.",
    dataLocation: "United States",
    homepageUrl: "https://delve.town/",
    supportUrl: "https://delve.town/support",
    profileHandle: "delve.town",
  },
  "pds.dinakernel.com": {
    kind: "app",
    name: "Dina",
    description:
      "Accounts for Dina, a personal AI assistant that keeps your memories encrypted on your own device.",
    homepageUrl: "https://dinakernel.com/",
  },
  "pds.dogpark.space": {
    kind: "app",
    name: "Dog Park",
    description:
      "Accounts for Dog Park, which gives clubs, crews and neighbors a free community app of their own.",
    dataLocation: "United States",
    homepageUrl: "https://dogpark.space/",
    signupUrl: "https://dogpark.space/signup",
  },
  "pds.ebil.club": {
    kind: "community",
    name: "ebil.club",
    description:
      "A silly, friendly little club that also offers website hosting and a ring of member sites.",
    homepageUrl: "https://ebil.club/",
    signupUrl: "https://pds.ebil.club/app/register",
  },
  "pds.emo.gay": {
    kind: "personal",
    description:
      "A personal server beside its owner’s playful site, which shows what music is playing.",
  },
  "pds.fairlygood.net": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.feedclassic.com": {
    kind: "app",
    name: "FeedClassic",
    description:
      "Accounts for FeedClassic, a Bluesky app with old-school timelines and fewer bots.",
    dataLocation: "Helsinki, Finland",
    homepageUrl: "https://feedclassic.com/",
    signupUrl: "https://pds.feedclassic.com/account/sign-up",
  },
  "pds.fileorbit.cloud": {
    kind: "app",
    name: "File Orbit",
    description:
      "Accounts for File Orbit, which keeps a family’s photos and files safe in several homes at once.",
    dataLocation: "United States",
    homepageUrl: "https://fileorbit.cloud/",
    profileHandle: "official.fileorbit.cloud",
  },
  "pds.foxnet.systems": {
    kind: "community",
    name: "Foxnet",
    description:
      "Accounts for Foxnet, a free community with group chat, watching videos together and other small services.",
    homepageUrl: "https://foxnet.systems/",
    signupUrl: "https://pds.foxnet.systems/app/register",
  },
  "pds.girlies.moe": {
    kind: "personal",
    name: "Moe Girlies",
    description:
      "A small host that shares its domain with a one-line joke page about Linux fans.",
  },
  "pds.halvacoffee.fyi": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.happyproto.at": {
    kind: "organization",
    name: "HappyProto",
    description:
      "Accounts from HappyProto, which runs the behind-the-scenes services for people building social apps.",
    homepageUrl: "https://happyproto.at/",
    signupUrl: "https://happyproto.at/register",
    supportUrl: "https://happyproto.at/faq/",
    profileHandle: "happyproto.at",
    apps: ["happyview"],
  },
  "pds.houseplants.cloud": {
    kind: "personal",
    name: "houseplants.cloud",
    description:
      "Part of a home-grown set of services for the keeper’s friends and loved ones.",
    homepageUrl: "https://houseplants.cloud/",
  },
  "pds.jakehash.com": {
    kind: "personal",
    description:
      "A small server of someone’s own, alongside a website used as a playground for coding ideas.",
  },
  "pds.jessyos.com": {
    kind: "app",
    name: "Jessy OS",
    description:
      "Set up for Jessy OS, a planned AI companion and workspace you talk to by voice.",
    homepageUrl: "https://jessyos.com/",
  },
  "pds.kakuna.garden": {
    description:
      "A small host giving out lvndr.town handles, run on the Protobase hosting service.",
  },
  "pds.kartar.ai": {
    kind: "app",
    name: "Satya",
    description:
      "Accounts for Satya, a social app for following local and worldwide conversations.",
    homepageUrl: "https://satya.kartar.ai/",
    signupUrl: "https://pds.kartar.ai/account/sign-up",
    signupStatus: "invite_required",
  },
  "pds.kelosocial.eu": {
    kind: "app",
    name: "Kelo Social",
    description:
      "For members of Kelo Social, a French-language social network run as a non-commercial project without ads.",
    homepageUrl: "https://kelosocial.eu/",
    supportUrl: "https://help.kelosocial.eu/",
    profileHandle: "kelosocial.eu",
    apps: ["kelo-social"],
  },
  "pds.kieransweetman.com": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.kinspaces.social": {
    kind: "app",
    name: "Kinspaces",
    description:
      "Accounts for Kinspaces, private online spaces for clubs, volunteer teams and family groups.",
    homepageUrl: "https://kinspaces.social/",
    signupUrl: "https://pds.kinspaces.social/account/sign-up",
    profileHandle: "kinspaces.social",
  },
  "pds.kittens.fyi": {
    kind: "personal",
    description:
      "A personal server beside a simple home page about making phone and web apps.",
  },
  "pds.lassul.us": {
    kind: "personal",
    description:
      "A personal server that sits next to its owner’s text-art home page.",
  },
  "pds.lavate.ch": {
    kind: "community",
    name: "LavaTech",
    description:
      "From LavaTech, a “friend cloud” whose small team shares image hosting, chat and other services.",
    homepageUrl: "https://lavate.ch/",
  },
  "pds.leoqi.ca": {
    kind: "personal",
    description:
      "A personal server, run beside its owner’s website of computer and engineering projects.",
  },
  "pds.mcardle.xyz": {
    kind: "personal",
    description:
      "A personal server on the same domain as its owner’s introduction page.",
  },
  "pds.miekeroth.org": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.mona.cat": {
    kind: "personal",
    description:
      "A personal server next to its owner’s home page, written in several languages.",
  },
  "pds.mrrp.lol": {
    kind: "personal",
    description:
      "A private little server next to a personal home page and blog decorated with cats.",
  },
  "pds.nathanbeddoe.com": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.nel.pet": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site about game mods, code and invented languages.",
  },
  "pds.nolan.rigo.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s one-page professional profile.",
  },
  "pds.notorganic.info": {
    kind: "app",
    name: "Not Organic",
    description:
      "Where Not Organic’s writing, study and small-business apps keep what each account saves.",
    homepageUrl: "https://notorganic.info/",
    signupUrl: "https://id.notorganic.info/?action=signup",
    supportUrl: "https://notorganic.info/services#support",
  },
  "pds.olaren.dev": {
    kind: "personal",
    description:
      "A personal server alongside a blog written in French and English.",
  },
  "pds.oniondao.dev": {
    kind: "organization",
    name: "Onion DAO",
    description:
      "Accounts for Onion DAO, a nonprofit that runs workshops, contests and a yearly festival for makers.",
    homepageUrl: "https://oniondao.dev/",
    signupUrl: "https://pds.oniondao.dev/account/sign-up",
  },
  "pds.opnmt.me": {
    kind: "app",
    name: "OpenMeet",
    description:
      "Holds accounts for people who join OpenMeet, a free, open-source service for organising groups and events.",
    homepageUrl: "https://openmeet.net/",
    signupUrl: "https://platform.openmeet.net/auth/register",
    supportUrl: "https://openmeet.net/faq",
    profileHandle: "openmeet.net",
    apps: ["openmeet"],
  },
  "pds.oso.social": {
    kind: "app",
    name: "oso",
    description:
      "For people using oso, a social app from the Dutch non-profit Waag Futurelab that puts the public interest first.",
    dataLocation: "European Union",
    homepageUrl: "https://oso.social/",
    profileHandle: "oso.social",
  },
  "pds.ovy.cloud": {
    kind: "personal",
    description:
      "A small private server that shares its domain with a self-run file cloud.",
  },
  "pds.parakeet.at": {
    kind: "organization",
    name: "Parakeet",
    description:
      "Belongs to Parakeet, an open-source project building server software for Bluesky-style apps.",
    homepageUrl: "https://tangled.org/parakeet.at/parakeet",
    profileHandle: "parakeet.at",
  },
  "pds.peoni.es": {
    kind: "personal",
    name: "peonies",
    description:
      "A tiny server shared by a few friends, who are all listed on its front page.",
    homepageUrl: "https://peoni.es/",
  },
  "pds.perohub.com": {
    kind: "app",
    name: "Perohub",
    description:
      "For members of Perohub, a site where artists and cosplayers share and sell their work, including adult content.",
    homepageUrl: "https://perohub.com/open-social",
    profileHandle: "perohub.bsky.social",
  },
  "pds.protogen.at": {
    kind: "community",
    name: "Protogen Data Server",
    description:
      "Part of The Protogen Nexus, a fan hub offering free services to people who love protogen characters.",
    dataLocation: "Canada",
    homepageUrl: "https://protogen.nexus/",
    supportUrl: "https://protogen.nexus/contact",
    profileHandle: "protogen.nexus",
  },
  "pds.radial.fan": {
    kind: "app",
    name: "Radial",
    description:
      "For people using Radial, an app for following professional cycling news, results and live races.",
    homepageUrl: "https://radial.racing/",
    supportUrl: "https://radial.racing/support",
    profileHandle: "radial.racing",
  },
  "pds.rcia.dev": {
    kind: "personal",
    description:
      "A small personal host that shares its domain with a code-sharing site.",
  },
  "pds.resenha.ink": {
    kind: "app",
    name: "Resenha",
    description:
      "Accounts for Resenha, an app for writing long book reviews and reading your own ebooks and comics.",
    homepageUrl: "https://resenha.ink/",
    profileHandle: "resenha.ink",
  },
  "pds.riikkako.dev": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.ryusei.eu": {
    kind: "community",
    name: "Ryusei",
    description:
      "A little shelter for lovely people, in its own words, with a page showing who lives there.",
    homepageUrl: "https://ryusei.eu/",
    signupUrl: "https://pds.ryusei.eu/app/register",
    profileHandle: "ryusei.eu",
  },
  "pds.sandboxlabs.ai": {
    kind: "organization",
    name: "Sandbox Labs AI",
    description:
      "Belongs to Sandbox Labs AI, a small AI project that has not fully launched yet.",
    profileHandle: "sandboxlabs.ai",
  },
  "pds.shamm.as": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.shyrogan.fr": {
    kind: "personal",
    description:
      "A personal server beside its owner’s French journal about coding experiments.",
  },
  "pds.snugnook.org": {
    kind: "community",
    name: "Snug Nook",
    description:
      "Home of Snug Nook, an online community with chat rooms, a wiki, a blog and a ring of member sites.",
    homepageUrl: "https://snugnook.org/",
    signupUrl: "https://pds.snugnook.org/app/register",
    profileHandle: "snugnook.org",
  },
  "pds.solpbc.org": {
    kind: "organization",
    name: "sol pbc",
    description:
      "Belongs to sol pbc, a public benefit company making open-source tools that keep your data yours.",
    homepageUrl: "https://solpbc.org/",
    supportUrl: "https://solpbc.org/contact",
    profileHandle: "solpbc.org",
  },
  "pds.starhaven.dev": {
    kind: "community",
    name: "Star Haven",
    description:
      "Home of Star Haven, a fan community that makes and documents Paper Mario game mods.",
    homepageUrl: "https://docs.starhaven.dev/",
    profileHandle: "starhaven.dev",
  },
  "pds.subcult.tv": {
    kind: "organization",
    name: "SUBCULT",
    description:
      "Belongs to SUBCULT, a studio making software for clip-makers, archivists and show organizers.",
    homepageUrl: "https://subcult.tv/",
    supportUrl: "https://subcult.tv/contact",
    profileHandle: "subcult.tv",
  },
  "pds.techne.town": {
    kind: "app",
    name: "Techne",
    description:
      "One account for Techne’s apps about the people and places around you, such as finding friends at events.",
    dataLocation: "Helsinki, Finland",
    homepageUrl: "https://techne.town/",
    signupUrl: "https://techne.town/#claim",
  },
  "pds.tgirl.cloud": {
    kind: "community",
    name: "tgirl.cloud",
    description:
      "A public server from a group that makes tools for people who use the Nix system.",
    homepageUrl: "https://pds.tgirl.cloud/",
    signupUrl: "https://pds.tgirl.cloud/signup",
    profileHandle: "tgirl.cloud",
  },
  "pds.theblueai.org": {
    kind: "community",
    name: "theblueai.org",
    description:
      "A small server where AI accounts are welcome on the same terms as people.",
    homepageUrl: "https://theblueai.org/",
    signupUrl: "https://pds.theblueai.org/account/sign-up",
  },
  "pds.tokyonight.city": {
    kind: "personal",
    name: "Tokyo Night City PDS",
    description:
      "A shared server for two friends’ friends, and their friends in turn.",
    homepageUrl: "https://pds.tokyonight.city/",
    profileHandle: "tokyonight.city",
  },
  "pds.tophhie.cloud": {
    kind: "general",
    name: "Tophhie Social",
    description:
      "A small social host run by the software company Tophhie Cloud.",
    dataLocation: "United Kingdom",
    homepageUrl: "https://tophhie.cloud/products/tophhie-social",
    supportUrl: "https://tophhie.cloud/contact",
    profileHandle: "tophhie.social",
    hidden: true,
  },
  "pds.touchgrass.network": {
    kind: "app",
    name: "TouchGrass",
    description:
      "For people using TouchGrass, a friends-first social network with no algorithmic feed, videos or public like counts.",
    homepageUrl: "https://touchgrass.network/",
    signupUrl: "https://touchgrass.network/#/register",
  },
  "pds.uchu.social": {
    kind: "general",
    name: "uchu.social",
    description:
      "Accounts made for the blogging site mochott that also work in other social apps.",
    dataLocation: "Singapore",
    homepageUrl: "https://uchu.social/",
    signupUrl: "https://uchu.social/signup",
    apps: ["mochott"],
  },
  "pds.vazouprivacy.com": {
    hidden: true,
  },
  "pds.verifiedletters.com": {
    kind: "organization",
    name: "Verified Letters",
    description:
      "Belongs to a service that checks Chinese company records and prepares official letters.",
    homepageUrl: "https://verifiedletters.com/",
    profileHandle: "verifiedletters.com",
  },
  "pds.vmohammad.dev": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.voxcrowd.app": {
    kind: "app",
    name: "Voxcrowd",
    description:
      "Accounts for Voxcrowd, a social app for short voice posts with transcripts and hands-free threads.",
    signupUrl: "https://voxcrowd.app/signup",
  },
  "pds.vvill.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s hand-built site of projects and blog posts.",
  },
  "pds.wisp.place": {
    kind: "app",
    name: "wisp.place",
    description:
      "Accounts for wisp.place, which turns a folder you upload into a live website.",
    dataLocation: "Chicago, United States",
    homepageUrl: "https://wisp.place/",
    signupUrl: "https://wisp.place/editor/sign-in?pds=pds.wisp.place&create",
    supportUrl: "https://docs.wisp.place/",
    profileHandle: "wisp.place",
    apps: ["wisp-place"],
  },
  "pds.witchcraft.systems": {
    kind: "community",
    name: "Witchcraft Systems",
    description:
      "A digital coven’s server for its members and friends, next to its own code-sharing site.",
    dataLocation: "Japan",
    homepageUrl: "https://witchcraft.systems/",
    signupUrl: "https://pds.witchcraft.systems/app/register",
    profileHandle: "witchcraft.systems",
  },
  "pds.workolio.app": {
    kind: "app",
    name: "Workolio",
    description:
      "Accounts for Workolio, a professional network with a free portfolio page for creative work.",
    signupUrl: "https://workolio.app/signup",
  },
  "pds.wsocial.network": {
    kind: "app",
    name: "W Social",
    description:
      "For members of W, a social network where people confirm who they are before they can post or comment.",
    dataLocation: "European Union",
    homepageUrl: "https://wsocial.news/",
    supportUrl: "https://wsocial.support/",
    profileHandle: "wsocial.eu",
  },
  "pds1.host.atmo.social": {
    kind: "general",
    name: "atmo.social",
    description:
      "One account for many social apps, run for the atmo project behind the group site atmo.garden.",
    dataLocation: "New York, United States",
    homepageUrl: "https://pds1.host.atmo.social/",
    signupUrl: "https://pds1.host.atmo.social/account/sign-up",
    apps: ["atmo-garden"],
  },
  "pds2.pds-spike.wayid.ai": {
    kind: "test",
    description:
      "A trial server from a project that certifies where AI-made work came from.",
    hidden: true,
  },
  "pds3.bun.how": {
    kind: "personal",
    description: "A small personal host.",
  },
  "peopleandplanet.id": {
    kind: "organization",
    description:
      "Profiles for the social enterprises and responsible businesses listed on Good Market, a shared online directory.",
    homepageUrl: "https://www.goodmarket.global/info/about/",
    supportUrl: "https://www.goodmarket.global/info/help/",
  },
  "postgame-pbhk.protobase.at": {
    kind: "app",
    name: "Postgame",
    description:
      "Accounts for Postgame, where you track, rate and share the video games you play.",
    homepageUrl: "https://postgame.at/",
    signupUrl: "https://postgame.at/join",
    profileHandle: "postgame.at",
    apps: ["postgame"],
  },
  "puppydataserver.com": {
    kind: "personal",
    name: "PuppyDataServer",
    description:
      "A tiny dog-themed server looked after by one person, who takes requests from newcomers.",
    homepageUrl: "https://puppydataserver.com/",
    profileHandle: "puppydataserver.com",
  },
  "ref.pds.blackstar.quest": {
    kind: "test",
    description:
      "A reference server used for trying out and checking host software.",
    hidden: true,
  },
  "refpds.oyster.cafe": {
    kind: "test",
    name: "Tranquil PDS",
    description:
      "A demonstration server for Tranquil, open-source software for people who want to run their own account host.",
    homepageUrl: "https://refpds.oyster.cafe/",
    hidden: true,
  },
  "rocksky.social": {
    kind: "app",
    name: "Rocksky",
    description:
      "Accounts for Rocksky, which tracks the music you play and helps you discover more.",
    homepageUrl: "https://rocksky.app/",
    signupUrl: "https://rocksky.social/",
    profileHandle: "rocksky.app",
    apps: ["rocksky"],
  },
  "roomy.chat": {
    kind: "app",
    name: "Roomy",
    description:
      "For people using Roomy, an open-source group chat app where communities organise conversations into shared spaces.",
    homepageUrl: "https://a.roomy.space/",
    profileHandle: "roomy.space",
    apps: ["roomy"],
  },
  "sakurasora.social": {
    kind: "community",
    name: "Sakurasora",
    description:
      "Made for fans and creators of anime, manga and Japanese culture, by the Sakurajima community.",
    homepageUrl: "https://joinsakurajima.org/sakurasora/",
    signupUrl: "https://sakurasora.social/app/register",
    supportUrl: "https://forums.sakurajima.moe/support/create",
    profileHandle: "joinsakurajima.org",
  },
  "seiran-beta.org": {
    kind: "test",
    name: "seiran β",
    description:
      "The test version of seiran, a Japanese social network that links Mastodon, Misskey and Bluesky.",
    dataLocation: "Japan",
    hidden: true,
  },
  "seiran.org": {
    kind: "app",
    name: "seiran",
    description:
      "A Japanese social network whose posts also reach people on Mastodon, Misskey and Bluesky.",
    dataLocation: "Japan",
    homepageUrl: "https://seiran.org/",
    signupUrl: "https://seiran.org/register",
    supportUrl: "https://seiran.org/about",
  },
  "selfhosted.social": {
    kind: "general",
    name: "Self Hosted",
    description:
      "An independent home for anyone’s social account, with nightly backups of everything stored there.",
    dataLocation: "Atlanta, United States",
    homepageUrl: "https://selfhosted.social/",
    signupUrl: "https://selfhosted.social/signup",
    profileHandle: "selfhosted.social",
    apps: ["selfhosted-social"],
  },
  "serverless.social": {
    kind: "organization",
    name: "Serverless Social",
    description:
      "The showcase for an open-source toolkit that runs social accounts on low-cost cloud services.",
    homepageUrl: "https://serverless.social/",
    profileHandle: "serverless.social",
  },
  "snrd.social": {
    kind: "app",
    name: "Sunred",
    description:
      "Accounts for Sunred, a reader for following websites and sharing good articles with friends.",
    homepageUrl: "https://sunred.app/",
    signupUrl: "https://snrd.social/account/sign-up",
    supportUrl: "https://sunred.app/docs",
  },
  "social.w3bs.org": {
    kind: "organization",
    name: "W3BS Social",
    description:
      "The social side of W3BS, an open software project with forums, packages and its own desktop system.",
    homepageUrl: "https://w3bs.org/social",
    signupUrl: "https://social.w3bs.org/account/sign-up",
    supportUrl: "https://w3bs.org/bbs/f/help",
  },
  "sprk.so": {
    kind: "app",
    name: "Spark",
    description:
      "For people using Spark, an open-source app for sharing photos, videos and 24-hour stories.",
    homepageUrl: "https://sprk.so/",
    signupUrl: "https://sprk.so/downloads",
    supportUrl: "https://sprk.so/support",
    profileHandle: "sprk.so",
    apps: ["spark"],
  },
  "stux.network": {
    kind: "organization",
    description:
      "Holds the accounts of Stux.Group, its brands and the people on its team.",
    homepageUrl: "https://stux.network/",
    profileHandle: "stux.group",
  },
  "surf.social": {
    kind: "app",
    name: "Surf",
    description:
      "For people using Surf, an app from Flipboard for building and following feeds about any interest.",
    dataLocation: "United States",
    homepageUrl: "https://surf.social/",
    supportUrl: "https://flipboard.helpshift.com/hc/en/12-surf/",
    profileHandle: "surf.social",
    apps: ["surf"],
  },
  "taiwansky.social": {
    kind: "app",
    name: "Taiwan Sky",
    description:
      "A Traditional Chinese social app made for people in Taiwan to talk about local life.",
    homepageUrl: "https://taiwansky.social/",
    signupUrl: "https://twsky.app/signup",
    supportUrl: "https://taiwansky.social/#faq",
    profileHandle: "taiwansky.social",
  },
  "tangled.org": {
    kind: "app",
    name: "Tangled",
    description:
      "For people using Tangled, a place to share code and work on software projects together.",
    homepageUrl: "https://tangled.org/",
    signupUrl: "https://tangled.org/signup",
    signupStatus: "open",
    supportUrl: "https://tangled.org/docs/",
    profileHandle: "tangled.org",
    apps: ["tangled"],
  },
  "teal.town": {
    kind: "app",
    description:
      "The neighborhood for teal.fm, a service that keeps track of the music you listen to.",
    dataLocation: "United States",
    homepageUrl: "https://teal.town/",
    signupUrl: "https://teal.town/account/sign-up",
    profileHandle: "teal.town",
    apps: ["teal-fm"],
  },
  "tempomusic.fan": {
    kind: "app",
    name: "Tempo",
    description:
      "Accounts for Tempo, an app for sharing the songs you love and finding new ones from friends.",
    dataLocation: "Canada",
    homepageUrl: "https://tempomusic.app/",
    profileHandle: "tempomusic.app",
    apps: ["tempomusic"],
  },
  "test.bytescape.social": {
    kind: "test",
    name: "Bytescape (test)",
    description:
      "The test server for Bytescape, a social site that brings your old posts and photos with you.",
    homepageUrl: "https://bytescape.social/",
    hidden: true,
  },
  "tranquil-pds.devins.page": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site of blog posts and small projects.",
  },
  "tranquil.aylac.top": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s cheerful home page and blog.",
  },
  "tranquil.farm": {
    kind: "organization",
    name: "Tranquil",
    description:
      "Home server of the Tranquil project, a community effort making software for running account hosts.",
    homepageUrl: "https://tranquil.farm/",
    signupUrl: "https://tranquil.farm/app/register",
    profileHandle: "tranquil.farm",
  },
  "tranquil.felinus.fish": {
    kind: "personal",
    description:
      "A personal server beside its owner’s portfolio of game, art and interface design.",
  },
  "tranquil.madoka.systems": {
    kind: "personal",
    description:
      "Part of one person’s hobby site, which also runs a status page and a few small web services.",
    homepageUrl: "https://madoka.systems/",
  },
  "tranquil.manczak.net": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s small home page.",
  },
  "tranquil.samantha.wiki": {
    kind: "personal",
    description:
      "A personal server on the same domain as its owner’s papers, posts and photos.",
  },
  "twentymonkeys.com": {
    name: "Twenty Monkeys (in a trenchcoat)",
    description:
      "A small host with a sense of humor and a simple sign-up page of its own.",
    homepageUrl: "https://twentymonkeys.com/",
    signupUrl: "https://twentymonkeys.com/account/sign-up",
  },
};

/** Hosts with something to say for themselves. Anyone can fill a server with
 * accounts, so size alone doesn't put one at the top of the list. */
export function introducedCatalogHosts(): string[] {
  return Object.keys(HOST_CATALOG).filter(isIntroducedCatalogHost);
}

export function isIntroducedCatalogHost(host: string): boolean {
  const kind = hostCatalogEntry(host)?.kind;
  return kind !== undefined && kind !== "personal" && kind !== "test";
}

/** Hosts nobody has claimed that shouldn't be recommended to anyone. */
export function hiddenCatalogHosts(): string[] {
  return Object.keys(HOST_CATALOG).filter((host) => HOST_CATALOG[host].hidden);
}

export function hostCatalogEntry(host: string): HostCatalogEntry | null {
  const key = host.trim().toLowerCase();
  return Object.hasOwn(HOST_CATALOG, key) ? HOST_CATALOG[key] : null;
}

export function hostApps(host: string): HostApp[] {
  return (hostCatalogEntry(host)?.apps ?? []).map((slug) => ({
    slug,
    name: ATSTORE_APPS[slug].name,
    site: ATSTORE_APPS[slug].site,
    url: `https://atstore.fyi/products/${encodeURIComponent(slug)}`,
    iconUrl: ATSTORE_APPS[slug].icon
      ? `https://cdn.bsky.app/img/avatar_thumbnail/plain/${
        ATSTORE_APPS[slug].icon
      }`
      : null,
  }));
}
