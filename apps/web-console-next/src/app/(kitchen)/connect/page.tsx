"use client";

import { ConnectScreen } from "@/components/kitchen/connect-ui";

/**
 * Allow an assistant (cookpool-mcp MC-4, design §3): mcp-worker's
 * `/authorize` sends the browser to `/connect?req=<id>`. The kitchen frame
 * signs a visitor in first and brings them back here, `req` and all. It
 *.
 */
export default function ConnectPage() {
  return <ConnectScreen />;
}
