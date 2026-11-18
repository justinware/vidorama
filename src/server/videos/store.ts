import { EventEmitter } from 'node:events';

import type { LibrarySnapshot, Video } from '../../shared/video';

interface StoreEvents {
  change: [snapshot: LibrarySnapshot];
}

// In-memory source of truth for every video the server knows about. Anything that mutates it
// (the folder watcher now, the converter later) goes through here, and every change is broadcast
// as a full snapshot, which keeps client reconnects trivially correct.
export class VideoStore {
  readonly events = new EventEmitter<StoreEvents>();
  readonly #videos = new Map<string, Video>();
  #available = false;
  #batchDepth = 0;
  #dirty = false;

  readonly mediaDir: string;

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

  update(id: string, patch: Partial<Omit<Video, 'id'>>) {
    const existing = this.#videos.get(id);
    if (!existing) {
      return;
    }
    this.#videos.set(id, { ...existing, ...patch });
    this.#changed();
  }

  remove(id: string) {
    if (this.#videos.delete(id)) {
      this.#changed();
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
