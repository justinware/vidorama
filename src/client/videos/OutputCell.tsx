import {
  AlertDialog,
  Badge,
  Button,
  Flex,
  IconButton,
  Progress,
  Text,
  Tooltip
} from '@radix-ui/themes';
import { useMutation } from '@tanstack/react-query';
import { ArrowRightLeft, Download, RotateCcw, TriangleAlert, X } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { PROFILES, type ProfileId } from '../../shared/profiles';
import { downloadUrl } from '../../shared/routes';
import type { Video } from '../../shared/video';
import { useTRPC } from '../trpc';
import { formatBytes, formatEta } from './format';
import { useProgressFor } from './useConversionProgress';

interface OutputCellProps {
  video: Video;
  profile: ProfileId;
}

// Fixed width, and a minimum height matching the icon buttons, so every state sits centred at the
// same size and a row doesn't jump around as it moves between them.
const CELL_STYLE = { width: 200, minHeight: 'var(--space-6)' } as const;

const ProgressLine = ({ videoId, profile }: { videoId: string; profile: ProfileId }) => {
  const progress = useProgressFor(videoId, profile);
  const percent = Math.floor((progress?.fraction ?? 0) * 100);
  const eta = progress?.etaSeconds;

  return (
    <Flex direction="column" gap="1" flexGrow="1">
      <Progress value={percent} size="2" aria-label={`Converting, ${percent}%`} />
      <Text size="1" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
        {percent}%{eta != null && ` · ${formatEta(eta)} left`}
      </Text>
    </Flex>
  );
};

const ICON_SIZE = 16;

interface ActionButtonProps extends Omit<ComponentProps<typeof IconButton>, 'children'> {
  // Shown as the tooltip and used as the accessible name.
  label: string;
  icon: ReactNode;
}

// A ghost icon button with a tooltip naming what it does: light enough to read as part of the
// cell rather than a call to action.
const ActionButton = ({ label, icon, ...props }: ActionButtonProps) => (
  <Tooltip content={label}>
    <IconButton size="2" variant="ghost" aria-label={label} {...props}>
      {icon}
    </IconButton>
  </Tooltip>
);

// A plain link styled as an icon button, so the browser handles the download itself (progress,
// resuming, "Save to Files" on an iPad) and right-click "Download Linked File" works too.
const DownloadLink = ({ href, label }: { href: string; label: string }) => (
  <Tooltip content={label}>
    <IconButton asChild size="2" variant="ghost">
      <a href={href} download aria-label={label}>
        <Download size={ICON_SIZE} />
      </a>
    </IconButton>
  </Tooltip>
);

// Asks first: stopping a running conversion throws away the work done so far.
const ConfirmStop = ({ fileName, onStop }: { fileName: string; onStop: () => void }) => (
  <AlertDialog.Root>
    <Tooltip content="Stop converting">
      <AlertDialog.Trigger>
        <IconButton size="2" variant="ghost" color="gray" aria-label="Stop converting">
          <X size={ICON_SIZE} />
        </IconButton>
      </AlertDialog.Trigger>
    </Tooltip>
    <AlertDialog.Content maxWidth="420px">
      <AlertDialog.Title>Stop converting?</AlertDialog.Title>
      <AlertDialog.Description size="2">
        {fileName} will go back to not converted, and the progress so far is lost.
      </AlertDialog.Description>
      <Flex gap="3" mt="4" justify="end">
        <AlertDialog.Cancel>
          <Button variant="soft" color="gray">
            Keep converting
          </Button>
        </AlertDialog.Cancel>
        <AlertDialog.Action>
          <Button color="red" onClick={onStop}>
            Stop
          </Button>
        </AlertDialog.Action>
      </Flex>
    </AlertDialog.Content>
  </AlertDialog.Root>
);

// One video's state for one output profile, with the action that moves it on: Convert, cancel,
// or Retry. Everything after the click arrives through the library subscription.
export const OutputCell = ({ video, profile }: OutputCellProps) => {
  const trpc = useTRPC();
  const convert = useMutation(trpc.videos.convert.mutationOptions());
  const cancel = useMutation(trpc.videos.cancel.mutationOptions());
  const request = { id: video.id, profile };
  const output = video.outputs[profile];
  const { label, summary } = PROFILES[profile];
  const mutationError = convert.error ?? cancel.error;

  let content: ReactNode;
  switch (output?.status) {
    case undefined:
      content = (
        <ActionButton
          label={`Convert for ${label} (${summary})`}
          icon={<ArrowRightLeft size={ICON_SIZE} />}
          loading={convert.isPending}
          onClick={() => convert.mutate(request)}
        />
      );
      break;

    case 'queued':
      content = (
        <Flex align="center" gap="2">
          <Badge color="gray">Queued</Badge>
          <ActionButton
            label="Remove from queue"
            icon={<X size={ICON_SIZE} />}
            color="gray"
            onClick={() => cancel.mutate(request)}
          />
        </Flex>
      );
      break;

    case 'converting':
      content = (
        <Flex align="center" gap="3" width="100%">
          <ProgressLine videoId={video.id} profile={profile} />
          <ConfirmStop fileName={video.name} onStop={() => cancel.mutate(request)} />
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
            loading={convert.isPending}
            onClick={() => convert.mutate(request)}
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
