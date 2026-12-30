/**
 * How the login screens apps send people to look. They stand apart from the
 * rest of the site on purpose: any app's login leads here, so they're plain,
 * follow the device's light or dark setting, and use its own font.
 *
 * The journey at the top is centered, so this page sits in the middle of it.
 * Everything under that starts from the same left edge.
 *
 * They travel inside the page, so there's nothing else to fetch before it can
 * be shown.
 */
const SOURCE = `
:root {
  color-scheme: light dark;
  --page: #f4f5f7;
  --card: #ffffff;
  --ink: #16181d;
  --soft: #5a616e;
  --line: #e4e6eb;
  --edge: #8a909d;
  --wash: #f4f5f7;
  --button: #16181d;
  --button-over: #2c3039;
  --on-button: #ffffff;
  --focus: #2f6fed;
  --bad: #b3261e;
  --note: #f4f5f7;
  --warn: #fdf6e7;
  --warn-ink: #6b4a00;
  --shadow: 0 1px 2px rgb(16 24 40 / 5%), 0 16px 40px -12px rgb(16 24 40 / 12%);
}
@media (prefers-color-scheme: dark) {
  :root {
    --page: #0d0e11;
    --card: #16181d;
    --ink: #f3f4f6;
    --soft: #a3a9b5;
    --line: #2a2d35;
    --edge: #6d7482;
    --wash: #1f2229;
    --button: #f3f4f6;
    --button-over: #ffffff;
    --on-button: #16181d;
    --focus: #7ea6ff;
    --bad: #ff9a91;
    --note: #1f2229;
    --warn: #2c2414;
    --warn-ink: #f3d391;
    --shadow: none;
  }
}
*, ::before, ::after { box-sizing: border-box; }
html {
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
body {
  margin: 0;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: max(24px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(20px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  background: var(--page);
  color: var(--ink);
  font: 15px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
h1, h2, p, ul, ol { margin: 0; padding: 0; }
ul, ol { list-style: none; }
a { color: inherit; }
button, input, summary { font: inherit; color: inherit; touch-action: manipulation; }
a { touch-action: manipulation; }
img, svg { display: block; }
[hidden] { display: none !important; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.card {
  width: 100%;
  max-width: 408px;
  margin: auto;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 20px;
  box-shadow: var(--shadow);
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 52px;
  padding: 0 12px 0 24px;
  border-bottom: 1px solid var(--line);
  color: var(--soft);
  font-size: 13px;
  font-weight: 500;
}
.bar svg { width: 18px; height: 18px; flex: none; color: var(--ink); }
.bar > span { min-width: 0; }
.text {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--soft);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
}
.bar .text { margin-left: auto; }
.body { padding: 28px 24px 24px; }

/* The app, this page, then the host. This page is the round one, on the sky. */
.route { display: flex; align-items: center; justify-content: center; gap: 8px; margin-bottom: 20px; }
.journey { text-align: center; }
.journey .to { text-wrap: balance; }
.journey .site { justify-content: center; }
.hop {
  width: 18px;
  height: 3px;
  background: radial-gradient(circle, var(--edge) 1.4px, transparent 1.6px) 0 0 / 6px 3px;
}
.icon, .here {
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--wash);
  color: var(--soft);
  font-size: 19px;
  font-weight: 600;
}
.here { border-radius: 50%; background: #1f6bdc; color: #ffffff; }
.icon svg, .here svg { width: 24px; height: 24px; }
.icon > *, .here > *, .face > *, .logo > * { grid-area: 1 / 1; }
.icon img, .here img, .face img, .logo img { width: 100%; height: 100%; object-fit: cover; }
/* A dark logo with a see-through background still shows in the dark. */
.icon img, .logo img { background: #ffffff; }
h1 {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.015em;
  text-wrap: balance;
}
.to {
  margin-top: 4px;
  color: var(--soft);
  overflow-wrap: anywhere;
  text-wrap: pretty;
}
.to b { color: var(--ink); font-weight: 600; }
.site {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  color: var(--soft);
  font-size: 13px;
  overflow-wrap: anywhere;
}
.site svg { width: 14px; height: 14px; flex: none; }

.say {
  margin-top: 20px;
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--note);
  font-size: 14px;
  overflow-wrap: anywhere;
}
.say.warn { background: var(--warn); color: var(--warn-ink); }
.say.bad { color: var(--bad); }

.list {
  margin-top: 20px;
  border: 1px solid var(--line);
  border-radius: 14px;
}
.list > * + * { border-top: 1px solid var(--line); }
.list > :first-child, .list > :first-child > .row { border-top-left-radius: 13px; border-top-right-radius: 13px; }
.list > :last-child, .list > :last-child > .row { border-bottom-left-radius: 13px; border-bottom-right-radius: 13px; }
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 64px;
  padding: 10px 14px;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
form.row { cursor: default; }
.row:focus-visible { outline-offset: -2px; }
.face, .logo {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  overflow: hidden;
  border-radius: 50%;
  background: var(--wash);
  color: var(--soft);
  font-weight: 600;
}
.face svg { width: 18px; height: 18px; }
/* Whose account it is, with where it lives on the corner. */
.pair { position: relative; flex: none; }
.badge {
  position: absolute;
  right: -4px;
  bottom: -4px;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: #ffffff;
  box-shadow: 0 0 0 2px var(--under, var(--card));
  outline: 1px solid rgb(0 0 0 / 8%);
  outline-offset: -1px;
  object-fit: cover;
}
.logo { border-radius: 10px; }
.who { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.who strong { display: block; font-weight: 600; line-height: 1.3; }
.who span { display: block; color: var(--soft); font-size: 13px; }
.who b { font-weight: inherit; }
.go { flex: none; width: 16px; height: 16px; color: var(--edge); }
section { margin-top: 28px; }
h2 { font-size: 16px; font-weight: 600; line-height: 1.3; }
section > .to { margin-top: 2px; font-size: 14px; }
section > .list { margin-top: 12px; }
section + .main { margin-top: 24px; }

details > summary { list-style: none; }
details > summary::-webkit-details-marker { display: none; }
details[open] > summary .go { transform: rotate(90deg); }
.entry { padding: 4px 14px 16px; }

form.ask { margin-top: 20px; }
.entry form.ask { margin-top: 0; }
label { display: block; margin-bottom: 6px; font-size: 13px; font-weight: 600; }
/* Underneath, not beside: handles are long, and this is a narrow card. */
.ask > .main { margin-top: 10px; }
.field { position: relative; }
.field > .face {
  position: absolute;
  z-index: 1;
  top: 11px;
  left: 10px;
  width: 26px;
  height: 26px;
  font-size: 12px;
}
.field > .face + svg { visibility: hidden; }
.field > svg {
  position: absolute;
  top: 15px;
  left: 14px;
  width: 18px;
  height: 18px;
  color: var(--soft);
  pointer-events: none;
}
input[type="text"], input[type="search"] {
  display: block;
  width: 100%;
  height: 48px;
  padding: 0 14px 0 42px;
  border: 1px solid var(--edge);
  border-radius: 12px;
  background: var(--card);
  color: var(--ink);
  font-size: 16px;
  appearance: none;
}
input::placeholder { color: var(--soft); opacity: 1; }
input:focus-visible { outline: 2px solid var(--focus); outline-offset: -1px; border-color: var(--focus); }
input[aria-invalid="true"] { border-color: var(--bad); }
.wrong { margin-top: 6px; color: var(--bad); font-size: 13px; }
.hint { margin-top: 10px; color: var(--soft); font-size: 13px; }
.hint b { color: var(--ink); font-weight: 600; overflow-wrap: anywhere; }
.hint img, .main img {
  display: inline-block;
  width: 16px;
  height: 16px;
  margin: 0 5px 0 1px;
  border-radius: 4px;
  background: #ffffff;
  object-fit: cover;
  vertical-align: -3px;
}

.main {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  margin-top: 16px;
  padding: 10px 16px;
  border: 0;
  border-radius: 12px;
  background: var(--button);
  color: var(--on-button);
  font-weight: 600;
  text-align: center;
  text-decoration: none;
  cursor: pointer;
}
.small {
  flex: none;
  min-height: 44px;
  padding: 0 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.head + .main { margin-top: 24px; }
.after { margin-top: 16px; font-size: 14px; color: var(--soft); }
.after a { display: inline-block; padding: 4px 0; color: var(--ink); font-weight: 600; text-underline-offset: 3px; }
.fine { margin-top: 12px; color: var(--soft); font-size: 13px; text-wrap: pretty; overflow-wrap: anywhere; }
.fine a, .out { color: var(--ink); font-weight: 600; text-underline-offset: 3px; }
.fine a { display: inline-block; padding: 6px 0; }

.how { margin: 20px -24px -24px; border-top: 1px solid var(--line); color: var(--soft); font-size: 14px; }
.how > summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 52px;
  padding: 0 24px;
  border-radius: 0 0 19px 19px;
  font-weight: 500;
  cursor: pointer;
}
.how > summary:focus-visible { outline-offset: -2px; }
.how > :not(summary) { margin: 0 24px; }
.how strong { color: var(--ink); font-weight: 600; }
.how bdi { overflow-wrap: anywhere; }
.how li { display: flex; gap: 12px; margin-top: 16px; }
.how li > p { min-width: 0; }
.how li > span { width: 32px; height: 32px; border-radius: 9px; font-size: 14px; }
.how li > .here { border-radius: 50%; }
.how li > span svg { width: 18px; height: 18px; }
.how > .out { display: flex; width: fit-content; align-items: center; gap: 4px; min-height: 44px; margin: 8px 24px 12px 68px; text-decoration: none; }

.found {
  position: absolute;
  z-index: 2;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 290px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  box-shadow: 0 12px 32px rgb(0 0 0 / 18%);
}
.found li {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 6px 8px;
  border-radius: 9px;
  cursor: pointer;
}
.found .face { width: 32px; height: 32px; font-size: 13px; }
.found .who { font-size: 14px; }
.found .who > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.found [aria-selected="true"] { background: var(--wash); }

.tag {
  display: inline-block;
  margin-top: 4px;
  padding: 1px 7px;
  border-radius: 6px;
  background: var(--wash);
  color: var(--soft);
  font-size: 12px;
  font-weight: 500;
}
.hosts .row { align-items: flex-start; padding-block: 12px; }
.hosts .row.more { align-items: center; min-height: 52px; }
.hosts .go { margin-top: 12px; }
.who .tag { display: inline-block; color: var(--ink); }
.hosts .who > span:not(.tag) { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.group { margin-top: 24px; font-size: 13px; font-weight: 600; color: var(--soft); }
.group + .list { margin-top: 8px; }
.search { margin-top: 24px; }
.more { justify-content: center; font-size: 14px; font-weight: 600; }
details[open] > .more { display: none; }
details > .list { margin-top: 0; border: 0; border-radius: 0; }

.foot {
  display: flex;
  flex-wrap: wrap;
  width: 100%;
  max-width: 408px;
  padding: 12px 13px 0;
}

/* Waiting: what was chosen turns, and the rest steps back. */
.wait { display: none; }
[aria-busy="true"] > .wait {
  display: block;
  flex: none;
  width: 16px;
  height: 16px;
  border: 2px solid currentcolor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: turn 0.8s linear infinite;
}
[aria-busy="true"] > .go { display: none; }
[data-waiting] :is(.row, .main, .small, details, .field):not([aria-busy="true"], :has([aria-busy="true"])) { opacity: 0.45; }
[data-waiting] :is(a, button, summary, input) { pointer-events: none; }
[data-waiting] .bar .text { pointer-events: auto; }
@keyframes turn { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) {
  [aria-busy="true"] > .wait { animation: none; }
}

@media (hover: hover) {
  .out:hover { text-decoration: underline; }
  :is(.fine, .after) a:hover { text-decoration-thickness: 2px; }
  .how > summary:hover { color: var(--ink); }
  .text:hover, a.row:hover, summary.row:hover, .small:hover { background: var(--wash); color: var(--ink); }
  a.row:hover { --under: var(--wash); }
  .main:hover { background: var(--button-over); }
}
a.row:active { --under: var(--wash); }
a.row:active, summary.row:active, .small:active, .text:active { background: var(--wash); }
.main:active { background: var(--button-over); }

@media (max-width: 480px) {
  body { padding: env(safe-area-inset-top) env(safe-area-inset-right) max(12px, env(safe-area-inset-bottom)) env(safe-area-inset-left); background: var(--card); }
  .card { max-width: none; margin: 0 0 auto; border: 0; border-radius: 0; box-shadow: none; }
  .bar { padding: 0 8px 0 20px; }
  .body { padding: 24px 20px 20px; }
  .how { margin: 20px -20px 0; border-bottom: 1px solid var(--line); }
  .how > summary { padding: 0 20px; border-radius: 0; }
  .how > :not(summary) { margin: 0 20px; }
  .how > .out { margin: 8px 20px 12px 64px; }
  .foot { max-width: none; padding: 4px 8px 0; }
}
@media (forced-colors: active) {
  .card, .main, .found, .small { border: 1px solid; }
  .here { forced-color-adjust: none; }
  .found [aria-selected="true"] { outline: 2px solid; }
}
`;

export const LOGIN_STYLES = SOURCE
  .replace(/\/\*[^]*?\*\//g, "")
  .replace(/\s+/g, " ")
  .replace(/ ?([{};,]) ?/g, "$1")
  .trim();
