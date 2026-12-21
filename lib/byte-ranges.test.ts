import { assertEquals } from "jsr:@std/assert@1";
import { parseByteRange, serveByteRange } from "./byte-ranges.ts";

const FILM = Uint8Array.from({ length: 100 }, (_, i) => i);

/** The film as Fresh sends it, in chunks of seven bytes. */
function film(init: HeadersInit = {}, closed: () => void = () => {}) {
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (at >= FILM.length) return controller.close();
      controller.enqueue(FILM.slice(at, at += 7));
    },
    cancel: closed,
  });
  return new Response(body, {
    headers: {
      "cache-control": "public, max-age=31536000, immutable",
      "content-length": "100",
      "content-type": "video/mp4",
      etag: 'W/"one"',
      vary: "If-None-Match",
      ...init,
    },
  });
}

const ask = (headers: HeadersInit = {}, method = "GET") =>
  new Request("https://example.com/film.mp4", { method, headers });
const bytes = async (
  response: Response,
) => [...new Uint8Array(await response.arrayBuffer())];

Deno.test("a browser gets the piece of a film it asks for", async () => {
  for (
    const [range, start, end] of [
      ["bytes=0-1", 0, 1],
      ["bytes=0-", 0, 99],
      ["bytes=10-30", 10, 30],
      ["bytes=14-20", 14, 20],
      ["bytes=90-500", 90, 99],
      ["bytes=99-", 99, 99],
      ["bytes=-5", 95, 99],
      ["bytes=-500", 0, 99],
    ] as const
  ) {
    const response = serveByteRange(ask({ range }), film());
    assertEquals(response.status, 206, range);
    assertEquals(
      response.headers.get("content-range"),
      `bytes ${start}-${end}/100`,
    );
    assertEquals(
      response.headers.get("content-length"),
      String(end - start + 1),
    );
    assertEquals(response.headers.get("content-type"), "video/mp4");
    assertEquals(await bytes(response), [...FILM.slice(start, end + 1)], range);
  }
});

Deno.test("the file is let go once its piece is sent, or nobody wants it", async () => {
  let closed = 0;
  const count = () => void closed++;
  await bytes(serveByteRange(ask({ range: "bytes=10-30" }), film({}, count)));
  assertEquals(closed, 1);
  await serveByteRange(ask({ range: "bytes=10-" }), film({}, count)).body!
    .cancel();
  assertEquals(closed, 2);
  serveByteRange(ask({ range: "bytes=100-" }), film({}, count));
  assertEquals(closed, 3);
});

Deno.test("asking past the end says how long the film is", async () => {
  const response = serveByteRange(ask({ range: "bytes=100-" }), film());
  assertEquals(response.status, 416);
  assertEquals(response.headers.get("content-range"), "bytes */100");
  assertEquals(response.headers.get("cache-control"), "no-store");
  assertEquals(await bytes(response), []);
  assertEquals(parseByteRange("bytes=-0", 100), "outside");
});

Deno.test("anything else gets the whole film, and learns it can ask for pieces", async () => {
  for (
    const headers of [
      {},
      { range: "bytes=0-1,5-6" },
      { range: "bytes=30-10" },
      { range: "bytes=-" },
      { range: "seconds=1-2" },
      { range: "bytes=0-1", "if-range": 'W/"one"' },
    ] as HeadersInit[]
  ) {
    const response = serveByteRange(ask(headers), film());
    assertEquals(response.status, 200);
    assertEquals(response.headers.get("accept-ranges"), "bytes");
    assertEquals(response.headers.get("content-range"), null);
    assertEquals(await bytes(response), [...FILM]);
  }
  const head = serveByteRange(
    ask({ range: "bytes=0-1" }, "HEAD"),
    new Response(null, { headers: film().headers }),
  );
  assertEquals(head.status, 200);
  assertEquals(head.headers.get("accept-ranges"), "bytes");
  assertEquals(head.headers.get("content-length"), "100");
});

Deno.test("pages, pictures and redirects are left alone", () => {
  const request = ask({ range: "bytes=0-1" });
  for (
    const response of [
      film({ "content-type": "image/avif" }),
      film({ vary: "Cookie" }),
      film({ "content-length": "" }),
      new Response(null, { status: 307, headers: { location: "/film.mp4" } }),
      new Response(null, { status: 304, headers: film().headers }),
    ]
  ) assertEquals(serveByteRange(request, response) === response, true);
});
