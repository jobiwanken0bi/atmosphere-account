import { DEFAULT_LOCALE, type Locale } from "../locales.ts";
import { islands as en } from "./en-islands.ts";
import type { Messages } from "./en.tsx";

/** The parts of `Messages` that islands may use. */
export interface IslandMessages {
  readonly accountHostChooser: Messages["accountHostChooser"];
  readonly hostsDirectory: Pick<
    Messages["hostsDirectory"],
    keyof typeof en.hostsDirectory
  >;
  readonly join: Messages["join"];
  readonly signin: Messages["signin"];
  readonly switch: Pick<Messages["sharing"]["access"], "on" | "off">;
  readonly icons: Messages["developerResources"]["icons"];
}

/** Register a new locale here as well as in `index.ts`. */
const catalogs: Record<Locale, IslandMessages> = { en };

export function getIslandMessages(locale: Locale): IslandMessages {
  return catalogs[locale] ?? catalogs[DEFAULT_LOCALE];
}
