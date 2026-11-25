import { rm } from 'node:fs/promises';
import { join } from 'node:path';

import { PROFILE_IDS } from '../../shared/profiles';
import { config } from '../config';
import { outputPathFor } from '../convert/outputs';
import { QueueError } from '../convert/queue';
import { conversionQueue, videoStore } from './index';

const isErrorCode = (error: unknown, ...codes: string[]) =>
  error instanceof Error && 'code' in error && codes.includes(String(error.code));

// Deletes a video for good, to free the space once it's been converted and copied to an iPad:
// the source file in the media folder and any converted files made from it (which would otherwise
// be left on disk with nothing in the table pointing at them). Its queue entries go too, stopping
// a running conversion. The path comes from the store, never from the request.
export const deleteVideo = async (videoId: string) => {
  const video = videoStore.get(videoId);
  if (!video) {
    throw new QueueError('That video is no longer in the library');
  }

  try {
    await rm(join(videoStore.mediaDir, video.relativePath));
  } catch (error) {
    if (isErrorCode(error, 'EROFS', 'EACCES', 'EPERM')) {
      throw new QueueError(
        'Vidorama is not allowed to delete files in the media folder (in Docker, mount it without :ro)'
      );
    }
    // Already gone is fine: the outcome is the same.
    if (!isErrorCode(error, 'ENOENT')) {
      throw error;
    }
  }

  for (const profile of PROFILE_IDS) {
    conversionQueue.remove(videoId, profile);
    const output = outputPathFor(config.outputDir, profile, video.relativePath);
    await rm(output, { force: true });
    await rm(`${output}.partial`, { force: true });
  }

  // Straight away, rather than waiting for the watcher to notice.
  videoStore.remove(videoId);
  console.log(`Deleted ${video.relativePath} and its converted files`);
};
