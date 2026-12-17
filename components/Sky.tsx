import { asset } from "fresh/runtime";

/**
 * The sky. Every page that has one draws it exactly like the homepage, from the
 * top of the page and at the same size, so going from one to another doesn't
 * move a single cloud behind the bar. A shorter page just shows less of it.
 * `bank` adds a second row of clouds along the bottom of a short one.
 */
export default function Sky({ bank = false }: { bank?: boolean }) {
  const clouds = asset("/assets/clouds.avif");
  return (
    <div class="sky" aria-hidden="true">
      <div class="sky-photo">
        <img
          src={clouds}
          width="1392"
          height="928"
          fetchPriority="high"
          decoding="sync"
          alt=""
        />
      </div>
      {bank && (
        <img
          class="sky-bank"
          src={clouds}
          width="1392"
          height="928"
          decoding="sync"
          alt=""
        />
      )}
    </div>
  );
}
