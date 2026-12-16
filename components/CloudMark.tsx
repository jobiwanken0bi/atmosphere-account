/** The resting mark is the same asset used by the favicon and the login
 * service. Only the inside of the cloud changes during the wink. */
export default function CloudMark({ alt = "" }: { alt?: string }) {
  return (
    <span class="cloud-mark">
      <img src="/union.svg" alt={alt} width="32" height="32" />
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="white"
        stroke-width="2.14"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M10.6 18.1 Q12.4 21.33 16.9 21.33 H26.35" />
        <path d="M12.2 11.8v2.15" stroke-width="2.65" />
        <path class="cloud-eye" d="M19.9 11.8v2.15" stroke-width="2.65" />
        <path class="cloud-wink" d="M17.96 13.8q1.94-3.7 3.88 0" />
      </svg>
    </span>
  );
}
