import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { QueueError } from '../convert/queue';
import { publicProcedure, router } from '../trpc';
import { deleteVideo } from './delete';
import { videoStore } from './index';

export const videosRouter = router({
  list: publicProcedure.query(() => videoStore.snapshot()),

  // Permanently deletes the source file and its converted files. The row disappears through the
  // live stream.
  delete: publicProcedure
    .input(z.object({ videoId: z.string().min(1) }))
    .mutation(async ({ input }) => {
      try {
        await deleteVideo(input.videoId);
      } catch (error) {
        if (error instanceof QueueError) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
        }
        throw error;
      }
    })
});
