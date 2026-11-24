// The models shared by server and client. The server owns the library; the client only renders it.

import type { ProfileId } from './profiles';

// Where one video stands for one output profile. No entry for a profile means it hasn't been
// asked for (or a cancelled request went back to idle).
export type OutputState =
  | { status: 'queued' }
  | { status: 'converting' }
  // `warning` notes anything that didn't go to plan but didn't stop the conversion, e.g. forced
  // subtitles that couldn't be burned in.
  | { status: 'done'; sizeBytes: number; warning?: string }
  | { status: 'failed'; error: string };

export interface Video {
  // Stable identifier derived from the relative path, so it survives server restarts.
  id: string;
  // File name as it appears on disk, e.g. `Some.Film.2024.mkv`.
  name: string;
  // Path relative to the media folder, e.g. `movies/Some Film (2024)/Some.Film.2024.mkv`.
  relativePath: string;
  // Top-level folder under the media folder (`movies`, `tv`, …); empty for files at the root.
  library: string;
  sizeBytes: number;
  // Epoch millis of when the file arrived in the media folder. Plain numbers keep the SSE payload
  // JSON-safe without a transformer.
  addedAt: number;
  outputs: Partial<Record<ProfileId, OutputState>>;
}

export interface LibrarySnapshot {
  // Absolute path being watched, shown in the UI so a misconfigured MEDIA_DIR is obvious.
  mediaDir: string;
  // False while the media folder is missing or unreadable (e.g. a drive not mounted yet).
  available: boolean;
  videos: Video[];
}

// Live progress of a running conversion. Streamed separately from the library snapshot so that a
// large library isn't re-sent every second while something converts.
export interface ConversionProgress {
  videoId: string;
  profile: ProfileId;
  // 0–1.
  fraction: number;
  // Null until ffmpeg has reported a speed.
  etaSeconds: number | null;
  // Encoding speed as a multiple of real time (2 = twice as fast as playback). Null until known.
  speed: number | null;
}
