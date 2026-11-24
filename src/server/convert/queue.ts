import { EventEmitter } from 'node:events';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Subprocess } from 'bun';

import type { ProfileId } from '../../shared/profiles';
import { type QueueEntry, type QueueSnapshot, queueKey } from '../../shared/queue';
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
import { probeVideo } from './probe';
import { ENCODER_PROFILES } from './profiles';

export interface QueueOptions {
  outputDir: string;
  maxConcurrent: number;
  preset: string;
}

export interface QueueRequest {
  videoId: string;
  profile: ProfileId;
}

export class QueueError extends Error {}

interface QueueEvents {
  change: [snapshot: QueueSnapshot];
}

// A queue entry plus the live handles of a running conversion.
interface Entry extends QueueEntry {
  controller?: AbortController;
  process?: Subprocess;
  startedAt?: number;
  // Time spent paused while converting, left out of the speed measurement.
  pausedMs?: number;
}

interface SavedQueue {
  paused: boolean;
  entries: QueueEntry[];
  speeds: QueueSnapshot['speeds'];
}

// Lives in the output folder, so it shares that folder's persistence (e.g. a Docker volume).
const QUEUE_FILE = '.vidorama-queue.json';
const PROBE_TIMEOUT_MS = 30_000;

const isActive = (entry: Entry) => entry.status === 'waiting' || entry.status === 'converting';

const entryKey = (entry: QueueEntry) => queueKey(entry.videoId, entry.profile);

const toQueueEntry = ({ controller, process, startedAt, pausedMs, ...entry }: Entry): QueueEntry =>
  entry;

// The conversion queue: an ordered list of requests worked through first-in first-out, a few at a
// time (MAX_CONCURRENT_CONVERSIONS), like HandBrake's queue. It can be paused, which suspends the
// running ffmpeg rather than abandoning it. Finished entries stay listed until cleared.
//
// The queue is saved to OUTPUT_DIR on every change, so an overnight batch survives a restart:
// waiting entries carry on, and one that was mid-conversion starts again from the beginning.
// The per-row output states in the video store are kept in step with it.
export class ConversionQueue {
  readonly events = new EventEmitter<QueueEvents>();
  readonly #store: VideoStore;
  readonly #options: QueueOptions;
  #entries: Entry[] = [];
  #paused = false;
  #pausedAt = 0;
  #speeds: QueueSnapshot['speeds'] = {};
  #capabilities: FfmpegCapabilities = { version: null, canBurnTextSubtitles: false };
  // The best encoder available: VA-API if requested and working, otherwise x264.
  #bestEncoder: VideoEncoder;
  // Saves run one after another, so an older snapshot can never overwrite a newer one.
  #saving: Promise<void> = Promise.resolve();

  constructor(store: VideoStore, options: QueueOptions) {
    this.#store = store;
    this.#options = options;
    this.#bestEncoder = this.#software();
    // A video that leaves the media folder takes its waiting/running conversions with it.
    store.events.on('change', ({ videos }) => {
      const present = new Set(videos.map((video) => video.id));
      for (const entry of this.#entries.filter(isActive)) {
        if (!present.has(entry.videoId)) {
          this.remove(entry.videoId, entry.profile);
        }
      }
    });
  }

  snapshot(): QueueSnapshot {
    return {
      paused: this.#paused,
      entries: this.#entries.map(toQueueEntry),
      speeds: { ...this.#speeds }
    };
  }

  // `encoder` is what startup found usable: VA-API if requested and working, otherwise x264.
  async start(capabilities: FfmpegCapabilities, encoder: VideoEncoder) {
    this.#capabilities = capabilities;
    this.#bestEncoder = encoder;
    const removed = await removeLeftoverPartials(this.#options.outputDir);
    if (removed > 0) {
      console.log(`Removed ${removed} unfinished conversion file(s) from a previous run`);
    }
  }

  // Reloads the queue saved by a previous run. Call once the library has been scanned, so entries
  // can be matched to videos; any whose video has gone are dropped.
  async restore() {
    let saved: SavedQueue;
    try {
      saved = JSON.parse(await readFile(this.#queueFile, 'utf8')) as SavedQueue;
    } catch {
      return;
    }

    this.#paused = saved.paused;
    this.#pausedAt = Date.now();
    this.#speeds = saved.speeds ?? {};
    let resumed = 0;
    for (const entry of saved.entries) {
      if (entry.status === 'done' || entry.status === 'failed') {
        this.#entries.push(entry);
        continue;
      }
      const video = this.#store.get(entry.videoId);
      if (!video || video.outputs[entry.profile]?.status === 'done') {
        continue;
      }
      this.#entries.push({ ...entry, status: 'waiting' });
      this.#store.setOutput(entry.videoId, entry.profile, { status: 'queued' });
      resumed++;
    }

    if (resumed > 0) {
      const note = this.#paused ? ' (paused)' : '';
      console.log(`Restored ${resumed} queued conversion(s) from the last run${note}`);
    }
    this.#changed();
  }

  // Adds conversions to the end of the queue, in the order given. Requests that make no sense any
  // more (video gone, already converted, already queued) are skipped, which keeps batch adds
  // simple; failed ones are retried. Returns how many were added.
  async add(requests: QueueRequest[]): Promise<number> {
    if (!this.#capabilities.version) {
      throw new QueueError('ffmpeg is not installed on the server');
    }

    const canAdd = ({ videoId, profile }: QueueRequest) => {
      const video = this.#store.get(videoId);
      return (
        video !== undefined &&
        video.outputs[profile]?.status !== 'done' &&
        !this.#isQueued(videoId, profile)
      );
    };
    const unique = new Map(
      requests.map((request) => [queueKey(request.videoId, request.profile), request])
    );
    const candidates = [...unique.values()].filter(canAdd);

    // Durations for the time-left estimate. ffprobe is quick, but run them side by side anyway.
    const durations = await Promise.all(
      candidates.map(({ videoId }) => this.#probeDuration(videoId))
    );

    let added = 0;
    candidates.forEach((request, index) => {
      // Things may have moved on while probing.
      if (!canAdd(request)) {
        return;
      }
      const video = this.#store.get(request.videoId)!;
      const key = queueKey(request.videoId, request.profile);
      // A retry replaces the failed entry rather than listing the video twice.
      this.#entries = this.#entries.filter((entry) => entryKey(entry) !== key);
      this.#entries.push({
        videoId: request.videoId,
        profile: request.profile,
        name: video.name,
        relativePath: video.relativePath,
        status: 'waiting',
        durationSeconds: durations[index] ?? null
      });
      this.#store.setOutput(request.videoId, request.profile, { status: 'queued' });
      added++;
    });

    if (added > 0) {
      this.#changed();
    }
    return added;
  }

  // Takes an entry off the queue: a waiting one goes back to not converted, a running one is
  // stopped (and its partial file deleted), and a finished one is just removed from the list.
  remove(videoId: string, profile: ProfileId) {
    const key = queueKey(videoId, profile);
    const entry = this.#entries.find((candidate) => entryKey(candidate) === key);
    if (!entry) {
      return;
    }
    if (entry.status === 'converting') {
      // A suspended process only acts on the stop signal once it's running again. The run's own
      // cleanup removes the entry once ffmpeg has exited.
      entry.process?.kill('SIGCONT');
      entry.controller?.abort();
      return;
    }
    this.#entries = this.#entries.filter((candidate) => candidate !== entry);
    if (entry.status === 'waiting') {
      this.#store.setOutput(videoId, profile, null);
    }
    this.#changed();
  }

  clearFinished() {
    const before = this.#entries.length;
    this.#entries = this.#entries.filter(isActive);
    if (this.#entries.length !== before) {
      this.#changed();
    }
  }

  // Suspends running conversions (freeing the CPU/GPU) and holds the rest of the queue.
  pause() {
    if (this.#paused) {
      return;
    }
    this.#paused = true;
    this.#pausedAt = Date.now();
    for (const entry of this.#entries) {
      entry.process?.kill('SIGSTOP');
    }
    console.log('Queue paused');
    this.#changed();
  }

  resume() {
    if (!this.#paused) {
      return;
    }
    this.#paused = false;
    const pausedFor = Date.now() - this.#pausedAt;
    for (const entry of this.#entries) {
      if (entry.process) {
        entry.pausedMs = (entry.pausedMs ?? 0) + pausedFor;
        entry.process.kill('SIGCONT');
      }
    }
    console.log('Queue resumed');
    this.#changed();
  }

  // On shutdown: kills running ffmpeg processes outright (SIGKILL works even on suspended ones,
  // which would otherwise be left behind stopped). The saved queue still lists them as converting,
  // so the next start queues them again.
  stop() {
    for (const entry of this.#entries) {
      entry.process?.kill('SIGKILL');
    }
  }

  get #queueFile() {
    return join(this.#options.outputDir, QUEUE_FILE);
  }

  #isQueued(videoId: string, profile: ProfileId): boolean {
    const key = queueKey(videoId, profile);
    return this.#entries.some((entry) => isActive(entry) && entryKey(entry) === key);
  }

  async #probeDuration(videoId: string): Promise<number | null> {
    const video = this.#store.get(videoId);
    if (!video) {
      return null;
    }
    try {
      const probe = await probeVideo(
        join(this.#store.mediaDir, video.relativePath),
        AbortSignal.timeout(PROBE_TIMEOUT_MS)
      );
      return probe.durationSeconds;
    } catch {
      // Unreadable sources still queue; the conversion itself reports the problem.
      return null;
    }
  }

  // Broadcasts, saves, and starts whatever can start now.
  #changed() {
    this.events.emit('change', this.snapshot());
    this.#save();
    this.#pump();
  }

  #save() {
    const saved: SavedQueue = {
      paused: this.#paused,
      entries: this.#entries.map(toQueueEntry),
      speeds: { ...this.#speeds }
    };
    this.#saving = this.#saving.then(async () => {
      try {
        await mkdir(this.#options.outputDir, { recursive: true });
        const temp = `${this.#queueFile}.tmp`;
        await writeFile(temp, JSON.stringify(saved, null, 2));
        await rename(temp, this.#queueFile);
      } catch (error) {
        console.error('Could not save the queue:', error);
      }
    });
  }

  #pump() {
    if (this.#paused) {
      return;
    }
    let running = this.#entries.filter((entry) => entry.status === 'converting').length;
    for (const entry of this.#entries) {
      if (running >= this.#options.maxConcurrent) {
        break;
      }
      if (entry.status === 'waiting') {
        running++;
        void this.#run(entry);
      }
    }
  }

  #software(): VideoEncoder {
    return { kind: 'x264', preset: this.#options.preset };
  }

  // Profiles that favour small files over speed always use x264, which is far more efficient per
  // byte than the GPU encoder.
  #encoderFor(profile: ProfileId): VideoEncoder {
    return ENCODER_PROFILES[profile].useHardware ? this.#bestEncoder : this.#software();
  }

  // Converts with the given encoder; if a GPU encode fails part-way (e.g. a source format the
  // old driver chokes on), starts again in software rather than failing the job, and says so.
  async #convertWithFallback(options: ConvertOptions): Promise<ConvertResult> {
    try {
      return await convertVideo(options);
    } catch (error) {
      if (!(error instanceof EncodeFailed) || options.encoder.kind !== 'vaapi') {
        throw error;
      }
      console.warn(`  Hardware encoding failed (${error.message}); retrying with x264`);
      options.onProgress(0, null, null);
      const result = await convertVideo({ ...options, encoder: this.#software() });
      const fallback = `Converted in software: hardware encoding failed (${error.message})`;
      return { warning: result.warning ? `${fallback}. ${result.warning}` : fallback };
    }
  }

  async #run(entry: Entry) {
    const { videoId, profile } = entry;
    const video = this.#store.get(videoId);
    if (!video) {
      this.#entries = this.#entries.filter((candidate) => candidate !== entry);
      this.#changed();
      return;
    }

    const input = join(this.#store.mediaDir, video.relativePath);
    const output = outputPathFor(this.#options.outputDir, profile, video.relativePath);
    const encoder = this.#encoderFor(profile);
    const startedAt = Date.now();
    Object.assign(entry, {
      status: 'converting',
      controller: new AbortController(),
      startedAt,
      pausedMs: 0
    });
    this.#store.setOutput(videoId, profile, { status: 'converting' });
    this.#store.setProgress({ videoId, profile, fraction: 0, etaSeconds: null, speed: null });
    this.events.emit('change', this.snapshot());
    this.#save();
    console.log(`Converting ${video.relativePath} → ${profile} with ${encoder.kind}`);

    try {
      const { warning } = await this.#convertWithFallback({
        input,
        output,
        profile,
        encoder,
        capabilities: this.#capabilities,
        signal: entry.controller!.signal,
        onSpawn: (process) => {
          entry.process = process;
          // Paused while this job was still starting up (probing, or falling back).
          if (this.#paused) {
            process.kill('SIGSTOP');
          }
        },
        onProgress: (fraction, etaSeconds, speed) =>
          this.#store.setProgress({ videoId, profile, fraction, etaSeconds, speed })
      });

      const { size } = await stat(output);
      const elapsedSeconds = (Date.now() - startedAt - (entry.pausedMs ?? 0)) / 1000;
      Object.assign(entry, {
        status: 'done',
        sizeBytes: size,
        elapsedSeconds: Math.round(elapsedSeconds),
        ...(warning ? { warning } : {})
      });
      if (entry.durationSeconds && elapsedSeconds > 0) {
        this.#speeds[profile] = entry.durationSeconds / elapsedSeconds;
      }
      this.#store.setOutput(videoId, profile, {
        status: 'done',
        sizeBytes: size,
        ...(warning ? { warning } : {})
      });
      console.log(
        `Converted ${video.relativePath} → ${profile} in ${(elapsedSeconds / 60).toFixed(1)} min`
      );
      if (warning) {
        console.warn(`  ${warning}`);
      }
    } catch (error) {
      if (error instanceof ConversionCancelled) {
        this.#entries = this.#entries.filter((candidate) => candidate !== entry);
        this.#store.setOutput(videoId, profile, null);
        console.log(`Cancelled ${video.relativePath} → ${profile}`);
      } else {
        const message = error instanceof Error ? error.message : String(error);
        Object.assign(entry, { status: 'failed', error: message });
        this.#store.setOutput(videoId, profile, { status: 'failed', error: message });
        console.error(`Failed ${video.relativePath} → ${profile}: ${message}`);
      }
    } finally {
      delete entry.controller;
      delete entry.process;
      this.#store.clearProgress(videoId, profile);
      this.#changed();
    }
  }
}
