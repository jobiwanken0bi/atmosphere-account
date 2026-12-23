/**
 * What we know about each account host, gathered from the hosts' own pages,
 * terms and public server details, and matched to apps listed in ATStore.
 * Checked 22 December 2026. Edit it by hand from here on.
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
  /** Its Bluesky account: one in the host's own name, or its app's. Never one
   * that asks not to be shown to people who aren't logged in. */
  profileHandle?: string;
  /** That account's picture, as `did/cid`, for until we've fetched it. On a home
   * server it's the only one we show, so leave out photos of its owner. */
  avatar?: string;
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
    profileHandle: "a.tpro.to",
    avatar:
      "did:plc:keevicvqbezqzxbzxht7s5rw/bafkreig6642r4yavpv4gn47uhbvmdjsdmqjpk77zaphdqvw47fu32idgr4",
  },
  "account.cavu.social": {
    kind: "app",
    name: "cavu.social",
    description:
      "Accounts for Cavu’s online book reader and its collection of small browser games.",
    dataLocation: "United States",
    homepageUrl: "https://cavu.social/",
    signupUrl: "https://account.cavu.social/account/signup",
    profileHandle: "cavu.page",
    avatar:
      "did:plc:citulkqjdzbnf7wd5xb6lled/bafkreif3fvcu6k53baqfiiwdkkvvgrzo4om345e5ttpraomfr3mtskznpm",
    apps: ["cavu-page"],
  },
  "ansel.grainsocial.network": {
    kind: "app",
    name: "Grain",
    description:
      "Holds the grain.social accounts of people who joined through Grain, a photo-sharing app.",
    homepageUrl: "https://grain.social/",
    profileHandle: "grain.social",
    avatar:
      "did:plc:e7rftrdyz5e2rw4y6ocszew2/bafkreidk6lhricxaf2fbnjhrr4tryxk4qc6o4fnlzc2lnrminue32hm7am",
    apps: ["grain"],
  },
  "ao.oyster.cafe": {
    kind: "personal",
    description:
      "A small server from a developer who works on Tangled and on software for running account hosts.",
    profileHandle: "oyster.cafe",
    avatar:
      "did:plc:3fwecdnvtcscjnrx2p4n7alz/bafkreignjrzwbffcnupr3aneesxdtevpz7vcit3rwgweyetswkebolcjvq",
  },
  "app.aidme.site": {
    description:
      "A host giving out aidme.site handles. It hasn’t said who runs it or what it’s for.",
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
    avatar:
      "did:plc:4fzahupk6xld73q44nddw26p/bafkreifb6gsd5yv2putcud47wbw3ijk7on7w5l2fgcqk2rjp3lvz4fthse",
  },
  "arc.shxre.one": {
    kind: "app",
    name: "SHXRE",
    description:
      "Accounts for SHXRE, a social app with a For You feed and short videos.",
    homepageUrl: "https://shxre.one/",
  },
  "ashy.at": {
    kind: "personal",
    description: "A small invite-only server giving out ashy.at handles.",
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
    profileHandle: "arimelody.space",
    avatar:
      "did:plc:yct6cvgfipngizry5umzkxr3/bafkreifsuacnpljyxjq3jslwobnepcfv7p2pdlrqhid62sp2potj4mitgi",
  },
  "at.celestial.moe": {
    kind: "personal",
    description:
      "A personal server tucked behind its owner’s site of posts, projects, music and anime.",
    profileHandle: "celestial.moe",
    avatar:
      "did:plc:z6kjxgokgzbhosk6a6c3qd54/bafkreihz5ronwv5lgv4l3bkuc7u6t4eianuk73q34k5ptcgp7fqyt2wrmi",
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
    profileHandle: "equinoxx.dev",
    avatar:
      "did:plc:6maenrf7o56c4pqzhmztcwnv/bafkreifcpbsty3rtidmj2coafqmorlukv7c7kktdbtcnrq3ctnpe72dgqa",
  },
  "at.flkn.dev": {
    kind: "personal",
    description: "A small personal host.",
    profileHandle: "flkn.dev",
    avatar:
      "did:plc:dafa2bnka2kmogfvnw6mg26e/bafkreigripzx4sxn5nf6j7xxlaoktowdaihvddvpja6jo3ugqggs2l3nxq",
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
    profileHandle: "mae.wtf",
    avatar:
      "did:plc:nhj3ztssujixe2rxi2l6ftxr/bafkreifufgspydac7vhlxk6crselnqnah4aolvtm24bgsl6gpm4p4522qu",
  },
  "at.paperclover.net": {
    kind: "personal",
    description:
      "A personal server, run beside its owner’s online museum of music, videos and art.",
    profileHandle: "paperclover.net",
  },
  "at.rita.moe": {
    kind: "community",
    name: "Rita.moe",
    description:
      "One of a handful of self-run services, alongside code hosting, text snippets and file sharing.",
    dataLocation: "Falkenstein, Germany",
    homepageUrl: "https://rita.moe/",
    signupUrl: "https://at.rita.moe/account/sign-up",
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
    avatar:
      "did:plc:rxfahqap35ihc3o23wtmtgau/bafkreifs72iwxdka4ys5b4miurbkdkqbvrhv7uiathggvabjv3wpr347ty",
    apps: ["atmos"],
  },
  "atp.tochu-cha.net": {
    kind: "personal",
    description: "A small personal host.",
    profileHandle: "atp.tochu-cha.net",
    avatar:
      "did:web:atp.tochu-cha.net/bafkreifrrwzhlusmjt2m6oyrwo5aciwk2mxoiwoytdmi5pucsdt2hzjy54",
  },
  "atpds.solar1st.xyz": {
    kind: "personal",
    description:
      "A personal server with a bare-bones home page on the same domain.",
    profileHandle: "solar1st.xyz",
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
  "atproto.funnydragons.lol": {
    kind: "personal",
    description: "A small invite-only server giving out drac.gay handles.",
  },
  "atproto.okaits7534.net": {
    kind: "personal",
    description:
      "A personal server beside its owner’s Japanese-language home page and tech blog.",
    profileHandle: "okaits7534.net",
    avatar:
      "did:plc:2qxb4oswy43ltribdv4oyz4e/bafkreiewt337utnnj4na66t5dtub2nsctlck3nkxcecua6y6hmsyhx6uxm",
  },
  "atproto.openclaw-france.fr": {
    kind: "community",
    name: "OpenClaw France",
    description:
      "Run by a French site with free guides to personal AI agents and an AI-written news feed.",
    homepageUrl: "https://openclaw-france.fr/",
    profileHandle: "communaute-ia.fr",
    avatar:
      "did:plc:huj2ftwzvmbleul52lf6wjny/bafkreigvl3nvjhudiqn7zcjei7pxp4d3hcz3d7ra5b4byi3c4xoxqmx4qm",
  },
  "atproto.pnm.tf": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site of posts and collected links.",
  },
  "bivri.net": {
    description:
      "A small host giving out bivri.net handles. Its first accounts look like tests.",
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
    description:
      "A personal server from someone who writes stories, takes photos and tinkers with computers.",
    profileHandle: "exentio.sexy",
    avatar:
      "did:plc:gan3ycbgo4qmh3mevps7ovfc/bafkreifssvtolze6rgrkj646x3iwzpesinnl6nalhh5ympjq5yns3jio2u",
  },
  "bluesky.strawhats.cc": {
    kind: "organization",
    name: "Strawhat Tech",
    description:
      "Belongs to Strawhat Tech, a small technology project whose website is still being set up.",
  },
  "bsky.africa": {
    kind: "general",
    name: "Blue Nile PDS",
    description:
      "An invite-only host giving out bsky.africa handles, and accounts for the blogging site nomadlife.",
    homepageUrl: "https://bsky.africa/",
  },
  "bsky.day": {
    kind: "general",
    description:
      "An independent Japanese host offering bsky.day handles, with pages in Japanese and English.",
    homepageUrl: "https://bsky.day/",
    signupUrl: "https://bsky.day/account/sign-up",
    profileHandle: "admin.bsky.day",
  },
  "bsky.gear-hound.com": {
    kind: "organization",
    name: "GearHound",
    description:
      "Belongs to GearHound, a site of camping and hiking gear reviews for people with dogs.",
    homepageUrl: "https://gear-hound.com/",
    profileHandle: "gearhound.bsky.gear-hound.com",
    avatar:
      "did:plc:agp2kmwpf2crhexcnxwlxthv/bafkreictbsgq6w7jyww6plud7ysj7tbjsr6todt2224q2v6x6idlfrtfsa",
  },
  "bsky.healthtech.wiki": {
    kind: "organization",
    name: "Healthtech Wiki",
    description:
      "Belongs to Healthtech Wiki, an open knowledge base about where healthcare meets technology.",
    homepageUrl: "https://healthtech.wiki/",
    profileHandle: "healthtech.wiki",
    avatar:
      "did:plc:o72d6snczglr4xy76svg24tx/bafkreicjcq5ay56x2gzfijnoatva447lxr7r23xkpge3ycrodgfq3nq7zy",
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
    description:
      "A personal server from an engineer and editor who works on misinformation in the news.",
    profileHandle: "pratiksinha.com",
  },
  "bsky.tuna2134.dev": {
    kind: "personal",
    description:
      "A personal server from a developer who is learning how internet infrastructure works.",
    profileHandle: "tuna2134.dev",
    avatar:
      "did:plc:uvo5nyewgbacopeh4ykbdqsx/bafkreidg2sgtujmrwjvod474mpu5tecbbewyqe7jds7g2p24a57t7o46qu",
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
    description: "A personal server from a Python developer.",
    profileHandle: "csw.im",
    avatar:
      "did:plc:xvdgjmut744s44wzuxi4mpdc/bafkreibcji5wtqi5gkp2ce6pvmbvgmtfkf26cllvsjx3mmgr7xxoosvdoe",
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
    avatar:
      "did:plc:mari7tdfishj52vvapabuj5o/bafkreig4pva6vdgcofsduwv3rjj3cvl5pbha743yy3i7dqzqnbqr7dyghq",
  },
  "earth.snowpulse.net": {
    kind: "general",
    name: "SnowPulse",
    description:
      "A second server for SnowPulse, a planned free hosting service, with its own merciasky.net handles.",
    homepageUrl: "https://snowpulse.net/",
    profileHandle: "snowpulse.net",
  },
  "ekamdor.social": {
    kind: "app",
    name: "EkamDor",
    description:
      "Accounts for EkamDor, a planned social network built around privacy and choosing what’s in your feed.",
    homepageUrl: "https://www.ekamdor.com/",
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
    avatar:
      "did:plc:agunb4vr2odv44pivoit5exd/bafkreia72a6xfdr2o7tfjpen7rftepmh46wj2hcpkxiyztajhjvwzptnmy",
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
    description:
      "A small host that shares its domain with a few other services.",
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
    avatar:
      "did:plc:7prvtl4j6wsfmkrfrnwknuxj/bafkreib5evb5h3omg6dcp5jpyrbxzidr46xwmkhrv4bzofmntzilv56smm",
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
    avatar:
      "did:plc:25q3gss3nwssw4uhyb2udtzj/bafkreif76cwvphfpkiub3frwgtypc7st7azrf3ag2hveo4v5ce74b55psy",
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
    avatar:
      "did:plc:e7rftrdyz5e2rw4y6ocszew2/bafkreidk6lhricxaf2fbnjhrr4tryxk4qc6o4fnlzc2lnrminue32hm7am",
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
    avatar:
      "did:plc:kcvtej2deznsbxm5tn4m2jmg/bafkreih7l534ylirsmqqo2fqrusv3t6zsl2pusvnv2atogwv4sdkixgz4y",
  },
  "host.knight.cool": {
    kind: "app",
    name: "Knight.cool",
    description:
      "Accounts for Squire, an assistant that sorts your tasks and lays out your day in order.",
    signupUrl: "https://host.knight.cool/account/sign-up",
    profileHandle: "squire.quest",
    avatar:
      "did:plc:hwrvjq2sdnwezsciqr4vtngf/bafkreifuj6s5iwknluq2usynlw4p2ydyqtacgnm5vorbtuza6gaexi3n2a",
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
  "jockstrap.cloud": {
    description:
      "A small invite-only server giving out jockstrap.cloud handles.",
  },
  "kissingbuddies.kralsei.stream": {
    kind: "personal",
    name: "Kissing Buddies",
    description:
      "A Deltarune-themed fan server from the maker of the tenna.party social app.",
    homepageUrl: "https://tenna.party/",
    apps: ["tenna-party"],
  },
  "magallan.online": {
    kind: "personal",
    description:
      "Shares its address with Magallan, a small Minecraft server with its own map and player stats.",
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
    avatar:
      "did:plc:hd564mpf6bekrwzyhvujs54b/bafkreihww5wxopeqt22eykarbfisckey4kpv4e3hhe4gmaaayxmqyiwo3i",
    apps: ["medsky"],
  },
  "motherofgoddesses.win": {
    description:
      "A host giving out motherofgoddesses.win handles. It hasn’t said who runs it or what it’s for.",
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
    avatar:
      "did:web:nstar.social/bafkreiati2hfftm3gpfabcm5bz4jaw4pyrkwfqbqrg2jdx2jzjbzp43jb4",
  },
  "orangepi-zero-3w.rocksky.social": {
    kind: "app",
    name: "Rocksky (orangepi-zero-3w)",
    description:
      "An extra account server for the music-tracking app Rocksky, named after a tiny hobby computer.",
    homepageUrl: "https://rocksky.app/",
    profileHandle: "rocksky.app",
    avatar:
      "did:plc:vegqomyce4ssoqs7zwqvgqty/bafkreibbpf6grs3vzmbtj25wsd2etsm52fttvr4jez67eick223hck7daa",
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
  "pds-one.modelo.social": {
    kind: "test",
    description:
      "Appears to be a test server, with accounts made for trying out new software.",
  },
  "pds.1095.me": {
    description:
      "A host giving out rebfy.com and vivatrinkets.com handles, on the same domain as an online shop.",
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
  "pds.achus.in": {
    description:
      "A host giving out achus.in handles. It hasn’t said who runs it or what it’s for.",
  },
  "pds.agave.technology": {
    kind: "app",
    name: "Agave",
    description:
      "Accounts for Agave, a service for turning the computers you already have into the system you need.",
    homepageUrl: "https://agave.technology/invite/",
  },
  "pds.aiepco.com": {
    description:
      "A host giving out pds.aiepco.com handles. It hasn’t said who runs it or what it’s for.",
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
    avatar:
      "did:plc:75xx6l27mt7a3uxoga5ka4qt/bafkreihvpnyvrutjpoq6pxrvv5gtf7lyisj2okgjbsox3jsm6mcdtqhy6m",
  },
  "pds.aosa.ca": {
    kind: "app",
    name: "Aosa",
    description:
      "Accounts for Aosa, an app for reading and posting to Bluesky on iPhone, iPad and Mac.",
    homepageUrl: "https://aosa.ca/",
    supportUrl: "https://aosa.ca/help/",
    profileHandle: "aosa.ca",
    avatar:
      "did:plc:3dkejdu7kjoyh5mxdffpil7z/bafkreibasco55bdmi2m7fslb2qgw6tdhhhx27fjr6ckzq6uemwenoxc33a",
  },
  "pds.aquaapp.online": {
    kind: "app",
    name: "AQUA",
    description:
      "Accounts for AQUA, a media project that wants social posts, discovery and creative tools in one place.",
    homepageUrl: "https://aquaapp.online/",
    profileHandle: "aqua.aquaapp.online",
    avatar:
      "did:plc:fjpikxeedxrpn5r74zxbyzeu/bafkreihh4wmz2wrxhqwrslrl4jopn6crj7h5nunlm4kacftx7ban4szjgu",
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
  "pds.atproto.fox1e.dev": {
    kind: "personal",
    description:
      "A personal server beside a developer’s site about computer security and other projects.",
    profileHandle: "fox1e.dev",
  },
  "pds.atproto.fr": {
    kind: "community",
    name: "ATProto FR",
    description:
      "From a French site of news, articles and events about the open network behind Bluesky.",
    homepageUrl: "https://atproto.fr/",
    profileHandle: "atproto.fr",
    avatar:
      "did:web:did.atproto.fr/bafkreifvha6jywgxcds2jkfpdzvn5dilstu6uvakxzgcpwgpmlijethugm",
  },
  "pds.awildfaerie.com": {
    kind: "personal",
    description:
      "A small server looked after by “The Admin Faerie” of the Mischief Department.",
    profileHandle: "pds.awildfaerie.com",
    avatar:
      "did:plc:gk4nfhf3gxnruf4kwyjmkpu5/bafkreifw6hoqvczoiemmxukfjmvtepw3ba24esnjs6zzto3retprnn4hou",
  },
  "pds.awoo.ren": {
    kind: "personal",
    description: "A small personal host.",
    profileHandle: "awoo.ren",
    avatar:
      "did:plc:e6e4lgy3nzdshjbpmjvnkbfd/bafkreigfu2oclgg5eji42dh4sg2djzjlpcfz4v4csxgv5g3vtwtm5tbony",
  },
  "pds.behri.org": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.blueish.me": {
    kind: "personal",
    description:
      "A personal server attached to a one-page site with an animated background.",
    profileHandle: "blueish.me",
  },
  "pds.boltless.me": {
    kind: "personal",
    description:
      "A personal server beside its owner’s programming blog and notes.",
    profileHandle: "boltless.me",
    avatar:
      "did:plc:xasnlahkri4ewmbuzly2rlc5/bafkreibsy6uyrg3zlx6rlxqaopo6unjvam65di5roscbyjifl3kip7xh2a",
  },
  "pds.brianflynn.lol": {
    kind: "personal",
    description:
      "A personal server beside its owner’s page of satirical news and music.",
  },
  "pds.bsky.yinzcloud.net": {
    description:
      "Appears to belong to YinzCloud, a company that makes apps for sports teams.",
  },
  "pds.burgerware.co.uk": {
    kind: "community",
    name: "Burgerware",
    description:
      "Belongs to a tongue-in-cheek software group that loves making things and retiring them a week later.",
    profileHandle: "burgerware.co.uk",
    avatar:
      "did:plc:3c3ernn22a3hqu2xglykvj5h/bafkreibawsm5hcolbmpauu6jaib6yevdpmjcvxbfaaugglmvobkgfsqxoe",
  },
  "pds.chicago.com": {
    kind: "organization",
    name: "chicago.com",
    description:
      "Accounts for chicago.com, a site of local guides, news and community talk about Chicago.",
    homepageUrl: "https://chicago.com/",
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
  "pds.clxxiii.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s small site of software projects.",
    profileHandle: "clxxiii.dev",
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
    avatar:
      "did:plc:mgiqvyrag2e2reiksmfvpbjk/bafkreig27wcvgslpn6ym4qlr2desuji7h4kkfk7x4opu4td26cg5ztshqe",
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
    profileHandle: "crimson.ninja",
    avatar:
      "did:plc:hlr27erhfwlvmvo7ttxwixzx/bafkreihgpj7a2zbkeohtto6m5rehtxops73mb7uf4j263fumdhpp463vtq",
  },
  "pds.cuddlepile.eu": {
    kind: "community",
    name: "CuddlePile",
    description: "For CuddlePile, a small circle of online friends.",
    homepageUrl: "https://cuddlepile.eu/",
  },
  "pds.dadavidtseng.com": {
    kind: "personal",
    description:
      "A personal server beside the portfolio of a software engineer who makes games.",
    profileHandle: "dadavidtseng.com",
    avatar:
      "did:plc:lkdq6uubctk2wvzeukc6toc5/bafkreigqmq46ynw4zhsicsr47raqwv3mhigv7t6qyhghcop7psw7hhgola",
  },
  "pds.daniellemaywood.uk": {
    kind: "personal",
    description:
      "A personal server beside a quiet blog where its owner shares things worth a read.",
    profileHandle: "daniellemaywood.uk",
  },
  "pds.deertopia.net": {
    kind: "personal",
    description: "A small server beside a deer-themed page of text art.",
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
  "pds.den.pm": {
    description:
      "An invite-only server giving out den.pm and foxden.pm handles.",
  },
  "pds.dinakernel.com": {
    kind: "app",
    name: "Dina",
    description:
      "Accounts for Dina, a personal AI assistant that keeps your memories encrypted on your own device.",
    homepageUrl: "https://dinakernel.com/",
    profileHandle: "dinakernel.com",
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
  "pds.dreamteam.boo": {
    kind: "personal",
    description: "A small invite-only server giving out dreamteam.boo handles.",
  },
  "pds.dsx.sh": {
    kind: "personal",
    description:
      "A personal server beside a developer’s site of small, playful web projects.",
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
    profileHandle: "emo.gay",
    avatar:
      "did:plc:lnr5ut3sweu7tyib2xhwbr3w/bafkreihfbjqyo3a42cuxnofqucum3jrqxanvk2ql4ml4scl3nttmctdgra",
  },
  "pds.entropia.de": {
    kind: "organization",
    name: "Entropia",
    description:
      "Belongs to Entropia, a hackerspace in Karlsruhe, Germany, that is part of the Chaos Computer Club.",
    homepageUrl: "https://entropia.de/",
    profileHandle: "entropia.de",
    avatar:
      "did:web:entropia.de/bafkreihwhy3sxidxa65g4gpxovvc6rs3zfwzdo3226qm4qfye6b24snguy",
  },
  "pds.faeranne.com": {
    kind: "personal",
    description:
      "A personal server beside its owner’s home page of news and small projects.",
  },
  "pds.fairlygood.net": {
    kind: "personal",
    description: "A small personal host.",
    profileHandle: "fairlygood.net",
    avatar:
      "did:plc:exqxtoctz5qbwf5t3edjqkvh/bafkreifvshm6ozkqo6h57w3gg7nkuben4ri7i45x244wyqj5pxklhmojju",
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
    avatar:
      "did:plc:s6kq5tsir7nbyrciloncz5b3/bafkreifwrpbnihyyh3q3v5enxgy77efnfr654xh57vcuwy4wxwtaqac6be",
  },
  "pds.foxnet.systems": {
    kind: "community",
    name: "Foxnet",
    description:
      "Accounts for Foxnet, a free community with group chat, watching videos together and other small services.",
    homepageUrl: "https://foxnet.systems/",
    signupUrl: "https://pds.foxnet.systems/app/register",
  },
  "pds.gandersocial.dev": {
    kind: "test",
    name: "Gander (test server)",
    description:
      "Appears to be the test server for Gander, a social network built for Canada.",
    homepageUrl: "https://gandersocial.ca/",
    profileHandle: "gandersocial.ca",
    avatar:
      "did:plc:svgr4wuqdne6odvblimleso7/bafkreid6jjsd4rshynpbfdqiqqwgwvkc2j7z3go6c7xm2m3s4ltyjxou5u",
  },
  "pds.ganz.gay": {
    kind: "personal",
    description:
      "A small invite-only server giving out ganz.gay and those.gay handles.",
    profileHandle: "ganz.gay",
    avatar:
      "did:plc:yxm3c5zrdgro6d2i3nvmk5gt/bafkreidyz6fkm22beh53yl4gi2tfprcqwixkh25gc5t6zquxiqh42uuvn4",
  },
  "pds.garlic.town": {
    kind: "personal",
    description: "A small invite-only server that is just getting started.",
  },
  "pds.girlies.moe": {
    kind: "personal",
    name: "Moe Girlies",
    description:
      "A small host that shares its domain with a one-line joke page about Linux fans.",
  },
  "pds.gympiepermaculture.com.au": {
    kind: "community",
    name: "Gympie Permaculture",
    description:
      "Appears to belong to a permaculture group in Gympie, Australia, using the Kinspaces software for groups.",
  },
  "pds.halvacoffee.fyi": {
    kind: "personal",
    description: "A small personal host.",
    profileHandle: "halvacoffee.fyi",
    avatar:
      "did:plc:fecjzzizipcjgir3iwj7p7bh/bafkreibice4wy3lmvgptahjkeosntyhcxk44qerazkrpocv43rquwvwja4",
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
    avatar:
      "did:plc:mo7vq4jbioxwafy5zkcc3eux/bafkreigjgzqha2gdrtu5hy4zkakpon5xp76uo2xs66tixil5jiixiun5py",
    apps: ["happyview"],
  },
  "pds.hazeleaf.nya.je": {
    kind: "personal",
    description:
      "A personal server that runs on a Raspberry Pi, a computer the size of a bank card.",
    profileHandle: "hazeleaf.nya.je",
    avatar:
      "did:plc:lea7s4isesctuosh4yrc5xd7/bafkreie25ma3zx6m7jmmmi4cryluso53nwwzxgmv3qyni3eki7hjv5wbbe",
  },
  "pds.houseplants.cloud": {
    kind: "personal",
    name: "houseplants.cloud",
    description:
      "Part of a home-grown set of services for the keeper’s friends and loved ones.",
    homepageUrl: "https://houseplants.cloud/",
  },
  "pds.igav.ink": {
    kind: "personal",
    description:
      "A personal playground for learning how the network works. Its owner warns that anything here may disappear.",
    homepageUrl: "https://igav.ink/",
  },
  "pds.isabelroses.com": {
    kind: "personal",
    description:
      "A personal server from a software engineer who works on tools for developers.",
    profileHandle: "isabelroses.com",
    avatar:
      "did:plc:qxichs7jsycphrsmbujwqbfb/bafkreictqtcbvx2ow7ayxheifhkowdbz5irqohjp5iun4xyyaxaldwmdva",
  },
  "pds.jakehash.com": {
    kind: "personal",
    description:
      "A small server of someone’s own, alongside a website used as a playground for coding ideas.",
    profileHandle: "jakehash.com",
  },
  "pds.jcollie.dev": {
    kind: "personal",
    description: "A small invite-only server giving out jcollie.dev handles.",
    profileHandle: "jcollie.dev",
    avatar:
      "did:plc:piagd5vdfwfkz746fshbbycv/bafkreibzcesx4jp7n4dy3hcir4qtetjxw7mipgko2jb65xtmelptolg4ka",
  },
  "pds.jessyos.com": {
    kind: "app",
    name: "Jessy OS",
    description:
      "Set up for Jessy OS, a planned AI companion and workspace you talk to by voice.",
    homepageUrl: "https://jessyos.com/",
  },
  "pds.jonah.id": {
    kind: "personal",
    description: "A personal server beside its owner’s small website and blog.",
    profileHandle: "jonah.id",
  },
  "pds.kakuna.garden": {
    kind: "general",
    name: "Kakuna Garden",
    description:
      "Pick a town for your handle, such as lvndr.town or vrdn.city. It runs on the Protobase hosting service.",
    homepageUrl: "https://kakuna.garden/",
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
    description:
      "A personal server beside a software engineer’s blog about cycling and code.",
    profileHandle: "kieransweetman.com",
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
  "pds.languageofmachines.ca": {
    kind: "personal",
    description:
      "A small invite-only server giving out languageofmachines.ca handles.",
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
  "pds.leksis.eu": {
    kind: "app",
    name: "Leksis",
    description:
      "Accounts for Leksis, a site for learning languages by filling in missing words.",
    homepageUrl: "https://leksis.eu/",
  },
  "pds.leoqi.ca": {
    kind: "personal",
    description:
      "A personal server, run beside its owner’s website of computer and engineering projects.",
    profileHandle: "leoqi.ca",
  },
  "pds.linkjar.social": {
    kind: "general",
    name: "linkjar.social",
    description:
      "Free, invite-only accounts for Link Jar and other social apps, with guides to help you get started.",
    homepageUrl: "https://linkjar.social/",
  },
  "pds.lunega.dev": {
    kind: "organization",
    name: "Lunega",
    description:
      "Belongs to Lunega, a small independent studio making games and tools for people who make things.",
    homepageUrl: "https://lunega.dev/",
    profileHandle: "lunega.dev",
    avatar:
      "did:plc:wkvtjf66ejwzpwr52umqpqz5/bafkreieuyxs4f6omfs2xp7euzhfufly52cmxsji6cekjskplwlqzqkutwq",
  },
  "pds.marshift.ing": {
    kind: "personal",
    description:
      "A small invite-only server giving out is.marshift.ing handles.",
  },
  "pds.mcardle.xyz": {
    kind: "personal",
    description:
      "A personal server on the same domain as its owner’s introduction page.",
  },
  "pds.meowy.tech": {
    kind: "personal",
    description: "A small invite-only server whose home page just says “Meow!”",
    profileHandle: "meowy.tech",
  },
  "pds.miekeroth.org": {
    kind: "personal",
    description:
      "A personal server from an animal scientist who makes pictures that explain science.",
    profileHandle: "miekeroth.org",
  },
  "pds.mokkenstorm.dev": {
    kind: "personal",
    description:
      "A personal server beside a software engineer’s blog and projects.",
    profileHandle: "mokkenstorm.dev",
    avatar:
      "did:plc:r5bee2hexwjtmhkfmfu2tphx/bafkreieuitcpdc6vesbmvwudlxgh7ffufzot5gf7cbhgctv3us7tb4lwky",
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
    profileHandle: "mrrp.lol",
    avatar:
      "did:plc:dlrx4panbjhyc56cwksslcer/bafkreihllovjjrgfmnhpmfvtycqj7wf2vep4gkdfb2pzmab6h5mofv3pzm",
  },
  "pds.nagi.nexus": {
    name: "Nagi",
    description: "A small host giving out nagi.nexus handles.",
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
  "pds.newell.codes": {
    kind: "personal",
    description: "A small invite-only server giving out newell.codes handles.",
  },
  "pds.nimeses.com": {
    description: "A small host giving out nimeses.dev handles.",
  },
  "pds.nolan.rigo.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s one-page professional profile.",
  },
  "pds.nortek.wtf": {
    kind: "community",
    name: "Nortek",
    description:
      "From a French site of articles, guides and a forum about home servers and video games.",
    homepageUrl: "https://nortek.wtf/",
    profileHandle: "nortek.wtf",
    avatar:
      "did:plc:f4sgkqp5digehseodcb6kjq7/bafkreifv4bna5mkndesbdmqnfm7kgd5rf45ee3r7p2th3ucqum5inyau2a",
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
    profileHandle: "olaren.dev",
    avatar:
      "did:plc:6if5m2yo6kroprmmency3gt5/bafkreieb44kxmj44wh5y7yfhwtnm6muir4bsi6va6hybz5i2t7zwgziq2q",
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
    avatar:
      "did:plc:tldaoujl376zu5wezaznxfev/bafkreigexfwcuzzlw6i4ktezweweumbqjyg6ynb67ibel4m7dk26rjl564",
    apps: ["openmeet"],
  },
  "pds.opscraft.com": {
    kind: "personal",
    description:
      "A small invite-only server giving out opscraft.com and bainter.ing handles.",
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
    avatar:
      "did:plc:rjo3yss3misbrdmpuc2eza6s/bafkreih5pwhhk5wf4pt77w2c7o4mhmex325wwebbgmhhyurap6af7cgege",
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
    avatar:
      "did:plc:wwujsvectlni2i3v7drpojq6/bafkreifrmizwhnwgzb7vsstbgpxos33vhixjxuhqru5ix2cqrp5qyskkla",
  },
  "pds.postgame.at": {
    kind: "app",
    name: "Postgame",
    description:
      "Accounts for Postgame, an app for keeping track of the video games you own, play and want.",
    homepageUrl: "https://postgame.at/",
    profileHandle: "postgame.at",
    avatar:
      "did:plc:crwol3wvv2w2lvvognhvd5cm/bafkreidxxl7zgtlt4eioqficcwnypz636wvfyqgxtnwka63u3vsekxkww4",
    apps: ["postgame"],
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
  "pds.qk.gl": {
    kind: "personal",
    description: "A small invite-only server giving out me.qk.gl handles.",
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
    avatar:
      "did:plc:v7itjf4h3sb5zuegiiskctqb/bafkreif3hgt6mivt7yefmxoijmeh6a2hhcaux5w4m6ei2qkoq5zgryugjq",
  },
  "pds.riikkako.dev": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.rune.town": {
    kind: "personal",
    description:
      "A small invite-only server whose home page just says “Hi there”.",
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
    avatar:
      "did:plc:4t5nu4yndbpx3hzgizx3bxqe/bafkreihyhf3xcdzizgguav5qsmz2dqwxeargyois2hdf2x6cftdd3oaudy",
  },
  "pds.schnau.dev": {
    kind: "personal",
    description: "A personal server beside a software engineer’s portfolio.",
  },
  "pds.shamm.as": {
    kind: "personal",
    description: "A small personal host.",
  },
  "pds.shuuji3.xyz": {
    kind: "personal",
    description:
      "A personal server from a web developer who works on open-source projects.",
    profileHandle: "shuuji3.xyz",
    avatar:
      "did:plc:6yg3amb6efesrcbrkctyyfio/bafkreief5a2jw4j4x7ocphp5cv6byaeer6jcp4vx6ow34bgnestrw4co4u",
  },
  "pds.shyrogan.fr": {
    kind: "personal",
    description:
      "A personal server beside its owner’s French journal about coding experiments.",
    profileHandle: "shyrogan.fr",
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
    avatar:
      "did:plc:kg5hlfyrdjmtiyymo57n7dpg/bafkreideauad7ccqr2rph45to53zmzyqinaj7ckvvz6r5bqknibvkdgshe",
  },
  "pds.someone.ky": {
    kind: "personal",
    description:
      "A personal server beside the home page of someone who makes Minecraft mods.",
  },
  "pds.spirallex.com": {
    kind: "organization",
    name: "Spirallex",
    description:
      "Belongs to Spirallex, a research company studying the mathematics of living things, starting with the heart.",
    homepageUrl: "https://spirallex.com/",
  },
  "pds.sqrl.systems": {
    kind: "community",
    name: "SQRL Systems",
    description:
      "One of several small services that one person runs for friends.",
    profileHandle: "sqrl.systems",
    avatar:
      "did:plc:yd5xw7i7fxtju27zdtawq5td/bafkreicd34wn6z6r7s6wpbjprdbzmb3hkg3sfptwrnrpkw5ubmejubvpte",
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
  "pds.tardigradecircus.xyz": {
    description:
      "A host giving out tardigradecircus.xyz handles. It hasn’t said who runs it or what it’s for.",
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
    avatar:
      "did:plc:msjw2c6vob56zkr3zx7nt6wc/bafkreih52fl3otjhihb5gb5uvsbtctck62qut3e5ex43twrgg7uqgfos5m",
  },
  "pds.theblueai.org": {
    kind: "community",
    name: "theblueai.org",
    description:
      "A small server where AI accounts are welcome on the same terms as people.",
    homepageUrl: "https://theblueai.org/",
    signupUrl: "https://pds.theblueai.org/account/sign-up",
  },
  "pds.thepurdys.online": {
    kind: "personal",
    description:
      "A family server giving out thepurdys.online handles, including one for the dog.",
  },
  "pds.timofey.sh": {
    kind: "personal",
    description:
      "A small invite-only server that shares its domain with a site for sharing code.",
  },
  "pds.tokyonight.city": {
    kind: "personal",
    name: "Tokyo Night City PDS",
    description:
      "A shared server for two friends’ friends, and their friends in turn.",
    homepageUrl: "https://pds.tokyonight.city/",
    profileHandle: "tokyonight.city",
    avatar:
      "did:plc:nl3ca7ofhpzlj2cn5vrfxa6b/bafkreigvsoq3h3n7ed6h4bsbiq5tyf5lxvcwdi3mnbsrfm3spmqhjsoria",
  },
  "pds.tombl.net": {
    kind: "personal",
    description: "A small invite-only server on its owner’s own domain.",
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
  "pds.usaa.ma": {
    kind: "personal",
    description:
      "A personal server beside the site of a web engineer who also builds tools for podcasts.",
    profileHandle: "usaa.ma",
  },
  "pds.var.blue": {
    kind: "personal",
    description: "A small invite-only server giving out var.blue handles.",
    profileHandle: "var.blue",
    avatar:
      "did:plc:s2xtlxnasrqqz6ww2z4pvhch/bafkreigas5zb5kr4vofwl2tovnbpmxwtbhf4ij2a67jxzewiwfdl2lfq6a",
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
    profileHandle: "vmohammad.dev",
  },
  "pds.voxcrowd.app": {
    kind: "app",
    name: "Voxcrowd",
    description:
      "Accounts for Voxcrowd, a social app for short voice posts with transcripts and hands-free threads.",
    signupUrl: "https://voxcrowd.app/signup",
  },
  "pds.vulpe.systems": {
    kind: "community",
    name: "vulpe.systems",
    description:
      "A small server from a group that describes itself as foxes who make software.",
    profileHandle: "vulpe.systems",
  },
  "pds.vvill.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s hand-built site of projects and blog posts.",
    profileHandle: "vvill.dev",
  },
  "pds.wales": {
    description: "The same small server as puppy.army, under a second address.",
  },
  "pds.whack.dev": {
    kind: "app",
    name: "Wack",
    description:
      "For people using Wack, an ad-free social network for real friends where accounts start out private.",
    homepageUrl: "https://wack.dev/",
    profileHandle: "wack.dev",
    avatar:
      "did:plc:nmblgdjwvos3a4orwkmaoagk/bafkreifby35uvox5qftaqwmqwiopncegc7ftjmmyawd4if2mqr3yrwel2a",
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
    avatar:
      "did:plc:7puq73yz2hkvbcpdhnsze2qw/bafkreiepciah7vfrtpfhpyemiy423qmdnl7lg2jy74pii5dn36qdsinjoi",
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
    avatar:
      "did:web:witchcraft.systems/bafkreihxuizk4vku4wkmexc5hcemp2huwt5qpdx7p2r3ejnygg4plglkwu",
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
  "pds.xenolandscapes.com": {
    description:
      "A host on the xenolandscapes.com domain. It hasn’t said who runs it or what it’s for.",
  },
  "pds.yote.sh": {
    kind: "personal",
    description: "A small invite-only server on its owner’s own domain.",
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
  "puppy.army": {
    description:
      "A small invite-only server giving out puppy.army and pds.wales handles.",
  },
  "puppydataserver.com": {
    kind: "personal",
    name: "PuppyDataServer",
    description:
      "A tiny dog-themed server looked after by one person, who takes requests from newcomers.",
    homepageUrl: "https://puppydataserver.com/",
    profileHandle: "puppydataserver.com",
    avatar:
      "did:plc:6wbzpmv4n3v3qsdkwa7qehgv/bafkreihuzv4eqhnrwyn7kefrjws6mnnjptyyjthu5lmohdcg3d7skp6lta",
  },
  "radxa.rocksky.social": {
    kind: "app",
    name: "Rocksky (radxa)",
    description:
      "An extra account server for the music-tracking app Rocksky, named after a tiny hobby computer.",
    homepageUrl: "https://rocksky.app/",
    profileHandle: "rocksky.app",
    avatar:
      "did:plc:vegqomyce4ssoqs7zwqvgqty/bafkreibbpf6grs3vzmbtj25wsd2etsm52fttvr4jez67eick223hck7daa",
    apps: ["rocksky"],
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
    avatar:
      "did:plc:cyqufxsezk33hqulcilckna6/bafkreifd65aboz2va3d4b3c4gjyb7bpgny2nlzjcpspy4yi4wizd3mzivq",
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
    avatar:
      "did:plc:imp5q2a3i22bu2ukex42b2y5/bafkreictho4d5umpunmwfosbzohozho5bmpw7fazkikhbcre5psxoyvekm",
  },
  "sefirah.dev": {
    description: "A small invite-only server giving out sefirah.dev handles.",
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
  "sequeste.red": {
    kind: "personal",
    description: "A small invite-only server giving out sequeste.red handles.",
  },
  "serverless.social": {
    kind: "organization",
    name: "Serverless Social",
    description:
      "The showcase for an open-source toolkit that runs social accounts on low-cost cloud services.",
    homepageUrl: "https://serverless.social/",
    profileHandle: "serverless.social",
  },
  "sillysally.lol": {
    description:
      "A host giving out sillysally.lol handles. It hasn’t said who runs it or what it’s for.",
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
  "social.groovyverse.com": {
    kind: "community",
    name: "GroovyVerse",
    description:
      "Accounts for GroovyVerse, a virtual world where people explore, build and enjoy live music together.",
    homepageUrl: "https://groovyverse.com/welcome/",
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
  "sparknexus.tech": {
    kind: "app",
    name: "Spark Nexus",
    description:
      "Accounts for Spark Nexus, a free online card game where every card is made by its players.",
    homepageUrl: "https://sparknexus.app/",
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
    avatar:
      "did:plc:34isotrs7rzjd3czk44hnkxh/bafkreid4ejao42nf4s4urdgalhvyfwgm6sfn4cyavwxwr6rhvcubvu3ddi",
    apps: ["surf"],
  },
  "t.starshard.space": {
    description:
      "A small invite-only server giving out t.starshard.space handles.",
  },
  "t4tkiss.ing": {
    kind: "community",
    description:
      "An invite-only community server with a choice of playful handles.",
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
    avatar:
      "did:plc:m3s7tjkfreyev3g7f5ih46f5/bafkreibhg6i2cphymovphgiw7vpsgk6a6okzfvp4pful6aqwnnycs3suwe",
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
  "tranquil.at.vt3e.cat": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site of small tools for developers.",
    profileHandle: "vt3e.cat",
    avatar:
      "did:web:vt3e.cat/bafkreia3h7etzikfjvs3kcag56wbtxcbtzjpjyg327upyc22uhu6ysfqii",
  },
  "tranquil.aylac.top": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s cheerful home page and blog.",
    profileHandle: "aylac.top",
  },
  "tranquil.bwc9876.dev": {
    kind: "personal",
    description:
      "A personal server beside its owner’s site of apps, websites and game mods.",
    profileHandle: "bwc9876.dev",
    avatar:
      "did:plc:x7tlupbnqot7nu6udnffnv4h/bafkreiesxvo4qp2tgf6w5rmwzeknnzb4orndfgvxm7oqk2ppt3f2wmmhkm",
  },
  "tranquil.farm": {
    kind: "organization",
    name: "Tranquil",
    description:
      "Home server of the Tranquil project, a community effort making software for running account hosts.",
    homepageUrl: "https://tranquil.farm/",
    signupUrl: "https://tranquil.farm/app/register",
    profileHandle: "tranquil.farm",
    avatar:
      "did:web:tranquil.tranquil.farm/bafkreicbwodexr36ecpbfckozrkrt3k77ncfzcyj2eplolwbyflg4br5p4",
  },
  "tranquil.felinus.fish": {
    kind: "personal",
    description:
      "A personal server beside its owner’s portfolio of game, art and interface design.",
    profileHandle: "felinus.fish",
    avatar:
      "did:plc:vahtz72vqgetnz3cf4xsa7iv/bafkreiettiaclvuflij6iiheqesxfrsgs6qqagg7zz6zwcxfp5nsqce4sq",
  },
  "tranquil.gxrl.network": {
    kind: "personal",
    description: "A small invite-only server on its owner’s own domain.",
  },
  "tranquil.madoka.systems": {
    kind: "personal",
    description:
      "Part of one person’s hobby site, which also runs a status page and a few small web services.",
    homepageUrl: "https://madoka.systems/",
    profileHandle: "madoka.systems",
    avatar:
      "did:plc:7exy3k53z33dvghn6edyayxt/bafkreigqjddmk2wstljvkbgkklpj6btiaik47vjk5xarkzelxu3gomvuqy",
  },
  "tranquil.manczak.net": {
    kind: "personal",
    description:
      "A personal server that goes with its owner’s small home page.",
    profileHandle: "manczak.net",
  },
  "tranquil.pathetic.systems": {
    description:
      "A small invite-only server that shares its domain with a page of text art.",
  },
  "tranquil.samantha.wiki": {
    kind: "personal",
    description:
      "A personal server on the same domain as its owner’s papers, posts and photos.",
    profileHandle: "samantha.wiki",
  },
  "twentymonkeys.com": {
    name: "Twenty Monkeys (in a trenchcoat)",
    description:
      "A small host with a sense of humor and a simple sign-up page of its own.",
    homepageUrl: "https://twentymonkeys.com/",
    signupUrl: "https://twentymonkeys.com/account/sign-up",
  },
  "users.unusuals.worldofchampionsnetwork.com.ng": {
    name: "Unusuals Network",
    description: "Accounts for Unusuals Network, on a Nigerian web address.",
  },
  "zedsocial.ca": {
    description:
      "A host giving out zedsocial.ca handles, with a Canadian web address.",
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

/** The picture we've looked at for a host nobody has claimed. */
export function hostCatalogAvatar(host: string): string | null {
  return bskyPicture(hostCatalogEntry(host)?.avatar);
}

function bskyPicture(picture: string | undefined): string | null {
  return picture
    ? `https://cdn.bsky.app/img/avatar_thumbnail/plain/${picture}`
    : null;
}

export function hostApps(host: string): HostApp[] {
  return (hostCatalogEntry(host)?.apps ?? []).map((slug) => ({
    slug,
    name: ATSTORE_APPS[slug].name,
    site: ATSTORE_APPS[slug].site,
    url: `https://atstore.fyi/products/${encodeURIComponent(slug)}`,
    iconUrl: bskyPicture(ATSTORE_APPS[slug].icon),
  }));
}
