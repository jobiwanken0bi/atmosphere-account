/**
 * Words people might search with that a host may have put another way. Edit
 * these freely: one line is one meaning. Endings take care of themselves, so
 * "photo" already finds "photos". Write two words as one: "opensource".
 */

/** Searching for any word on a line finds the others. */
export const SAME_MEANING = [
  // Who it's for
  "lgbt lgbtq lgbtqia 2slgbtqia queer gay lesbian trans transgender",
  "latin latino latina latine latinx hispanic",
  "family kids children parents",
  "nonprofit charity notforprofit",
  "community club group",

  // What it's about
  "photo photography photographer picture",
  "video film movie cinema",
  "music musician song band album netlabel",
  "art artwork drawing illustration",
  "anime manga",
  "game videogame gaming",
  "book ebook novel",
  "writing writer written article essay",
  "news journalism newspaper",
  "science scientist research researcher academic",
  "health healthcare healthtech medical medicine doctor nurse",
  "school education learning teaching student",
  "code coding programming developer",
  "tech technology",
  "event meetup",
  "forum imageboard",
  "chat messaging",
  "outdoors camping hiking fishing",
  "cycling cyclist bike bicycle",
  "job career professional",
  "finance investing trading",
  "furry protogen",
  "adult nsfw",
  "ai llm chatbot",

  // How it's run
  "privacy private encrypted secure security",
  "safe safety moderation moderated",
  "opensource foss",
  "mastodon fediverse activitypub misskey",
  "invite invitation",

  // Where it is
  "europe european eu europeanunion",
  "usa us america american unitedstates",
  "uk unitedkingdom britain british england",
  "germany german deutschland",
  "france french",
  "netherlands dutch holland",
  "sweden swedish",
  "finland finnish",
  "brazil brazilian brasil",
  "japan japanese",
  "korea korean southkorea",
  "taiwan taiwanese",
  "china chinese",
  "africa african",
];

/** Searching for the first word finds the rest, but not the other way. */
export const ALSO_FINDS = [
  "europe germany france netherlands sweden finland",
  "asia japan korea taiwan singapore china",
  "sport cycling",
  "pet dog cat",
  "animal dog cat",
];
