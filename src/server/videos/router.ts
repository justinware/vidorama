import { on } from 'node:events';

import { publicProcedure, router } from '../trpc';
import { videoStore } from './store';

export const videosRouter = router({
  list: publicProcedure.query(() => videoStore.list()),

  // Streams the full list over SSE: the current snapshot straight away, then a fresh one on every
  // change. The `signal` aborts the iterator (and so the listener) when the client disconnects.
  onChange: publicProcedure.subscription(async function* ({ signal }) {
    yield videoStore.list();
    for await (const [videos] of on(videoStore.events, 'change', { signal })) {
      yield videos;
    }
  })
});
