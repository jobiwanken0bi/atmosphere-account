import { createContext } from "preact";
import { DEFAULT_LOCALE, type Locale } from "./locales.ts";

/** Kept apart from the messages, so islands can read it without them. */
export const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);
