import { Button, Flex, Separator, Text } from '@radix-ui/themes';
import { ArrowRightLeft } from 'lucide-react';
import type { ReactNode } from 'react';

import { PROFILES, PROFILE_IDS, type ProfileId } from '../../shared/profiles';
import type { Video } from '../../shared/video';
import { QueueButton } from '../queue/QueueButton';
import { useQueueActions, useQueueDrawer } from '../queue/useQueue';
import { ICON_SIZE } from '../ui/actions';
import { FilterField } from '../ui/FilterField';

interface SelectionBarProps {
  filter: string;
  onFilterChange: (filter: string) => void;
  // More ways to narrow the table, beside the text filter (e.g. by library).
  filters?: ReactNode;
  selected: Video[];
  onClearSelection: () => void;
}

// Episode order (S01E02 before S01E10) whatever the table is sorted by, so a season converts in
// the order it's watched.
const byPath = (a: Video, b: Video) =>
  a.relativePath.localeCompare(b.relativePath, undefined, { numeric: true, sensitivity: 'base' });

// Not yet converted, or failed (so queuing it again is a retry).
const canQueue = (video: Video, profile: ProfileId) => {
  const status = video.outputs[profile]?.status;
  return status === undefined || status === 'failed';
};

// Above the table: filters to narrow it down (by library, or by text to e.g. one season); once
// rows are ticked, a way to queue them all for a profile in one go; and the button that opens the
// queue.
export const SelectionBar = ({
  filter,
  onFilterChange,
  filters,
  selected,
  onClearSelection
}: SelectionBarProps) => {
  const { add } = useQueueActions();
  const drawer = useQueueDrawer();

  const queueAll = (profile: ProfileId) => {
    const entries = selected
      .filter((video) => canQueue(video, profile))
      .sort(byPath)
      .map((video) => ({ videoId: video.id, profile }));
    if (entries.length === 0) {
      onClearSelection();
      return;
    }
    // Opens the queue to show the batch going in, like adding to HandBrake's queue window.
    add.mutate(
      { entries },
      {
        onSuccess: () => {
          onClearSelection();
          drawer.setOpen(true);
        }
      }
    );
  };

  // How many of the selection a profile button would actually queue (not already done or queued).
  const queueable = (profile: ProfileId) =>
    selected.filter((video) => canQueue(video, profile)).length;

  return (
    <Flex align="center" justify="between" gap="3" wrap="wrap">
      <Flex align="center" gap="3" wrap="wrap">
        <FilterField value={filter} onChange={onFilterChange} />
        {filters}
      </Flex>

      <Flex align="center" gap="3" wrap="wrap">
        {selected.length > 0 && (
          <>
            <Text size="2" color="gray">
              {selected.length} selected
            </Text>
            {PROFILE_IDS.map((profile) => {
              const count = queueable(profile);
              return (
                <Button
                  key={profile}
                  size="2"
                  variant="soft"
                  disabled={count === 0}
                  loading={add.isPending && add.variables?.entries[0]?.profile === profile}
                  onClick={() => queueAll(profile)}
                  title={
                    count === selected.length
                      ? `Queue all for ${PROFILES[profile].label} (${PROFILES[profile].summary})`
                      : `Queue ${count} for ${PROFILES[profile].label}; the rest are already done or queued`
                  }
                >
                  <ArrowRightLeft size={ICON_SIZE} />
                  {PROFILES[profile].label}
                  {count !== selected.length && ` (${count})`}
                </Button>
              );
            })}
            <Button size="2" variant="ghost" color="gray" onClick={onClearSelection}>
              Clear
            </Button>
            {add.error && (
              <Text size="1" color="red">
                {add.error.message}
              </Text>
            )}
            <Separator orientation="vertical" size="1" />
          </>
        )}
        <QueueButton />
      </Flex>
    </Flex>
  );
};
