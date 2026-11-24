// The conversion queue as the client sees it: every request, in order, from waiting through to
// done or failed, much like HandBrake's queue window. Finished entries stay listed until cleared.

import type { ProfileId } from './profiles';

export type QueueEntryStatus = 'waiting' | 'converting' | 'done' | 'failed';

export interface QueueEntry {
  videoId: string;
  profile: ProfileId;
  // Copied from the video when queued, so finished entries still read well if it's gone since.
  name: string;
  relativePath: string;
  status: QueueEntryStatus;
  // Source duration (from ffprobe when queued), for estimating time left. Null if unknown.
  durationSeconds: number | null;
  // Done: output size, and how long the conversion took.
  sizeBytes?: number;
  elapsedSeconds?: number;
  // Done: anything worth knowing (e.g. hardware encoding failed, so it was done in software).
  warning?: string;
  // Failed: why.
  error?: string;
}

export interface QueueSnapshot {
  // Paused: the running conversion is suspended and nothing new starts until resumed.
  paused: boolean;
  entries: QueueEntry[];
  // Average conversion speed (× real time) of recent jobs per profile, for estimating how long
  // waiting entries will take before they've started.
  speeds: Partial<Record<ProfileId, number>>;
}

export const queueKey = (videoId: string, profile: ProfileId) => `${videoId}:${profile}`;
