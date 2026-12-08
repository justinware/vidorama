import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import { PROFILE_IDS } from '../shared/profiles';
import { listConvertedFiles } from './convert/outputs';
import { QueueError } from './convert/queue';
import { config } from './config';
import { publicProcedure, router } from './trpc';
import { deleteConvertedFile } from './videos/delete';

export const filesRouter = router({
  // Every finished converted file. A plain query, fetched when the Files page opens or is
  // refreshed: the page deliberately has no live stream.
  list: publicProcedure.query(() => listConvertedFiles(config.outputDir)),

  // Permanently deletes one converted file, leaving its source in the media folder.
  delete: publicProcedure
    .input(z.object({ profile: z.enum(PROFILE_IDS), relativePath: z.string().min(1) }))
    .mutation(async ({ input }) => {
      try {
        await deleteConvertedFile(input.profile, input.relativePath);
      } catch (error) {
        if (error instanceof QueueError) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
        }
        throw error;
      }
    })
});
