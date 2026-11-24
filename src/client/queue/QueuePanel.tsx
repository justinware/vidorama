import {
  Badge,
  Box,
  Card,
  Flex,
  Heading,
  Progress,
  ScrollArea,
  Text,
  Tooltip
} from '@radix-ui/themes';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListX,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
  X
} from 'lucide-react';
import { type ReactNode, useContext, useState } from 'react';

import { PROFILES } from '../../shared/profiles';
import { type QueueEntry, type QueueSnapshot, queueKey } from '../../shared/queue';
import { downloadUrl } from '../../shared/routes';
import { ActionButton, ConfirmStop, DownloadLink, ICON_SIZE } from '../ui/actions';
import { formatBytes, formatEta, formatSubfolder } from '../videos/format';
import { ProgressLine } from '../videos/ProgressLine';
import { ProgressContext, type ProgressByKey } from '../videos/useConversionProgress';
import { useQueue, useQueueActions } from './useQueue';

const isActive = (entry: QueueEntry) => entry.status === 'waiting' || entry.status === 'converting';

interface Summary {
  text: string;
  percent: number;
  active: number;
  finished: number;
}

// Speed to expect for a profile: the running job's live speed if there is one, otherwise the
// average of recent jobs.
const speedFor = (queue: QueueSnapshot, progress: ProgressByKey, entry: QueueEntry) => {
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

const summarise = (queue: QueueSnapshot, progress: ProgressByKey): Summary => {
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

  if (active === 0) {
    const text = failed > 0 ? `${done} done${failedNote}` : `All ${done} done`;
    return { text, percent: 100, active, finished };
  }
  if (paused) {
    return {
      text: `Paused · ${done} of ${entries.length} done${failedNote}`,
      percent,
      active,
      finished
    };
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

const EntryState = ({ entry }: { entry: QueueEntry }) => {
  const queue = useQueue();
  const progress = useContext(ProgressContext);
  const { add, remove } = useQueueActions();
  const request = { videoId: entry.videoId, profile: entry.profile };
  const removeButton = (label: string) => (
    <ActionButton
      label={label}
      icon={<X size={ICON_SIZE} />}
      color="gray"
      onClick={() => remove.mutate(request)}
    />
  );

  switch (entry.status) {
    case 'waiting': {
      const speed = speedFor(queue, progress, entry);
      const estimate =
        entry.durationSeconds && speed
          ? ` · about ${formatEta(entry.durationSeconds / speed)}`
          : '';
      return (
        <Flex align="center" gap="2">
          <Text size="1" color="gray">
            Waiting{estimate}
          </Text>
          {removeButton('Remove from queue')}
        </Flex>
      );
    }
    case 'converting':
      return (
        <Flex align="center" gap="3" width="100%">
          <ProgressLine videoId={entry.videoId} profile={entry.profile} />
          <ConfirmStop fileName={entry.name} onStop={() => remove.mutate(request)} />
        </Flex>
      );
    case 'done': {
      const took = entry.elapsedSeconds ? ` · took ${formatEta(entry.elapsedSeconds)}` : '';
      return (
        <Flex align="center" gap="2">
          <Check size={ICON_SIZE} color="var(--green-9)" aria-label="Done" />
          <Text size="1" color="gray" style={{ whiteSpace: 'nowrap' }}>
            {entry.sizeBytes !== undefined && formatBytes(entry.sizeBytes)}
            {took}
          </Text>
          <DownloadLink
            href={downloadUrl(entry.videoId, entry.profile)}
            label={`Download for ${PROFILES[entry.profile].label}`}
          />
          {entry.warning && (
            <Tooltip content={entry.warning}>
              <TriangleAlert size={ICON_SIZE} color="var(--amber-9)" aria-label={entry.warning} />
            </Tooltip>
          )}
        </Flex>
      );
    }
    case 'failed':
      return (
        <Flex align="center" gap="2">
          <Tooltip content={entry.error}>
            <Badge color="red" style={{ cursor: 'help' }}>
              Failed
            </Badge>
          </Tooltip>
          <ActionButton
            label="Retry"
            icon={<RotateCcw size={ICON_SIZE} />}
            loading={add.isPending}
            onClick={() => add.mutate({ entries: [request] })}
          />
          {removeButton('Remove from list')}
        </Flex>
      );
  }
};

const EntryRow = ({ entry }: { entry: QueueEntry }) => {
  const subfolder = formatSubfolder(entry.relativePath);
  return (
    <Flex align="center" gap="3" py="2" style={{ borderTop: '1px solid var(--gray-a4)' }}>
      <Flex direction="column" flexGrow="1" minWidth="0">
        <Text size="2" truncate>
          {entry.name}
        </Text>
        {subfolder && (
          <Text size="1" color="gray" truncate>
            {subfolder}
          </Text>
        )}
      </Flex>
      <Badge color="gray" variant="soft">
        {PROFILES[entry.profile].label}
      </Badge>
      <Box flexShrink="0" style={{ width: 260 }}>
        <EntryState entry={entry} />
      </Box>
    </Flex>
  );
};

// The conversion queue, like HandBrake's queue window: overall progress and time left, pause and
// resume, and every entry in order with its own state. Shown whenever the queue has anything in it.
export const QueuePanel = () => {
  const queue = useQueue();
  const progress = useContext(ProgressContext);
  const { pause, resume, clearFinished } = useQueueActions();
  const [expanded, setExpanded] = useState(true);

  if (queue.entries.length === 0) {
    return null;
  }

  const summary = summarise(queue, progress);
  let pauseButton: ReactNode = null;
  if (queue.paused) {
    pauseButton = (
      <ActionButton
        label="Resume"
        icon={<Play size={ICON_SIZE} />}
        loading={resume.isPending}
        onClick={() => resume.mutate()}
      />
    );
  } else if (summary.active > 0) {
    pauseButton = (
      <ActionButton
        label="Pause (suspends the current conversion)"
        icon={<Pause size={ICON_SIZE} />}
        color="gray"
        loading={pause.isPending}
        onClick={() => pause.mutate()}
      />
    );
  }

  return (
    <Card size="2">
      <Flex direction="column" gap="3">
        <Flex align="center" justify="between" gap="3">
          <Flex align="baseline" gap="3" wrap="wrap" minWidth="0">
            <Heading size="3">Queue</Heading>
            <Text size="2" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
              {summary.text}
            </Text>
          </Flex>
          <Flex align="center" gap="4" flexShrink="0">
            {pauseButton}
            {summary.finished > 0 && (
              <ActionButton
                label="Clear finished"
                icon={<ListX size={ICON_SIZE} />}
                color="gray"
                onClick={() => clearFinished.mutate()}
              />
            )}
            <ActionButton
              label={expanded ? 'Hide queue' : 'Show queue'}
              icon={expanded ? <ChevronUp size={ICON_SIZE} /> : <ChevronDown size={ICON_SIZE} />}
              color="gray"
              onClick={() => setExpanded(!expanded)}
            />
          </Flex>
        </Flex>

        <Progress
          value={summary.percent}
          size="2"
          color={queue.paused ? 'gray' : undefined}
          aria-label={summary.text}
        />

        {expanded && (
          <ScrollArea type="auto" scrollbars="vertical" style={{ maxHeight: 360 }}>
            <Box pr="3">
              {queue.entries.map((entry) => (
                <EntryRow key={queueKey(entry.videoId, entry.profile)} entry={entry} />
              ))}
            </Box>
          </ScrollArea>
        )}
      </Flex>
    </Card>
  );
};
