// The shared stylesheet and the page stylesheet are linked in routes/_app.tsx.
// Keeping it out of the client module prevents Vite dev from injecting a
// duplicate 300KB+ inline style tag on every page.
