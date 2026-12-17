import { asset } from "fresh/runtime";

/** The same mark as the favicon and the login service. */
export default function CloudMark({ alt = "" }: { alt?: string }) {
  return (
    <img
      class="cloud-mark"
      src={asset("/union.svg")}
      alt={alt}
      width="32"
      height="32"
    />
  );
}
