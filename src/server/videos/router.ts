import { on } from 'node:events';

import { publicProcedure, router } from '../trpc';
import { videoStore } from './index';

export const videosRouter = router({
  list: publicProcedure.query(() => videoStore.snapshot()),

  // Streams the library over SSE: the current snapshot straight away, then a fresh one on every
  // change. The `signal` aborts the iterator (and so the listener) when the client disconnects.
  onChange: publicProcedure.subscription(async function* ({ signal }) {
    yield videoStore.snapshot();
    for await (const [snapshot] of on(videoStore.events, 'change', { signal })) {
      yield snapshot;
    }
  }),

  // Progress of running conversions, roughly once a second while anything converts.
  onProgress: publicProcedure.subscription(async function* ({ signal }) {
    yield videoStore.progress();
    for await (const [progress] of on(videoStore.events, 'progress', { signal })) {
      yield progress;
    }
  })
});
