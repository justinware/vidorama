import { Badge, Box, Flex, Progress, Text, Tooltip } from '@radix-ui/themes';
import { Check, ListX, Pause, Play, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { type ReactNode, useContext } from 'react';

import { PROFILES } from '../../shared/profiles';
import { type QueueEntry, queueKey } from '../../shared/queue';
import { downloadUrl } from '../../shared/routes';
import { ActionButton, ConfirmStop, DownloadLink, ICON_SIZE } from '../ui/actions';
import { Drawer } from '../ui/Drawer';
import { formatBytes, formatEta, formatSubfolder } from '../videos/format';
import { ProgressLine } from '../videos/ProgressLine';
import { ProgressContext } from '../videos/useConversionProgress';
import style from './QueueDrawer.module.css';
import { speedFor, summariseQueue } from './summary';
import { useQueue, useQueueActions, useQueueDrawer } from './useQueue';

const { entry: entryClass } = style;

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

// Two lines, to suit the drawer's width: what and for whom, then its state.
const EntryRow = ({ entry }: { entry: QueueEntry }) => {
  const subfolder = formatSubfolder(entry.relativePath);
  return (
    <Flex direction="column" gap="2" py="3" className={entryClass}>
      <Flex align="start" justify="between" gap="3">
        <Flex direction="column" minWidth="0">
          <Text size="2" weight="medium" truncate>
            {entry.name}
          </Text>
          {subfolder && (
            <Text size="1" color="gray" truncate>
              {subfolder}
            </Text>
          )}
        </Flex>
        <Badge color="gray" variant="soft" style={{ flexShrink: 0 }}>
          {PROFILES[entry.profile].label}
        </Badge>
      </Flex>
      <Flex align="center" minHeight="var(--space-6)">
        <EntryState entry={entry} />
      </Flex>
    </Flex>
  );
};

// The conversion queue in a drawer from the right, like HandBrake's queue window: overall
// progress and time left, pause and resume, and every entry in order with its own state.
export const QueueDrawer = () => {
  const queue = useQueue();
  const progress = useContext(ProgressContext);
  const { open, setOpen } = useQueueDrawer();
  const { pause, resume, clearFinished } = useQueueActions();

  const summary = summariseQueue(queue, progress);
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

  const controls = queue.entries.length > 0 && (
    <Flex direction="column" gap="3">
      <Flex align="center" justify="between" gap="3">
        <Text size="2" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {summary.text}
        </Text>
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
        </Flex>
      </Flex>
      <Progress
        value={summary.percent}
        size="2"
        color={queue.paused ? 'gray' : undefined}
        aria-label={summary.text}
      />
    </Flex>
  );

  return (
    <Drawer open={open} onOpenChange={setOpen} title="Queue" controls={controls}>
      <Box px="4" pb="4">
        {queue.entries.length === 0 ? (
          <Text as="p" size="2" color="gray" mt="2">
            Nothing queued. Tick videos in the table and choose a profile, or use a row's convert
            button.
          </Text>
        ) : (
          queue.entries.map((entry) => (
            <EntryRow key={queueKey(entry.videoId, entry.profile)} entry={entry} />
          ))
        )}
      </Box>
    </Drawer>
  );
};
