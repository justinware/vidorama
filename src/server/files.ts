import { listConvertedFiles } from './convert/outputs';
import { config } from './config';
import { publicProcedure, router } from './trpc';

export const filesRouter = router({
  // Every finished converted file. A plain query, fetched when the Files page opens or is
  // refreshed: the page deliberately has no live stream.
  list: publicProcedure.query(() => listConvertedFiles(config.outputDir))
});
