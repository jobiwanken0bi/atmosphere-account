export type TrinketName = "cross-stitch";

export default function Trinket({ name }: { name: TrinketName }) {
  return <span class={`trinket t-${name}`} aria-hidden="true" />;
}
