import type { ComponentChildren } from "preact";

// The pane sits behind the contents so the stickers can straddle the edge.
export default function SkyFrame() {
  return (
    <div class="window-pane" aria-hidden="true">
      <WindowBar />
    </div>
  );
}

// A back link or a close button can take the place of the heart.
// A secondary action, if any, sits on the far right.
export function WindowBar({ navigation, children }: {
  navigation?: ComponentChildren;
  children?: ComponentChildren;
}) {
  return (
    <div class="window-bar">
      {navigation ?? (
        <i class="window-heart" aria-hidden="true">
          <svg viewBox="0 0 16 16">
            <path d="M8 12.7C7 11.9 3 9.4 3 6.7 3 3.4 6.5 3 8 5.65 9.5 3 13 3.4 13 6.7c0 2.7-4 5.2-5 6Z" />
          </svg>
        </i>
      )}
      <i class="window-smile" aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <ellipse cx="5.75" cy="6.25" rx=".9" ry="1.55" />
          <ellipse cx="10.25" cy="6.25" rx=".9" ry="1.55" />
          <path
            d="M4.25 9.35a4.15 4.15 0 0 0 7.5 0"
            fill="none"
            stroke-width="1.35"
            stroke-linecap="round"
            stroke="currentColor"
          />
        </svg>
      </i>
      <i class="window-chat" aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <path d="M8 3.5c3.1 0 5.5 1.8 5.5 4s-2.4 4-5.5 4h-.6c-.9.9-2.2 1.4-3.4 1.5.6-.7 1-1.4 1-2.1-1.5-.7-2.5-1.9-2.5-3.4 0-2.2 2.4-4 5.5-4Z" />
          <g fill="#008449">
            <circle cx="5.4" cy="7.5" r=".85" />
            <circle cx="8" cy="7.5" r=".85" />
            <circle cx="10.6" cy="7.5" r=".85" />
          </g>
        </svg>
      </i>
      {children}
    </div>
  );
}

export function WindowBack({ href, label, text }: {
  href: string;
  label: string;
  text: string;
}) {
  return (
    <a class="window-back gel gel-sm gel-red" href={href} aria-label={label}>
      {text}
    </a>
  );
}
