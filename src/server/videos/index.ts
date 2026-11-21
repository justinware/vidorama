import { config } from '../config';
import { ConversionQueue } from '../convert/queue';
import { VideoStore } from './store';
import { MediaWatcher } from './watcher';

export const videoStore = new VideoStore(config.mediaDir);

export const mediaWatcher = new MediaWatcher(videoStore, {
  mediaDir: config.mediaDir,
  outputDir: config.outputDir,
  scanIntervalMs: config.scanIntervalMs,
  stableMs: config.stableMs
});

export const conversionQueue = new ConversionQueue(videoStore, {
  outputDir: config.outputDir,
  maxConcurrent: config.maxConcurrentConversions,
  preset: config.x264Preset
});
