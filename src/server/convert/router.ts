import { on } from 'node:events';

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { PROFILE_IDS } from '../../shared/profiles';
import { publicProcedure, router } from '../trpc';
import { conversionQueue } from '../videos';
import { QueueError } from './queue';

const entryInput = z.object({
  videoId: z.string().min(1),
  profile: z.enum(PROFILE_IDS)
});

// Queue rule violations (no ffmpeg, …) are the caller's problem, not a crash.
const asBadRequest = async <T>(action: () => T | Promise<T>): Promise<T> => {
  try {
    return await action();
  } catch (error) {
    if (error instanceof QueueError) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
    }
    throw error;
  }
};

export const queueRouter = router({
  // The whole queue: the current snapshot straight away, then a fresh one on every change.
  onChange: publicProcedure.subscription(async function* ({ signal }) {
    yield conversionQueue.snapshot();
    for await (const [snapshot] of on(conversionQueue.events, 'change', { signal })) {
      yield snapshot;
    }
  }),

  // Adds one or many conversions (also how a failed one is retried), in the order given.
  add: publicProcedure
    .input(z.object({ entries: z.array(entryInput).min(1).max(1000) }))
    .mutation(({ input }) => asBadRequest(() => conversionQueue.add(input.entries))),

  // Removes a waiting or finished entry, or stops a running one.
  remove: publicProcedure
    .input(entryInput)
    .mutation(({ input }) =>
      asBadRequest(() => conversionQueue.remove(input.videoId, input.profile))
    ),

  clearFinished: publicProcedure.mutation(() => conversionQueue.clearFinished()),

  pause: publicProcedure.mutation(() => conversionQueue.pause()),

  resume: publicProcedure.mutation(() => conversionQueue.resume())
});
