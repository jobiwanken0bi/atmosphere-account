/**
 * Browsers fetch a film in pieces: to jump ahead, they ask for the bytes from
 * there on. Fresh always sends the whole file, so moving the film's time bar
 * put it back at the start. Send the piece that was asked for.
 */
export function serveByteRange(request: Request, response: Response): Response {
  const size = Number(response.headers.get("content-length"));
  if (
    response.status !== 200 ||
    response.headers.get("vary") !== "If-None-Match" ||
    !/^(?:audio|video)\//.test(response.headers.get("content-type") ?? "") ||
    !Number.isSafeInteger(size) || size <= 0
  ) return response;

  const headers = new Headers(response.headers);
  headers.set("accept-ranges", "bytes");
  // If-Range needs an exact ETag. Fresh's are weak, so the whole file is right.
  const range = request.method === "GET" && !request.headers.has("if-range")
    ? parseByteRange(request.headers.get("range"), size)
    : null;
  if (!range || !response.body) return new Response(response.body, { headers });

  if (range === "outside") {
    response.body.cancel().catch(() => {});
    return new Response(null, {
      status: 416,
      headers: {
        "accept-ranges": "bytes",
        "cache-control": "no-store",
        "content-range": `bytes */${size}`,
      },
    });
  }
  headers.set("content-length", String(range.end - range.start + 1));
  headers.set("content-range", `bytes ${range.start}-${range.end}/${size}`);
  return new Response(piece(response.body, range.start, range.end), {
    status: 206,
    headers,
  });
}

/**
 * The first and last byte asked for, "outside" if the file has none of them, or
 * null to send all of it. That's always allowed, so it's also the answer to
 * several ranges at once and to anything we can't read.
 */
export function parseByteRange(
  value: string | null,
  size: number,
): { start: number; end: number } | "outside" | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value?.trim() ?? "");
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const last = Number(match[2]);
    return last > 0
      ? { start: Math.max(0, size - last), end: size - 1 }
      : "outside";
  }
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (match[2] && Number(match[2]) < start) return null;
  return start < size ? { start, end } : "outside";
}

function piece(
  body: ReadableStream<Uint8Array>,
  start: number,
  end: number,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  let read = 0;
  return new ReadableStream({
    async pull(controller) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return controller.close();
        const from = read;
        read += value.byteLength;
        if (read <= start) continue;
        controller.enqueue(
          value.subarray(Math.max(0, start - from), end + 1 - from),
        );
        if (read > end) {
          await reader.cancel();
          controller.close();
        }
        return;
      }
    },
    cancel: (reason) => reader.cancel(reason),
  });
}
