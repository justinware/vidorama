import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

import { config } from './config';
import { appRouter } from './router';
import { mediaWatcher } from './videos';

const TRPC_ENDPOINT = '/trpc';

const server = Bun.serve({
  port: config.port,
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
console.log(`Watching media folder ${config.mediaDir}`);
await mediaWatcher.start();

const shutdown = () => {
  mediaWatcher.stop();
  server.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
