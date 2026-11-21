import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

import { config } from './config';
import { detectFfmpeg } from './convert/ffmpeg';
import { appRouter } from './router';
import { conversionQueue, mediaWatcher } from './videos';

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
          // Bad input from the client is answered with a 4xx; only log what went wrong here.
          if (error.code !== 'INTERNAL_SERVER_ERROR') {
            return;
          }
          console.error(`tRPC error on ${path ?? '<no path>'}:`, error);
        }
      });
    }
    return new Response('Not found', { status: 404 });
  }
});

console.log(`Vidorama server listening on ${server.url}`);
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
