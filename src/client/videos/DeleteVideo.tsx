import { AlertDialog, Button, Flex, IconButton, Text, Tooltip } from '@radix-ui/themes';
import { useMutation } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';

import { PROFILE_IDS, PROFILES } from '../../shared/profiles';
import type { Video } from '../../shared/video';
import { useTRPC } from '../trpc';
import { ICON_SIZE } from '../ui/actions';
import { formatBytes } from './format';

// Bin icon at the end of a row, to free the space once a video's been converted and copied to an
// iPad. Asks first, naming exactly what goes, since it can't be undone.
export const DeleteVideo = ({ video }: { video: Video }) => {
  const trpc = useTRPC();
  const remove = useMutation(trpc.videos.delete.mutationOptions());
  const [open, setOpen] = useState(false);

  const converted = PROFILE_IDS.filter((profile) => video.outputs[profile]?.status === 'done');
  const busy = PROFILE_IDS.some((profile) => {
    const status = video.outputs[profile]?.status;
    return status === 'queued' || status === 'converting';
  });

  let alsoDeleted = '';
  if (converted.length > 0) {
    const names = converted.map((profile) => PROFILES[profile].label).join(' and ');
    alsoDeleted = ` Its converted ${names} file${converted.length > 1 ? 's' : ''} will be deleted too.`;
  }

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        remove.reset();
      }}
    >
      <Tooltip content="Delete video">
        <AlertDialog.Trigger>
          <IconButton size="2" variant="ghost" color="gray" aria-label={`Delete ${video.name}`}>
            <Trash2 size={ICON_SIZE} />
          </IconButton>
        </AlertDialog.Trigger>
      </Tooltip>
      <AlertDialog.Content maxWidth="460px">
        <AlertDialog.Title>Delete {video.name}?</AlertDialog.Title>
        <AlertDialog.Description size="2">
          The original file ({formatBytes(video.sizeBytes)}) is permanently deleted from the media
          folder.{alsoDeleted}
          {busy && ' Its queued conversions are cancelled.'} This can't be undone.
        </AlertDialog.Description>
        {remove.error && (
          <Text as="p" size="2" color="red" mt="3">
            {remove.error.message}
          </Text>
        )}
        <Flex gap="3" mt="4" justify="end">
          <AlertDialog.Cancel>
            <Button variant="soft" color="gray">
              Keep it
            </Button>
          </AlertDialog.Cancel>
          {/* Not AlertDialog.Action, which would close before a failure could be shown. */}
          <Button
            color="red"
            loading={remove.isPending}
            onClick={() =>
              remove.mutate({ videoId: video.id }, { onSuccess: () => setOpen(false) })
            }
          >
            Delete
          </Button>
        </Flex>
      </AlertDialog.Content>
    </AlertDialog.Root>
  );
};
