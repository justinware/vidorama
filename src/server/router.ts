import { queueRouter } from './convert/router';
import { router } from './trpc';
import { videosRouter } from './videos/router';

export const appRouter = router({
  videos: videosRouter,
  queue: queueRouter
});

// The client imports this type only — no server code crosses into the browser bundle.
export type AppRouter = typeof appRouter;
