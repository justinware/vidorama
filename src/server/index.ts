import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

import { config } from './config';
import { detectFfmpeg } from './convert/ffmpeg';
import { DOWNLOAD_ROUTE, handleDownload } from './http/download';
import { createStaticHandler, hasBuiltClient } from './http/static';
import { appRouter } from './router';
import { conversionQueue, mediaWatcher } from './videos';

const TRPC_ENDPOINT = '/trpc';

const handleTrpc = (request: Request) =>
  fetchRequestHandler({
    endpoint: TRPC_ENDPOINT,
    req: request,
    router: appRouter,
    onError({ path, error }) {
      // Bad input from the client is answered with a 4xx; only log what went wrong here.
      if (error.code !== 'INTERNAL_SERVER_ERROR') {
        return;
      }
      console.error(`tRPC error on ${path ?? '<no path>'}:`, error);
    }
  });

const server = Bun.serve({
  port: config.port,
  // Seconds. Must outlast the SSE ping interval in trpc.ts, or Bun closes open subscriptions.
  // Large downloads aren't affected: the timeout only counts time with no data flowing.
  idleTimeout: 30,
  routes: {
    [`${TRPC_ENDPOINT}/*`]: handleTrpc,
    [DOWNLOAD_ROUTE]: handleDownload
  },
  // Everything else is the built client (in dev, Vite serves it and proxies the routes above).
  fetch: createStaticHandler(config.staticDir)
});

console.log(`Vidorama server listening on ${server.url}`);
if (await hasBuiltClient(config.staticDir)) {
  console.log(`Serving the app from ${config.staticDir}`);
} else {
  console.log(
    `No built app in ${config.staticDir}: use the Vite dev server, or run \`bun run build\``
  );
}
console.log(`Watching media folder ${config.mediaDir}`);
console.log(`Converting into ${config.outputDir}`);

const ffmpeg = await detectFfmpeg();
if (!ffmpeg.version) {
  console.warn('ffmpeg/ffprobe not found on the PATH: conversions are disabled');
} else {
  console.log(
    `ffmpeg ${ffmpeg.version} (preset ${config.x264Preset}, ${config.maxConcurrentConversions} at a time)`
  );
  if (!ffmpeg.canBurnTextSubtitles) {
    console.warn('This ffmpeg has no libass: forced text subtitles will not be burned in');
  }
}
await conversionQueue.start(ffmpeg);
await mediaWatcher.start();

const shutdown = () => {
  mediaWatcher.stop();
  server.stop();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
