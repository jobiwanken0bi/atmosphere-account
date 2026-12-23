# Dockerfile for the Atmosphere Account web app on Railway.
FROM denoland/deno:2.8.3

# Sharp/libvips performs many short-lived native allocations while resizing
# public directory media. Debian's default glibc allocator retains fragmented
# arenas in long-running processes, which makes container RSS climb even after
# the image buffers are released. jemalloc returns those pages predictably.
USER root

RUN apt-get update \
  && apt-get install -y --no-install-recommends libjemalloc2 \
  && rm -rf /var/lib/apt/lists/*

ENV LD_PRELOAD=libjemalloc.so.2
ENV MALLOC_CONF=background_thread:true,dirty_decay_ms:1000,muzzy_decay_ms:1000

WORKDIR /app
RUN chown deno:deno /app

COPY --chown=deno:deno deno.json deno.lock ./
USER deno
RUN deno install --frozen

COPY --chown=deno:deno . .

RUN deno task build:compiled \
  && deno cache --frozen --node-modules-dir=auto scripts/prepare-postgres-release.ts

ENV DENO_ENV=production

# `exec` so Railway's stop signal reaches Deno and not the shell.
CMD ["sh", "-c", "exec deno serve --cached-only --frozen --no-prompt --allow-read=/app --allow-net --allow-env --allow-sys --allow-ffi=/app/node_modules --host 0.0.0.0 --port ${PORT:-8000} _fresh/server.js"]
