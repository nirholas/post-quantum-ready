// The Post-Quantum Ready app (the repo's Dockerfile) as a Cloudflare Container. Each request the
// Worker sends to this Durable Object is forwarded to the Next.js server inside the container.
//
// The container needs open outbound Internet: the scanner opens raw TLS connections to any public
// host on port 443, which a Worker cannot do for Cloudflare-hosted sites.

import { DurableObject } from "cloudflare:workers";

const PORT = 8080;
// 1/4 vCPU, 1 GiB, 4 GB disk: the standalone Next.js server needs well under 1 GiB.
const INSTANCE = "basic";
// Keep the container warm this long after the last request; a cold start boots Next.js (~seconds).
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
// Cheap static JSON route used as the readiness probe.
const READY_PATH = "/api/v1/research";

export class Scanner extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const container = ctx.container;
    if (container?.running) {
      // Restore the timeout and exit monitoring after a Durable Object restart.
      void ctx.blockConcurrencyWhile(() => container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS));
      this.observeExit();
    }
  }

  async fetch(request) {
    // Share one startup across concurrent requests, including after a failed attempt.
    this.starting ??= this.startAndWaitForPort().finally(() => {
      this.starting = undefined;
    });
    await this.starting;

    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";
    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");
    return this.ctx.container.getTcpPort(PORT).fetch(forwarded);
  }

  async startAndWaitForPort() {
    const container = this.ctx.container;
    if (!container.running) {
      if (!this.env.ORIGIN_SHARED_SECRET) throw new Error("ORIGIN_SHARED_SECRET is not set on the Worker");
      container.start({
        image: container.images.base,
        instance: INSTANCE,
        enableInternet: true,
        env: { ORIGIN_SHARED_SECRET: this.env.ORIGIN_SHARED_SECRET, NODE_ENV: "production" },
      });
    }
    this.observeExit();
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);

    // running means startup was requested, not that the HTTP server is ready.
    const port = container.getTcpPort(PORT);
    for (let attempt = 0; attempt < 150; attempt++) {
      try {
        const response = await port.fetch(`http://container${READY_PATH}`, { signal: AbortSignal.timeout(2000) });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        // Not listening yet.
      }
      await scheduler.wait(200);
    }
    throw new Error(`Container did not become ready on port ${PORT}`);
  }

  observeExit() {
    if (this.monitoring) return;
    this.monitoring = this.ctx.container
      .monitor()
      .then(() => console.log("scanner container exited"))
      .catch((error) => console.error("scanner container failed:", error))
      .finally(() => {
        this.monitoring = undefined;
      });
    this.ctx.waitUntil(this.monitoring);
  }
}
