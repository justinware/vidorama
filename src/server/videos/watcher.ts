import { type FSWatcher, watch } from 'node:fs';

import type { Video } from '../../shared/video';
import { type FileInfo, isReadableDirectory, scanVideoFiles } from './scan';
import type { VideoStore } from './store';

// Coalesces bursts of watch events (a copy in progress fires constantly) into one rescan.
const EVENT_DEBOUNCE_MS = 1_000;

export interface WatcherOptions {
  mediaDir: string;
  scanIntervalMs: number;
  stableMs: number;
}

export const videoIdFor = (relativePath: string): string => Bun.hash(relativePath).toString(36);

const libraryOf = (relativePath: string): string => {
  const slash = relativePath.indexOf('/');
  return slash === -1 ? '' : relativePath.slice(0, slash);
};

const toVideo = (file: FileInfo): Video => ({
  id: videoIdFor(file.relativePath),
  name: file.name,
  relativePath: file.relativePath,
  library: libraryOf(file.relativePath),
  sizeBytes: file.sizeBytes,
  addedAt: Math.round(file.ctimeMs)
});

// Keeps the store in sync with the media folder.
//
// Change detection is belt and braces: `fs.watch` gives near-instant updates, and a periodic full
// rescan catches anything it misses (watch events can be unreliable on network shares and some
// Docker mounts). Each pass simply diffs the folder against the store, so a missed or duplicated
// event never leaves things inconsistent.
//
// A file only appears once it's stable: unmodified for `stableMs`, and the same size as when last
// seen. A rename within one disk is atomic and keeps the old modified time, so it shows up at once;
// a copy across disks keeps touching the file until it's done, so it waits.
export class MediaWatcher {
  readonly #store: VideoStore;
  readonly #options: WatcherOptions;
  // Files seen but not yet stable, by relative path: their size when last scanned.
  readonly #pending = new Map<string, number>();
  #fsWatcher: FSWatcher | null = null;
  #interval: ReturnType<typeof setInterval> | null = null;
  #debounce: ReturnType<typeof setTimeout> | null = null;
  #recheck: ReturnType<typeof setTimeout> | null = null;
  #scanning = false;
  #rescanQueued = false;
  // Null before the first scan, so a folder missing at startup is still reported.
  #wasAvailable: boolean | null = null;

  constructor(store: VideoStore, options: WatcherOptions) {
    this.#store = store;
    this.#options = options;
  }

  async start() {
    this.#interval = setInterval(() => this.#scan(), this.#options.scanIntervalMs);
    await this.#scan();
  }

  stop() {
    for (const timer of [this.#debounce, this.#recheck]) {
      if (timer) {
        clearTimeout(timer);
      }
    }
    if (this.#interval) {
      clearInterval(this.#interval);
    }
    this.#closeFsWatcher();
  }

  #requestScan() {
    if (this.#debounce) {
      clearTimeout(this.#debounce);
    }
    this.#debounce = setTimeout(() => {
      this.#debounce = null;
      this.#scan();
    }, EVENT_DEBOUNCE_MS);
  }

  async #scan() {
    // Never run two passes at once; if asked mid-pass, run once more afterwards.
    if (this.#scanning) {
      this.#rescanQueued = true;
      return;
    }
    this.#scanning = true;
    try {
      await this.#scanOnce();
    } catch (error) {
      console.error('Media scan failed:', error);
    } finally {
      this.#scanning = false;
      if (this.#rescanQueued) {
        this.#rescanQueued = false;
        this.#scan();
      }
    }
  }

  async #scanOnce() {
    const { mediaDir, stableMs } = this.#options;

    if (!(await isReadableDirectory(mediaDir))) {
      if (this.#wasAvailable !== false) {
        console.warn(`Media folder unavailable: ${mediaDir}`);
      }
      this.#wasAvailable = false;
      this.#closeFsWatcher();
      this.#pending.clear();
      this.#store.batch(() => {
        this.#store.setAvailable(false);
        for (const id of this.#store.ids()) {
          this.#store.remove(id);
        }
      });
      return;
    }

    if (this.#wasAvailable === false) {
      console.log(`Media folder available again: ${mediaDir}`);
    }
    this.#wasAvailable = true;
    this.#ensureFsWatcher();
    const files = await scanVideoFiles(mediaDir);
    const now = Date.now();
    const present = new Set<string>();

    this.#store.batch(() => {
      this.#store.setAvailable(true);

      for (const file of files) {
        const id = videoIdFor(file.relativePath);
        present.add(id);

        const known = this.#store.get(id);
        if (known) {
          // Already listed; keep the size current (e.g. a file replaced with a better copy).
          if (known.sizeBytes !== file.sizeBytes) {
            this.#store.update(id, { sizeBytes: file.sizeBytes });
          }
          continue;
        }

        const lastSize = this.#pending.get(file.relativePath);
        const quiet = now - file.mtimeMs >= stableMs;
        const sizeSettled = lastSize === undefined || lastSize === file.sizeBytes;
        if (quiet && sizeSettled) {
          this.#pending.delete(file.relativePath);
          this.#store.upsert(toVideo(file));
        } else {
          this.#pending.set(file.relativePath, file.sizeBytes);
        }
      }

      for (const id of this.#store.ids()) {
        if (!present.has(id)) {
          this.#store.remove(id);
        }
      }
    });

    // Forget pending files that vanished (e.g. a cancelled copy).
    const pendingStillThere = new Set(files.map((file) => file.relativePath));
    for (const relativePath of this.#pending.keys()) {
      if (!pendingStillThere.has(relativePath)) {
        this.#pending.delete(relativePath);
      }
    }

    // Once a copy finishes no more events arrive, so come back to promote what's still pending.
    if (this.#pending.size > 0 && !this.#recheck) {
      this.#recheck = setTimeout(() => {
        this.#recheck = null;
        this.#scan();
      }, stableMs);
    }
  }

  #ensureFsWatcher() {
    if (this.#fsWatcher) {
      return;
    }
    try {
      this.#fsWatcher = watch(this.#options.mediaDir, { recursive: true }, () =>
        this.#requestScan()
      );
      this.#fsWatcher.on('error', (error) => {
        console.warn('Media folder watch failed; relying on periodic rescans:', error);
        this.#closeFsWatcher();
      });
    } catch (error) {
      console.warn('Could not watch media folder; relying on periodic rescans:', error);
    }
  }

  #closeFsWatcher() {
    this.#fsWatcher?.close();
    this.#fsWatcher = null;
  }
}
