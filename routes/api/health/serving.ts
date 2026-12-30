import { define } from "../../../utils.ts";
import { computeReadiness } from "./ready.ts";

let hasWorked = false;

/**
 * Railway keeps asking this and restarts any copy that says no. A restart can't
 * bring the database back, so a copy that has worked once keeps saying yes. For
 * how things are right now, ask `ready`.
 */
export const handler = define.handlers({
  async GET(): Promise<Response> {
    if (!hasWorked) {
      const { status } = await computeReadiness().catch(() => ({
        status: 503,
      }));
      if (status === 200) hasWorked = true;
    }
    return Response.json({ ok: hasWorked }, {
      status: hasWorked ? 200 : 503,
      headers: { "cache-control": "no-store" },
    });
  },
});
