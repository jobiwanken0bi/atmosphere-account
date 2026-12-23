import { assertEquals } from "jsr:@std/assert@1";

Deno.test({
  name: "a release lets requests in progress finish, then stops",
  ignore: Deno.build.os === "windows",
  async fn() {
    const site = await Deno.makeTempFile({ suffix: ".ts" });
    await Deno.writeTextFile(
      site,
      `import { App } from "fresh";
      import * as shutdown from ${
        JSON.stringify(new URL("./shutdown.ts", import.meta.url).href)
      };
      shutdown.finishRequestsBeforeStopping();
      const app = new App();
      app.use(shutdown.countRequestsMiddleware);
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      app.get("/slow", async () => {
        await wait(600);
        return new Response("slow");
      });
      app.get("/stream", () => {
        let sent = 0;
        return new Response(new ReadableStream({
          async pull(controller) {
            await wait(300);
            if (sent++ === 3) controller.close();
            else controller.enqueue(new TextEncoder().encode("part "));
          },
        }));
      });
      app.get("/", () => new Response("ok"));
      export default { fetch: app.handler() };`,
    );
    const probe = Deno.listen({ hostname: "127.0.0.1", port: 0 });
    const { port } = probe.addr as Deno.NetAddr;
    probe.close();
    const origin = `http://127.0.0.1:${port}`;
    // The same permissions the site runs with.
    const server = new Deno.Command(Deno.execPath(), {
      args: [
        "serve",
        "--no-prompt",
        "--allow-read",
        "--allow-net",
        "--allow-env",
        "--allow-sys",
        `--config=${new URL("../deno.json", import.meta.url).pathname}`,
        "--host=127.0.0.1",
        `--port=${port}`,
        site,
      ],
      stdout: "null",
      stderr: "null",
    }).spawn();
    try {
      let up = false;
      for (let tries = 0; !up && tries < 100; tries++) {
        up = await fetch(origin).then(async (response) => {
          await response.body?.cancel();
          return response.ok;
        }).catch(() => false);
        if (!up) await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assertEquals(up, true);
      const answers = ["/slow", "/stream"].map((path) =>
        fetch(origin + path).then((response) => response.text())
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      server.kill("SIGTERM");
      assertEquals(await Promise.all(answers), ["slow", "part part part "]);
      assertEquals((await server.status).code, 0);
    } finally {
      try {
        server.kill("SIGKILL");
      } catch { /* already stopped */ }
      await server.status;
      await Deno.remove(site);
    }
  },
});
