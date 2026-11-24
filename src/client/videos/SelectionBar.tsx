import { Button, Flex, Text, TextField } from '@radix-ui/themes';
import { ArrowRightLeft, Search, X } from 'lucide-react';

import { PROFILES, PROFILE_IDS, type ProfileId } from '../../shared/profiles';
import type { Video } from '../../shared/video';
import { useQueueActions } from '../queue/useQueue';
import { ICON_SIZE } from '../ui/actions';

interface SelectionBarProps {
  filter: string;
  onFilterChange: (filter: string) => void;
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

// Above the table: a filter to narrow it down (e.g. to one season), and once rows are ticked, a
// way to queue them all for a profile in one go.
export const SelectionBar = ({
  filter,
  onFilterChange,
  selected,
  onClearSelection
}: SelectionBarProps) => {
  const { add } = useQueueActions();

  const queueAll = (profile: ProfileId) => {
    const entries = selected
      .filter((video) => canQueue(video, profile))
      .sort(byPath)
      .map((video) => ({ videoId: video.id, profile }));
    if (entries.length === 0) {
      onClearSelection();
      return;
    }
    add.mutate({ entries }, { onSuccess: onClearSelection });
  };

  // How many of the selection a profile button would actually queue (not already done or queued).
  const queueable = (profile: ProfileId) =>
    selected.filter((video) => canQueue(video, profile)).length;

  return (
    <Flex align="center" justify="between" gap="3" wrap="wrap">
      <TextField.Root
        placeholder="Filter by name or folder"
        value={filter}
        onChange={(event) => onFilterChange(event.target.value)}
        style={{ width: 280 }}
        aria-label="Filter videos"
      >
        <TextField.Slot>
          <Search size={ICON_SIZE} />
        </TextField.Slot>
        {filter && (
          <TextField.Slot>
            <Button
              size="1"
              variant="ghost"
              color="gray"
              aria-label="Clear filter"
              onClick={() => onFilterChange('')}
            >
              <X size={14} />
            </Button>
          </TextField.Slot>
        )}
      </TextField.Root>

      {selected.length > 0 && (
        <Flex align="center" gap="3" wrap="wrap">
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
        </Flex>
      )}
    </Flex>
  );
};
