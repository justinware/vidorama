import { on } from 'node:events';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { PROFILE_IDS } from '../../shared/profiles';
import { QueueError } from '../convert/queue';
import { publicProcedure, router } from '../trpc';
import { conversionQueue, videoStore } from './index';

const conversionInput = z.object({
  id: z.string().min(1),
  profile: z.enum(PROFILE_IDS)
});

// Queue rule violations (already converted, video gone, …) are the caller's problem, not a crash.
const asBadRequest = (action: () => void) => {
  try {
    action();
  } catch (error) {
    if (error instanceof QueueError) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
    }
    throw error;
  }
};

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
  }),

  // Starts (or retries) a conversion. Results arrive through the subscriptions, not the response.
  convert: publicProcedure
    .input(conversionInput)
    .mutation(({ input }) => asBadRequest(() => conversionQueue.enqueue(input.id, input.profile))),

  cancel: publicProcedure
    .input(conversionInput)
    .mutation(({ input }) => asBadRequest(() => conversionQueue.cancel(input.id, input.profile)))
});
