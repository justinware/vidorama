import { config } from '../config';
import { VideoStore } from './store';
import { MediaWatcher } from './watcher';

export const videoStore = new VideoStore(config.mediaDir);

export const mediaWatcher = new MediaWatcher(videoStore, {
  mediaDir: config.mediaDir,
  scanIntervalMs: config.scanIntervalMs,
  stableMs: config.stableMs
});
