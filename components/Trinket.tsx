export type TrinketName =
  | "anime-eyes"
  | "anime-power"
  | "big-brain"
  | "box-cat"
  | "construction"
  | "cross-stitch"
  | "crowd"
  | "disc"
  | "disco"
  | "eight-ball"
  | "gamepad"
  | "glitter"
  | "keyboard-cat"
  | "math"
  | "mind-blown"
  | "moving-truck"
  | "multipail"
  | "neighborhood"
  | "nice"
  | "nope"
  | "not-cool"
  | "omg"
  | "omg-no"
  | "orlok-watching"
  | "pointer"
  | "puppy"
  | "smiley"
  | "surf-dog"
  | "surf-pc"
  | "walk-anon"
  | "walk-cat"
  | "walk-dog"
  | "walk-friend"
  | "wait-what";

/**
 * A small GIF beside the line it's joking about. Each is a
 * strip of frames, so CSS can hold it still, and nothing depends on seeing it.
 * Sources are listed in docs/homepage-art.md.
 */
export default function Trinket({ name }: { name: TrinketName }) {
  return <span class={`trinket t-${name}`} aria-hidden="true" />;
}
