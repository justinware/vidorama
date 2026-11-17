import { EventEmitter } from 'node:events';

import type { Video } from '../../shared/video';

interface StoreEvents {
  change: [videos: Video[]];
}

// In-memory source of truth for every video the server knows about. Anything that mutates it
// (the folder watcher, the converter) goes through here, and every change is broadcast as a full
// snapshot — the list stays small, and snapshots make client reconnects trivially correct.
export class VideoStore {
  readonly events = new EventEmitter<StoreEvents>();
  readonly #videos = new Map<string, Video>();

  list(): Video[] {
    return [...this.#videos.values()];
  }

  upsert(video: Video) {
    this.#videos.set(video.id, video);
    this.#emit();
  }

  update(id: string, patch: Partial<Omit<Video, 'id'>>) {
    const existing = this.#videos.get(id);
    if (!existing) {
      return;
    }
    this.#videos.set(id, { ...existing, ...patch });
    this.#emit();
  }

  remove(id: string) {
    if (this.#videos.delete(id)) {
      this.#emit();
    }
  }

  #emit() {
    this.events.emit('change', this.list());
  }
}

export const videoStore = new VideoStore();

// Phase 1 placeholder rows so the table has something to render. Replaced by the downloads-folder
// watcher in phase 2.
const now = Date.now();
const MOCK_VIDEOS: Video[] = [
  {
    id: 'mock-1',
    name: 'Big.Buck.Bunny.2008.1080p.mkv',
    sizeBytes: 2_684_354_560,
    addedAt: now - 60 * 60_000,
    status: 'done',
    progress: 100
  },
  {
    id: 'mock-2',
    name: 'Sintel.2010.1080p.mkv',
    sizeBytes: 1_288_490_189,
    addedAt: now - 20 * 60_000,
    status: 'converting',
    progress: 42
  },
  {
    id: 'mock-3',
    name: 'Tears.of.Steel.2012.2160p.mkv',
    sizeBytes: 6_442_450_944,
    addedAt: now - 5 * 60_000,
    status: 'queued',
    progress: 0
  }
];

for (const video of MOCK_VIDEOS) {
  videoStore.upsert(video);
}
