import type { AccountHost } from "./account-hosts.ts";
import { hostSummary, isPlaceholderHostDescription } from "./host-friendly.ts";
import { ALSO_FINDS, SAME_MEANING } from "./host-search-words.ts";

/** What there is to search about a host. Runs on the server and in the page,
 * so both lists answer the same way. */
export interface HostSearchText {
  name: string;
  /** Its own domain, then any others its handles end in. */
  domains: readonly (string | null | undefined)[];
  /** What its server says its handles can end in. Nobody has checked that. */
  endings?: readonly string[];
  description: string;
  places?: readonly (string | null | undefined)[];
  inviteOnly?: boolean;
}

/** How well a host fits, best first. */
const EXACT = 0;
const NAMED = 1;
const SAID = 2;
const PART_OF_NAME = 3;
const RELATED = 4;
const GUESS = 5;
const NO = Infinity;

const MAX_WORDS = 8;
/** Left out of a longer search. Every host here is a host. */
const FILLER = new Set(
  "a an and are at by for from in into is it its my near not of on only or our people some somewhere that the their to with you your account accounts host hosts pds server servers"
    .split(" "),
);
const NO_DESCRIPTION = hostSummary({ description: "" });

export function accountHostSearchText(
  host: Pick<
    AccountHost,
    | "host"
    | "displayName"
    | "description"
    | "profileHandle"
    | "matchPatterns"
    | "publicIntentEvidenceJson"
    | "dataLocation"
    | "inferredLocation"
    | "signupStatus"
  >,
): HostSearchText {
  return {
    name: host.displayName,
    domains: [host.host, ...host.matchPatterns, host.profileHandle],
    endings: hostHandleEndings(host),
    description: host.description,
    places: [host.dataLocation, host.inferredLocation],
    inviteOnly: host.signupStatus === "invite_required",
  };
}

/** The endings a host's server offered for handles when we last asked it. */
function hostHandleEndings(
  host: Pick<AccountHost, "publicIntentEvidenceJson">,
): string[] {
  try {
    const { availableUserDomains: endings } = JSON.parse(
      host.publicIntentEvidenceJson ?? "{}",
    );
    return Array.isArray(endings)
      ? endings.filter((ending) => typeof ending === "string")
      : [];
  } catch {
    return [];
  }
}

/** Everything handles there can end in, besides the host's own address. */
export function otherHandleEndings(
  host: Pick<
    AccountHost,
    "host" | "matchPatterns" | "publicIntentEvidenceJson"
  >,
): string[] {
  return plainDomains([...host.matchPatterns, ...hostHandleEndings(host)])
    .filter((ending) => !`.${ending}`.endsWith(`.${host.host}`));
}

export interface HostSearchResult<Host> {
  hosts: Host[];
  /** Nothing matched, so these are only spelled like what was typed. */
  close: boolean;
}

interface IndexedHost {
  /** The name as one word, "2ndscreen", and what its domain calls it. */
  whole: string[];
  /** Those, the words in the name, and the parts of its domains. */
  names: string[];
  domains: string[];
  endings: string[];
  /** The parts of those endings. */
  offered: string[];
  /** Every word it's described with, by its root. */
  said: Map<string, string>;
}
type Fit = (host: IndexedHost) => number;

const indexed = new WeakMap<object, IndexedHost>();

/**
 * The hosts that match, best first. Hosts that match equally well keep the
 * order they came in. An empty search matches everything.
 */
export function searchHosts<Host extends object>(
  hosts: readonly Host[],
  query: string,
  read: (host: Host) => HostSearchText,
): HostSearchResult<Host> {
  const typed = words(query);
  if (!typed.length) return { hosts: [...hosts], close: false };
  const all = hosts.map((host) => {
    let known = indexed.get(host);
    if (!known) indexed.set(host, known = index(read(host)));
    return known;
  });

  // "bsky.social", or a whole handle like "@you.bsky.social".
  const domain = asDomain(query);
  if (domain) {
    const found = rank(hosts, all, (host) => domainFit(host, domain));
    // Not a domain we know, so look for the name in it: "blacksky.com".
    const name = domain.split(".").slice(0, -1).join(" ").trim();
    return found.length || !name
      ? { hosts: found, close: false }
      : searchHosts(hosts, name, read);
  }

  const useful = typed.filter((word) => !FILLER.has(word));
  const terms = [...new Set(useful.length ? useful : typed)]
    .slice(0, MAX_WORDS);
  // "black sky" and "non profit" may well be written as one word.
  const joined = typed.length > 1 ? typed.join("") : null;
  const find = (whole: Fit, fits: Fit[]) =>
    rank(hosts, all, (host) =>
      Math.min(
        whole(host),
        fits.reduce((sum, fit) => sum + fit(host), 0) / fits.length,
      ));
  const vocabulary = lazily(() => knownWords(all));
  const fits = terms.map((term) => termFit(term, all, vocabulary));
  const found = find(
    (host) =>
      joined ? Math.min(nameFit(host, joined), saidFit(host, joined)) : NO,
    fits,
  );
  if (found.length) return { hosts: found, close: false };

  const close = find(
    joined ? closeFit(joined, vocabulary()) : () => NO,
    terms.map((term, at) =>
      all.some((host) => fits[at](host) !== NO)
        ? fits[at]
        : closeFit(term, vocabulary())
    ),
  );
  return { hosts: close, close: close.length > 0 };
}

function rank<Host>(
  hosts: readonly Host[],
  all: readonly IndexedHost[],
  fit: Fit,
): Host[] {
  return hosts
    .map((host, at) => ({ host, fit: fit(all[at]) }))
    .filter((found) => found.fit !== NO)
    .sort((a, b) => a.fit - b.fit)
    .map((found) => found.host);
}

/** What one word finds. */
function termFit(
  term: string,
  all: readonly IndexedHost[],
  vocabulary: () => Vocabulary,
): Fit {
  const about: Fit = (host) =>
    Math.min(saidFit(host, term), relatedFit(host, term));
  if (all.some((host) => about(host) !== NO)) {
    return (host) => {
      const named = nameFit(host, term);
      // "usa" is a word here, so it isn't the start of "usaa".
      return Math.min(
        named === NAMED && !host.names.includes(term) ? PART_OF_NAME : named,
        about(host),
      );
    };
  }
  // Still typing it: "phot" is on its way to "photos".
  const ends = new Set<string>();
  if (term.length > 1) {
    for (const word of vocabulary().words) {
      if (word.startsWith(term)) meanings(word).forEach((it) => ends.add(it));
    }
  }
  return (host) => Math.min(nameFit(host, term), guessFit(host, ends));
}

/** What's only a slip or two away from a word that finds nothing. */
function closeFit(term: string, vocabulary: Vocabulary): Fit {
  const nearest = closest(term, vocabulary);
  const about = new Set(nearest.flatMap(meanings));
  return (host) =>
    nearest.some((name) => nameFit(host, name) <= NAMED)
      ? NAMED
      : guessFit(host, about);
}

function nameFit(host: IndexedHost, term: string): number {
  if (host.whole.includes(term)) return EXACT;
  if (host.names.some((name) => name.startsWith(term))) return NAMED;
  // "sky" ends "Bluesky", but the "art" in "start" means nothing.
  const inside = !isLatin(term) || term.length > 3
    ? (name: string) => name.includes(term)
    : (name: string) =>
      term.length === 3 && name.length > 5 && name.endsWith(term);
  if (host.names.some(inside) || host.offered.includes(term)) {
    return PART_OF_NAME;
  }
  return host.offered.some((name) => name.startsWith(term)) ? GUESS : NO;
}

function saidFit(host: IndexedHost, term: string): number {
  if (host.said.has(root(term))) return SAID;
  // Some languages don't put spaces between words.
  return !isLatin(term) &&
      [...host.said.values()].some((word) => word.includes(term))
    ? SAID
    : NO;
}

function relatedFit(host: IndexedHost, term: string): number {
  return related().get(root(term))?.some((word) => host.said.has(word))
    ? RELATED
    : NO;
}

function guessFit(host: IndexedHost, roots: ReadonlySet<string>): number {
  if (!roots.size) return NO;
  for (const word of host.said.keys()) if (roots.has(word)) return GUESS;
  return NO;
}

function domainFit(host: IndexedHost, domain: string): number {
  const isIn = (known: string) => domain.endsWith(`.${known}`);
  if (host.domains.includes(domain)) return EXACT;
  if (host.domains.some(isIn)) return NAMED;
  // A server can say anything, so whoever has that domain comes first.
  if (host.endings.includes(domain) || host.endings.some(isIn)) return SAID;
  return [...host.domains, ...host.endings].some((known) =>
      known.includes(domain)
    )
    ? PART_OF_NAME
    : NO;
}

function index(text: HostSearchText): IndexedHost {
  const domains = plainDomains(text.domains);
  const endings = plainDomains(text.endings ?? []);
  // Every ".social" isn't what someone looking for "social" means.
  const labelsIn = (domain: string) =>
    words(domain.split(".").slice(0, -1).join(" "));
  const labels = domains.flatMap(labelsIn);
  const name = words(text.name.toLowerCase() === domains[0] ? "" : text.name);
  const said = new Map<string, string>();
  const add = (written: string[]) => {
    written.forEach((word, at) => {
      if (!FILLER.has(word)) said.set(root(word), word);
      const pair = word + (written[at + 1] ?? "");
      if (pair !== word) said.set(root(pair), pair);
    });
  };
  add(name);
  if (
    text.description !== NO_DESCRIPTION &&
    !isPlaceholderHostDescription(text.description)
  ) add(words(text.description));
  for (const place of text.places ?? []) add(words(place ?? ""));
  if (text.inviteOnly) add(["invite"]);
  const whole = [name.join(""), words(domains[0]?.split(".")[0] ?? "").join("")]
    .filter(Boolean);
  return {
    whole,
    names: [...new Set([...whole, ...name, ...labels])],
    domains,
    endings,
    offered: endings.flatMap(labelsIn),
    said,
  };
}

/** Each domain once, without the "*." or "." that says others go before it. */
function plainDomains(
  domains: readonly (string | null | undefined)[],
): string[] {
  return [
    ...new Set(
      domains.flatMap((domain) =>
        domain ? [domain.toLowerCase().replace(/^\*?\./, "")] : []
      ),
    ),
  ];
}

interface Vocabulary {
  names: Set<string>;
  words: Set<string>;
}

function knownWords(all: readonly IndexedHost[]): Vocabulary {
  const names = new Set(all.flatMap((host) => host.names));
  const written = new Set(all.flatMap((host) => [...host.said.values()]));
  for (const line of [...SAME_MEANING, ...ALSO_FINDS]) {
    for (const word of line.split(" ")) written.add(word);
  }
  return { names, words: written };
}

/** The words that are only a slip or two away, whichever are nearest. Short
 * words are too alike to guess at, but people do slip on names. */
function closest(term: string, known: Vocabulary): string[] {
  if (!isLatin(term)) return [];
  let limit = 2;
  let found: string[] = [];
  const consider = (word: string, most: number, unfinished: boolean) => {
    if (word[0] !== term[0] || limit === 0) return;
    const slips = distance(term, word, unfinished);
    if (slips > Math.min(most, limit)) return;
    if (slips < limit) found = [];
    limit = slips;
    found.push(word);
  };
  const long = term.length;
  const name = long < 4 ? 0 : long < 8 ? 1 : 2;
  const word = long < 6 ? 0 : long < 9 ? 1 : 2;
  if (name) known.names.forEach((it) => consider(it, name, long > 5));
  if (word) known.words.forEach((it) => consider(it, word, false));
  return found;
}

/** How many slips apart two words are: a letter missed, added, swapped with
 * its neighbour or mistyped. `unfinished` forgives the rest of the word. */
function distance(typed: string, word: string, unfinished: boolean): number {
  let before: number[] = [];
  let last = Array.from({ length: word.length + 1 }, (_, i) => i);
  for (let i = 1; i <= typed.length; i++) {
    const row = [i];
    for (let j = 1; j <= word.length; j++) {
      const same = typed[i - 1] === word[j - 1];
      row[j] = Math.min(
        last[j] + 1,
        row[j - 1] + 1,
        last[j - 1] + (same ? 0 : 1),
      );
      if (
        i > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]
      ) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    before = last;
    last = row;
  }
  return unfinished
    ? Math.min(...last.slice(Math.max(1, typed.length - 1)))
    : last[word.length];
}

const related = lazily(() => {
  const found = new Map<string, string[]>();
  const link = (from: string, to: readonly string[]) =>
    found.set(from, [
      ...new Set([...found.get(from) ?? [], ...to.filter((it) => it !== from)]),
    ]);
  for (const line of SAME_MEANING) {
    const roots = line.split(" ").map(root);
    for (const word of roots) link(word, roots);
  }
  const same = new Map(found);
  for (const line of ALSO_FINDS) {
    const [from, ...to] = line.split(" ").map(root)
      .map((word) => [word, ...same.get(word) ?? []]);
    for (const word of from) link(word, to.flat());
  }
  return found;
});

function meanings(word: string): string[] {
  return [root(word), ...related().get(root(word)) ?? []];
}

/** Cut a word back so its other forms match: "blogging" and "blogs" to "blog".
 * It needn't be a word, only the same for each of them. */
function root(word: string): string {
  if (!isLatin(word) || word.length < 4) return word;
  let cut = word
    .replace(/ies$/, "y")
    .replace(/([^aeiou]e|[^siu])s$/, "$1");
  for (const ending of ["ment", "ing", "ist", "er", "or", "ed"]) {
    const least = ending === "ment" ? 4 : 3;
    if (cut.endsWith(ending) && cut.length - ending.length >= least) {
      cut = cut.slice(0, -ending.length).replace(/(\w([bdgmnp]))\2$/, "$1");
      break;
    }
  }
  return cut.length > 3 ? cut.replace(/e$/, "") : cut;
}

function words(text: string): string[] {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’]/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
}

function isLatin(word: string): boolean {
  return /^[a-z0-9]+$/.test(word);
}

function asDomain(query: string): string | null {
  const domain = query.trim().toLowerCase()
    .replace(/^(https?:\/\/|@)/, "").replace(/\/.*$/, "");
  return /^[^\s.]*(\.[^\s.]+)+$/.test(domain) ? domain : null;
}

function lazily<Value>(make: () => Value): () => Value {
  let made: { value: Value } | undefined;
  return () => (made ??= { value: make() }).value;
}
