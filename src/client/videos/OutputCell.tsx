import { Badge, Flex, Text, Tooltip } from '@radix-ui/themes';
import { ArrowRightLeft, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';

import { PROFILES, type ProfileId } from '../../shared/profiles';
import { downloadUrl } from '../../shared/routes';
import type { Video } from '../../shared/video';
import { useQueue, useQueueActions } from '../queue/useQueue';
import { ActionButton, ConfirmStop, DownloadLink, ICON_SIZE } from '../ui/actions';
import { formatBytes } from './format';
import { ProgressLine } from './ProgressLine';

interface OutputCellProps {
  video: Video;
  profile: ProfileId;
}

// Fixed width, and a minimum height matching the icon buttons, so every state sits centred at the
// same size and a row doesn't jump around as it moves between them. Just room for "Ready 1.9 GB"
// and its download link, the widest state, so the name column keeps the rest. Scales with the text.
const CELL_STYLE = {
  width: 'calc(160px * var(--scaling))',
  minHeight: 'var(--space-6)'
} as const;

// One video's state for one output profile, with the action that moves it on: queue it, take it
// off the queue, stop it, download it, or retry it. Everything after the click arrives through the
// subscriptions.
export const OutputCell = ({ video, profile }: OutputCellProps) => {
  const { add, remove } = useQueueActions();
  const { paused } = useQueue();
  const request = { videoId: video.id, profile };
  const output = video.outputs[profile];
  const { label, summary } = PROFILES[profile];
  const mutationError = add.error ?? remove.error;

  let content: ReactNode;
  switch (output?.status) {
    case undefined:
      content = (
        <ActionButton
          label={`Convert for ${label} (${summary})`}
          icon={<ArrowRightLeft size={ICON_SIZE} />}
          loading={add.isPending}
          onClick={() => add.mutate({ entries: [request] })}
        />
      );
      break;

    case 'queued':
      content = (
        <Flex align="center" gap="2">
          <Badge color="gray">{paused ? 'Queued · paused' : 'Queued'}</Badge>
          <ActionButton
            label="Remove from queue"
            icon={<X size={ICON_SIZE} />}
            color="gray"
            onClick={() => remove.mutate(request)}
          />
        </Flex>
      );
      break;

    case 'converting':
      content = (
        <Flex align="center" gap="3" width="100%">
          <ProgressLine videoId={video.id} profile={profile} />
          <ConfirmStop fileName={video.name} onStop={() => remove.mutate(request)} />
        </Flex>
      );
      break;

    case 'done':
      content = (
        <Flex align="center" gap="2">
          <Badge color="green">Ready</Badge>
          <Text size="1" color="gray" style={{ whiteSpace: 'nowrap' }}>
            {formatBytes(output.sizeBytes)}
          </Text>
          <DownloadLink
            href={downloadUrl(video.id, profile)}
            label={`Download for ${label} (${formatBytes(output.sizeBytes)})`}
          />
          {output.warning && (
            <Tooltip content={output.warning}>
              <TriangleAlert size={ICON_SIZE} color="var(--amber-9)" aria-label={output.warning} />
            </Tooltip>
          )}
        </Flex>
      );
      break;

    case 'failed':
      content = (
        <Flex align="center" gap="2">
          <Tooltip content={output.error}>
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
        </Flex>
      );
      break;
  }

  return (
    // `align="start"` stops the column stretching its children, so a lone icon button keeps its own
    // size (and hover area) at the left; the progress row asks for full width itself.
    <Flex direction="column" justify="center" align="start" gap="1" style={CELL_STYLE}>
      {content}
      {mutationError && (
        <Text size="1" color="red">
          {mutationError.message}
        </Text>
      )}
    </Flex>
  );
};
