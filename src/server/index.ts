import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

import { appRouter } from './router';

const PORT = Number(process.env.PORT ?? 3001);
const TRPC_ENDPOINT = '/trpc';

const server = Bun.serve({
  port: PORT,
  // Seconds. Must outlast the SSE ping interval in trpc.ts, or Bun closes open subscriptions.
  idleTimeout: 30,
  fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith(TRPC_ENDPOINT)) {
      return fetchRequestHandler({
        endpoint: TRPC_ENDPOINT,
        req: request,
        router: appRouter,
        onError({ path, error }) {
          console.error(`tRPC error on ${path ?? '<no path>'}:`, error);
        }
      });
    }
    return new Response('Not found', { status: 404 });
  }
});

console.log(`Vidorama server listening on ${server.url}`);
