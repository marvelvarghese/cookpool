import type { Env } from "./env.js";
// cookpool-masala TM-19: rebuilt with policy-engine's organization.delete (owners only).
import { route } from "./router.js";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return route(request, env);
  },
} satisfies ExportedHandler<Env>;
