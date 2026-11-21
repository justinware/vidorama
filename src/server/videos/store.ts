import { EventEmitter } from 'node:events';

import type { ProfileId } from '../../shared/profiles';
import type { ConversionProgress, LibrarySnapshot, OutputState, Video } from '../../shared/video';

interface StoreEvents {
  change: [snapshot: LibrarySnapshot];
  progress: [progress: ConversionProgress[]];
}

const progressKey = (videoId: string, profile: ProfileId) => `${videoId}:${profile}`;

// In-memory source of truth for every video the server knows about. Anything that mutates it
// (the folder watcher, the conversion queue) goes through here.
//
// Two broadcasts: `change` carries the full library snapshot on any structural change (which
// keeps client reconnects trivially correct), and `progress` carries just the running
// conversions' progress, which ticks every second and would be wasteful to send as snapshots.
export class VideoStore {
  readonly events = new EventEmitter<StoreEvents>();
  readonly mediaDir: string;
  readonly #videos = new Map<string, Video>();
  readonly #progress = new Map<string, ConversionProgress>();
  #available = false;
  #batchDepth = 0;
  #dirty = false;

  constructor(mediaDir: string) {
    this.mediaDir = mediaDir;
  }

  snapshot(): LibrarySnapshot {
    return {
      mediaDir: this.mediaDir,
      available: this.#available,
      videos: [...this.#videos.values()]
    };
  }

  progress(): ConversionProgress[] {
    return [...this.#progress.values()];
  }

  get(id: string): Video | undefined {
    return this.#videos.get(id);
  }

  ids(): string[] {
    return [...this.#videos.keys()];
  }

  setAvailable(available: boolean) {
    if (this.#available !== available) {
      this.#available = available;
      this.#changed();
    }
  }

  upsert(video: Video) {
    this.#videos.set(video.id, video);
    this.#changed();
  }

  update(id: string, patch: Partial<Omit<Video, 'id' | 'outputs'>>) {
    const existing = this.#videos.get(id);
    if (!existing) {
      return;
    }
    this.#videos.set(id, { ...existing, ...patch });
    this.#changed();
  }

  // Sets (or with `null`, clears) one profile's output state for a video.
  setOutput(id: string, profile: ProfileId, state: OutputState | null) {
    const existing = this.#videos.get(id);
    if (!existing) {
      return;
    }
    const outputs = { ...existing.outputs };
    if (state) {
      outputs[profile] = state;
    } else {
      delete outputs[profile];
    }
    this.#videos.set(id, { ...existing, outputs });
    this.#changed();
  }

  remove(id: string) {
    if (this.#videos.delete(id)) {
      this.#changed();
    }
  }

  setProgress(progress: ConversionProgress) {
    this.#progress.set(progressKey(progress.videoId, progress.profile), progress);
    this.events.emit('progress', this.progress());
  }

  clearProgress(videoId: string, profile: ProfileId) {
    if (this.#progress.delete(progressKey(videoId, profile))) {
      this.events.emit('progress', this.progress());
    }
  }

  // Groups several mutations into a single broadcast, e.g. one scan finding many files.
  batch(mutate: () => void) {
    this.#batchDepth++;
    try {
      mutate();
    } finally {
      this.#batchDepth--;
      if (this.#batchDepth === 0 && this.#dirty) {
        this.#emit();
      }
    }
  }

  #changed() {
    if (this.#batchDepth > 0) {
      this.#dirty = true;
      return;
    }
    this.#emit();
  }

  #emit() {
    this.#dirty = false;
    this.events.emit('change', this.snapshot());
  }
}
