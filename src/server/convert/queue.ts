import { stat } from 'node:fs/promises';
import { join } from 'node:path';

import type { ProfileId } from '../../shared/profiles';
import type { VideoStore } from '../videos/store';
import {
  ConversionCancelled,
  type ConvertOptions,
  type ConvertResult,
  convertVideo,
  EncodeFailed,
  type FfmpegCapabilities,
  type VideoEncoder
} from './ffmpeg';
import { outputPathFor, removeLeftoverPartials } from './outputs';

export interface QueueOptions {
  outputDir: string;
  maxConcurrent: number;
  preset: string;
}

interface Job {
  videoId: string;
  profile: ProfileId;
  controller: AbortController;
}

export class QueueError extends Error {}

const jobKey = (videoId: string, profile: ProfileId) => `${videoId}:${profile}`;

// First-in, first-out conversion queue with a cap on simultaneous ffmpeg processes, so a batch of
// requests can't swamp the download server. Queue state lives in memory: a restart forgets
// waiting jobs and drops half-written files, while finished outputs are rediscovered from disk.
export class ConversionQueue {
  readonly #store: VideoStore;
  readonly #options: QueueOptions;
  readonly #waiting: Job[] = [];
  readonly #running = new Map<string, Job>();
  #capabilities: FfmpegCapabilities = { version: null, canBurnTextSubtitles: false };
  #encoder: VideoEncoder;

  constructor(store: VideoStore, options: QueueOptions) {
    this.#store = store;
    this.#options = options;
    this.#encoder = { kind: 'x264', preset: options.preset };
    // A video that leaves the media folder takes its pending/running conversions with it.
    store.events.on('change', ({ videos }) => {
      const present = new Set(videos.map((video) => video.id));
      for (const job of [...this.#waiting, ...this.#running.values()]) {
        if (!present.has(job.videoId)) {
          this.cancel(job.videoId, job.profile);
        }
      }
    });
  }

  // `encoder` is what startup found usable: VA-API if requested and working, otherwise x264.
  async start(capabilities: FfmpegCapabilities, encoder: VideoEncoder) {
    this.#capabilities = capabilities;
    this.#encoder = encoder;
    const removed = await removeLeftoverPartials(this.#options.outputDir);
    if (removed > 0) {
      console.log(`Removed ${removed} unfinished conversion file(s) from a previous run`);
    }
  }

  // Queues a conversion; also how a failed one is retried.
  enqueue(videoId: string, profile: ProfileId) {
    const video = this.#store.get(videoId);
    if (!video) {
      throw new QueueError('That video is no longer in the library');
    }
    if (!this.#capabilities.version) {
      throw new QueueError('ffmpeg is not installed on the server');
    }
    const status = video.outputs[profile]?.status;
    if (status === 'queued' || status === 'converting') {
      return;
    }
    if (status === 'done') {
      throw new QueueError('Already converted');
    }

    this.#waiting.push({ videoId, profile, controller: new AbortController() });
    this.#store.setOutput(videoId, profile, { status: 'queued' });
    this.#pump();
  }

  // Cancels a waiting or running conversion; the video goes back to not converted.
  cancel(videoId: string, profile: ProfileId) {
    const key = jobKey(videoId, profile);
    const waitingIndex = this.#waiting.findIndex((job) => jobKey(job.videoId, job.profile) === key);
    if (waitingIndex !== -1) {
      this.#waiting.splice(waitingIndex, 1);
      this.#store.setOutput(videoId, profile, null);
      return;
    }
    // The running job's own cleanup resets its state once ffmpeg has exited.
    this.#running.get(key)?.controller.abort();
  }

  #pump() {
    while (this.#running.size < this.#options.maxConcurrent && this.#waiting.length > 0) {
      const job = this.#waiting.shift()!;
      this.#running.set(jobKey(job.videoId, job.profile), job);
      this.#run(job).finally(() => {
        this.#running.delete(jobKey(job.videoId, job.profile));
        this.#pump();
      });
    }
  }

  // Converts with the configured encoder; if a GPU encode fails part-way (e.g. a source format the
  // old driver chokes on), starts again in software rather than failing the job, and says so.
  async #convertWithFallback(options: ConvertOptions): Promise<ConvertResult> {
    try {
      return await convertVideo(options);
    } catch (error) {
      if (!(error instanceof EncodeFailed) || options.encoder.kind !== 'vaapi') {
        throw error;
      }
      console.warn(`  Hardware encoding failed (${error.message}); retrying with x264`);
      options.onProgress(0, null);
      const result = await convertVideo({
        ...options,
        encoder: { kind: 'x264', preset: this.#options.preset }
      });
      const fallback = `Converted in software: hardware encoding failed (${error.message})`;
      return { warning: result.warning ? `${fallback}. ${result.warning}` : fallback };
    }
  }

  async #run({ videoId, profile, controller }: Job) {
    const video = this.#store.get(videoId);
    if (!video) {
      return;
    }
    const input = join(this.#store.mediaDir, video.relativePath);
    const output = outputPathFor(this.#options.outputDir, profile, video.relativePath);
    const startedAt = Date.now();

    this.#store.setOutput(videoId, profile, { status: 'converting' });
    this.#store.setProgress({ videoId, profile, fraction: 0, etaSeconds: null });
    console.log(`Converting ${video.relativePath} → ${profile} with ${this.#encoder.kind}`);

    try {
      const { warning } = await this.#convertWithFallback({
        input,
        output,
        profile,
        encoder: this.#encoder,
        capabilities: this.#capabilities,
        signal: controller.signal,
        onProgress: (fraction, etaSeconds) =>
          this.#store.setProgress({ videoId, profile, fraction, etaSeconds })
      });
      const { size } = await stat(output);
      this.#store.setOutput(videoId, profile, {
        status: 'done',
        sizeBytes: size,
        ...(warning ? { warning } : {})
      });
      const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);
      console.log(`Converted ${video.relativePath} → ${profile} in ${minutes} min`);
      if (warning) {
        console.warn(`  ${warning}`);
      }
    } catch (error) {
      if (error instanceof ConversionCancelled) {
        this.#store.setOutput(videoId, profile, null);
        console.log(`Cancelled ${video.relativePath} → ${profile}`);
      } else {
        const message = error instanceof Error ? error.message : String(error);
        this.#store.setOutput(videoId, profile, { status: 'failed', error: message });
        console.error(`Failed ${video.relativePath} → ${profile}: ${message}`);
      }
    } finally {
      this.#store.clearProgress(videoId, profile);
    }
  }
}
