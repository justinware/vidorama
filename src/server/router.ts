import { queueRouter } from './convert/router';
import { filesRouter } from './files';
import { liveRouter } from './live';
import { systemRouter } from './system';
import { router } from './trpc';
import { videosRouter } from './videos/router';

export const appRouter = router({
  videos: videosRouter,
  queue: queueRouter,
  live: liveRouter,
  files: filesRouter,
  system: systemRouter
});

// The client imports this type only — no server code crosses into the browser bundle.
export type AppRouter = typeof appRouter;
