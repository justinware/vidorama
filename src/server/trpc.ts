import { initTRPC } from '@trpc/server';

const t = initTRPC.create({
  // Keep-alive pings on the SSE stream so neither Bun's idle timeout nor any proxy in between
  // drops a quiet subscription (e.g. while nothing is being downloaded or converted).
  sse: {
    ping: { enabled: true, intervalMs: 5_000 },
    client: { reconnectAfterInactivityMs: 10_000 }
  }
});

export const router = t.router;
export const publicProcedure = t.procedure;
