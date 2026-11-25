import { type QueueEntry, type QueueSnapshot, queueKey } from '../../shared/queue';
import { formatEta } from '../videos/format';
import type { ProgressByKey } from '../videos/useConversionProgress';

export const isActive = (entry: QueueEntry) =>
  entry.status === 'waiting' || entry.status === 'converting';

export interface QueueSummary {
  text: string;
  // 0–100 across the whole queue, counting the running entry's own progress.
  percent: number;
  active: number;
  finished: number;
}

// Speed to expect for a profile: the running job's live speed if there is one, otherwise the
// speed of the last job for that profile.
export const speedFor = (queue: QueueSnapshot, progress: ProgressByKey, entry: QueueEntry) => {
  const running = queue.entries.find(
    (candidate) => candidate.status === 'converting' && candidate.profile === entry.profile
  );
  const live = running && progress.get(queueKey(running.videoId, running.profile))?.speed;
  return live ?? queue.speeds[entry.profile] ?? null;
};

// Time left for the whole queue, or null when any part of it can't be estimated yet.
const estimateSecondsLeft = (queue: QueueSnapshot, progress: ProgressByKey): number | null => {
  let total = 0;
  for (const entry of queue.entries.filter(isActive)) {
    if (entry.status === 'converting') {
      const eta = progress.get(queueKey(entry.videoId, entry.profile))?.etaSeconds;
      if (eta == null) {
        return null;
      }
      total += eta;
      continue;
    }
    const speed = speedFor(queue, progress, entry);
    if (!entry.durationSeconds || !speed) {
      return null;
    }
    total += entry.durationSeconds / speed;
  }
  return total;
};

export const summariseQueue = (queue: QueueSnapshot, progress: ProgressByKey): QueueSummary => {
  const { entries, paused } = queue;
  const done = entries.filter((entry) => entry.status === 'done').length;
  const failed = entries.filter((entry) => entry.status === 'failed').length;
  const finished = done + failed;
  const active = entries.length - finished;
  const runningFraction = entries
    .filter((entry) => entry.status === 'converting')
    .reduce(
      (sum, entry) => sum + (progress.get(queueKey(entry.videoId, entry.profile))?.fraction ?? 0),
      0
    );
  const percent = entries.length === 0 ? 0 : ((finished + runningFraction) / entries.length) * 100;
  const failedNote = failed > 0 ? `, ${failed} failed` : '';

  if (entries.length === 0) {
    return { text: 'Empty', percent: 0, active, finished };
  }
  if (active === 0) {
    const text = failed > 0 ? `${done} done${failedNote}` : `All ${done} done`;
    return { text, percent: 100, active, finished };
  }
  if (paused) {
    const text = `Paused · ${done} of ${entries.length} done${failedNote}`;
    return { text, percent, active, finished };
  }
  const secondsLeft = estimateSecondsLeft(queue, progress);
  const eta = secondsLeft === null ? '' : ` · about ${formatEta(secondsLeft)} left`;
  const position = Math.min(finished + 1, entries.length);
  return {
    text: `Converting ${position} of ${entries.length}${failedNote}${eta}`,
    percent,
    active,
    finished
  };
};
