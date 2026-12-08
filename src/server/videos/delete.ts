import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { PROFILE_IDS, type ProfileId } from '../../shared/profiles';
import { config } from '../config';
import { outputPathFor, resolveConvertedFile } from '../convert/outputs';
import { QueueError } from '../convert/queue';
import { describeWriteProblem, isErrorCode } from '../permissions';
import { conversionQueue, videoStore } from './index';

// Deletes a file, treating "already gone" as done, and turning a permissions failure into a
// message that says exactly what to change (the mount, or the user it runs as). Deleting needs
// write access to the folder holding the file, not the file itself.
const removeFile = async (path: string, env: string) => {
  try {
    await rm(path);
  } catch (error) {
    if (isErrorCode(error, 'ENOENT')) {
      return;
    }
    const problem = await describeWriteProblem(error, dirname(path), env);
    throw problem ? new QueueError(`Couldn't delete it. ${problem}`) : error;
  }
};

// Deletes a video's source file only, to free space once it's been converted: its converted files
// are kept, and stay downloadable from the Files page. The row leaves the library, and its queue
// entries go too (a waiting or running conversion can't carry on without its source). The path
// comes from the store, never from the request.
export const deleteSource = async (videoId: string) => {
  const video = videoStore.get(videoId);
  if (!video) {
    throw new QueueError('That video is no longer in the library');
  }

  // First, so a read-only media folder leaves everything as it was.
  await removeFile(join(videoStore.mediaDir, video.relativePath), 'MEDIA_DIR');

  for (const profile of PROFILE_IDS) {
    // Stops a running conversion, whose own cleanup removes its partial file.
    conversionQueue.remove(videoId, profile);
  }

  // Straight away, rather than waiting for the watcher to notice.
  videoStore.remove(videoId);
  console.log(`Deleted source ${video.relativePath} (converted files kept)`);
};

// Deletes one converted file, as listed on the Files page, leaving its source alone. If the source
// is still in the library, its row goes back to not converted for that profile.
export const deleteConvertedFile = async (profile: ProfileId, relativePath: string) => {
  const path = resolveConvertedFile(config.outputDir, profile, relativePath.split('/'));
  if (!path) {
    throw new QueueError('Not a converted file');
  }

  await removeFile(path, 'OUTPUT_DIR');

  // The library video(s) this was converted from, if still there. Sources differing only in
  // extension share an output, hence possibly more than one.
  const { videos } = videoStore.snapshot();
  const { entries } = conversionQueue.snapshot();
  for (const video of videos) {
    if (outputPathFor(config.outputDir, profile, video.relativePath) !== path) {
      continue;
    }
    if (video.outputs[profile]?.status !== 'done') {
      continue;
    }
    videoStore.setOutput(video.id, profile, null);
    // A finished queue entry would otherwise offer a download link to the deleted file.
    const entry = entries.find((item) => item.videoId === video.id && item.profile === profile);
    if (entry?.status === 'done') {
      conversionQueue.remove(video.id, profile);
    }
  }

  console.log(`Deleted converted file ${profile}/${relativePath} (source kept)`);
};
