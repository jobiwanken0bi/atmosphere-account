import { useContext } from "preact/hooks";
import { LocaleContext } from "./locale-context.ts";
import { getIslandMessages, type IslandMessages } from "./messages/islands.ts";

/**
 * `useT()` for islands. It only knows the words islands need, because importing
 * `mod.ts` from one would send the whole catalog to the browser.
 */
export function useIslandT(): IslandMessages {
  return getIslandMessages(useLocale());
}

export function useLocale() {
  return useContext(LocaleContext);
}
