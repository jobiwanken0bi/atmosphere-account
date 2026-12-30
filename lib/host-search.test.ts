import { assertEquals } from "jsr:@std/assert@1";
import {
  type HostSearchText,
  otherHandleEndings,
  searchHosts,
} from "./host-search.ts";
import { ALSO_FINDS, SAME_MEANING } from "./host-search-words.ts";
import { hostSummary } from "./host-friendly.ts";

const host = (
  name: string,
  domain: string,
  description = "",
  more: Partial<HostSearchText> = {},
) => ({ name, domains: [domain], description, ...more });

const HOSTS: HostSearchText[] = [
  host(
    "Bluesky",
    "bsky.network",
    "The main home. Most people on the network start here.",
    { domains: ["bsky.network", "bsky.social", "*.bsky.network", "bsky.app"] },
  ),
  host("Eurosky", "eurosky.social", "A non-profit host for Europeans.", {
    places: ["European Union", null],
  }),
  host("Blacksky", "blacksky.community", "Community-run, for Black people."),
  host("Northsky", "northsky.social", "A safer home for 2SLGBTQIA+ people.", {
    places: ["Canada"],
    inviteOnly: true,
  }),
  host("Rocksky", "rocksky.app", "Track and share the music you play."),
  host("Corkboard", "corkboard.at", "For artists and people who love art."),
  host("Grain", "grain.social", "Share your photos and join photo clubs."),
  host("Dina", "dina.network", "Keeps your memories encrypted."),
  host("LeafPlaza", "leaf.plaza.example", "Simple blogging.", {
    places: [null, "Frankfurt, Germany"],
  }),
  host(
    "pds.start.example",
    "pds.start.example",
    hostSummary({
      description: "",
    }),
  ),
];

function find(query: string): string {
  return searchHosts(HOSTS, query, (it) => it).hosts
    .map((found) => found.name).join(", ");
}
const isClose = (query: string) => searchHosts(HOSTS, query, (it) => it).close;

Deno.test("an empty host search keeps every host in order", () => {
  assertEquals(searchHosts(HOSTS, "  ", (it) => it), {
    hosts: HOSTS,
    close: false,
  });
});

Deno.test("a host's name is found however it's spaced, and comes first", () => {
  assertEquals(find("blacksky"), "Blacksky");
  assertEquals(find("Black Sky"), "Blacksky");
  assertEquals(find("blue-sky"), "Bluesky");
  assertEquals(find("north"), "Northsky");
  assertEquals(find("sky"), "Bluesky, Eurosky, Blacksky, Northsky, Rocksky");
});

Deno.test("a slip in a word finds the nearest hosts and says they're close", () => {
  for (
    const [typed, found] of [
      ["blaksky", "Blacksky"],
      ["blak sky", "Blacksky"],
      ["blueksy", "Bluesky"],
      ["photgraphy", "Grain"],
    ]
  ) {
    assertEquals(find(typed), found, typed);
    assertEquals(isClose(typed), true, typed);
  }
  assertEquals(isClose("blacksky"), false);
  // Short words are too alike to guess at.
  for (const typed of ["bank", "chess", "cook", "zzzzzz"]) {
    assertEquals(find(typed), "", typed);
    assertEquals(isClose(typed), false, typed);
  }
});

Deno.test("a word matches as a word, not as letters inside another", () => {
  // Bluesky's description has "start" in it, and so does a domain.
  assertEquals(find("art"), "Corkboard");
  assertEquals(find("artists"), "Corkboard");
  assertEquals(find("blog"), "LeafPlaza");
  assertEquals(find("nonprofit"), "Eurosky");
  assertEquals(find("non-profit"), "Eurosky");
});

Deno.test("an unfinished word finds what the whole one would", () => {
  assertEquals(find("mus"), "Rocksky");
  assertEquals(find("photogr"), "Grain");
  assertEquals(isClose("mus"), false);
});

Deno.test("words that mean the same find each other", () => {
  assertEquals(find("queer"), "Northsky");
  assertEquals(find("photography"), "Grain");
  assertEquals(find("privacy"), "Dina");
});

Deno.test("a wider place finds the places in it, but not the reverse", () => {
  assertEquals(find("europe"), "Eurosky, LeafPlaza");
  assertEquals(find("germany"), "LeafPlaza");
});

Deno.test("every word has to match, apart from the ones that say nothing", () => {
  assertEquals(find("a host for music"), "Rocksky");
  assertEquals(find("photo clubs"), "Grain");
  assertEquals(find("photo music"), "");
  assertEquals(find("invite only"), "Northsky");
});

Deno.test("a domain or a whole handle finds its host", () => {
  assertEquals(find("bsky.social"), "Bluesky");
  assertEquals(find("@someone.bsky.social"), "Bluesky");
  assertEquals(find("https://eurosky.social/about"), "Eurosky");
  assertEquals(find("blacksky.com"), "Blacksky");
  assertEquals(find(".nowhere"), "");
  // The end of a domain says nothing about the host.
  assertEquals(find("social"), "");
});

Deno.test("a handle's ending finds its host, after whoever has that domain", () => {
  const hosts = [
    host("Spare Server", "spare.rocksky.social", "", {
      endings: [".rocksky.social", ".bsky.social"],
    }),
    host("Northsky", "northsky.social", "For 2SLGBTQIA+ people."),
    host("2nd Screen", "2ndscreen.social", "", {
      endings: [".2ndscreen.social", ".2s.social"],
    }),
    host("Corkboard", "corkboard.at", "For a community of artists."),
    host("Burgers", "pds.burgers.example", "", { endings: ["burgers.co.uk"] }),
    ...HOSTS.filter(({ name }) => ["Rocksky", "Bluesky"].includes(name)),
  ];
  const names = (query: string) =>
    searchHosts(hosts, query, (it) => it).hosts.map(({ name }) => name).join();
  assertEquals(names("2s.social"), "2nd Screen");
  assertEquals(names("@you.2s.social"), "2nd Screen");
  assertEquals(names("2s.soc"), "2nd Screen");
  assertEquals(names("2s"), "2nd Screen,Northsky");
  // Any server can say it gives out someone else's domain.
  assertEquals(names("bsky.social"), "Bluesky,Spare Server");
  assertEquals(names("you.bsky.social"), "Bluesky,Spare Server");
  // "co" is on its way to "community", whoever has a ".co.uk".
  assertEquals(names("co"), "Corkboard,Burgers");
});

Deno.test("a host's other endings leave out its own address", () => {
  const endings = (matchPatterns: string[], evidence: string | null) =>
    otherHandleEndings({
      host: "music.example",
      matchPatterns,
      publicIntentEvidenceJson: evidence,
    });
  assertEquals(
    endings(
      ["music.example", "*.music.example", "*.songs.example"],
      JSON.stringify({
        availableUserDomains: [".music.example", ".notmusic.example", 4],
      }),
    ),
    ["songs.example", "notmusic.example"],
  );
  for (const evidence of [null, "null", "{}", "nonsense", "[]"]) {
    assertEquals(endings([], evidence), [], String(evidence));
  }
});

Deno.test("our note about a missing description isn't searched", () => {
  assertEquals(find("shared"), "Rocksky, Grain");
  assertEquals(find("description"), "");
});

Deno.test("accents don't matter and other scripts can be searched", () => {
  const hosts = [
    host("Café Olé", "cafe.example"),
    host("桜空", "sakura.example", "日本語の小さなサーバー。"),
  ];
  const names = (query: string) =>
    searchHosts(hosts, query, (it) => it).hosts.map(({ name }) => name).join();
  assertEquals(names("cafe ole"), "Café Olé");
  assertEquals(names("日本"), "桜空");
  assertEquals(names("桜"), "桜空");
});

Deno.test("the related words are lowercase single words", () => {
  for (const line of [...SAME_MEANING, ...ALSO_FINDS]) {
    assertEquals(/^[a-z0-9]+( [a-z0-9]+)+$/.test(line), true, line);
  }
});
