import {
  Badge,
  Callout,
  Checkbox,
  Code,
  Flex,
  Link,
  Spinner,
  Table,
  Text,
  Tooltip
} from '@radix-ui/themes';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, FolderX, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';

import { PROFILES, PROFILE_IDS } from '../../shared/profiles';
import { downloadUrl, ORIGINAL } from '../../shared/routes';
import type { Video } from '../../shared/video';
import { QueuePanel } from '../queue/QueuePanel';
import { OutputCell } from './OutputCell';
import { SelectionBar } from './SelectionBar';
import { formatBytes, formatDateTime, formatLibrary, formatSubfolder } from './format';
import type { VideosState } from './useVideos';

// Features and columns live at module scope so they stay referentially stable across renders.
const features = tableFeatures({
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const helper = createColumnHelper<typeof features, Video>();

const columns = helper.columns([
  // Tick boxes for choosing a batch to queue; the header one ticks every row currently shown.
  helper.display({
    id: 'select',
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all shown"
        checked={
          table.getIsAllRowsSelected()
            ? true
            : table.getIsSomeRowsSelected()
              ? 'indeterminate'
              : false
        }
        onCheckedChange={(checked) => table.toggleAllRowsSelected(checked === true)}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={`Select ${row.original.name}`}
        checked={row.getIsSelected()}
        onCheckedChange={(checked) => row.toggleSelected(checked === true)}
      />
    )
  }),
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'alphanumeric',
    cell: (info) => {
      const video = info.row.original;
      const subfolder = formatSubfolder(video.relativePath);
      return (
        <Flex direction="column" gap="1">
          {/* The original file, to check it plays (right audio, subtitles) before converting. */}
          <Tooltip content={`Download original (${formatBytes(video.sizeBytes)})`}>
            <Link
              href={downloadUrl(video.id, ORIGINAL)}
              download
              weight="medium"
              color="gray"
              highContrast
              underline="hover"
              style={{ wordBreak: 'break-all' }}
            >
              {info.getValue()}
            </Link>
          </Tooltip>
          {subfolder && (
            <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
              {subfolder}
            </Text>
          )}
        </Flex>
      );
    }
  }),
  helper.accessor('library', {
    header: 'Library',
    sortFn: 'alphanumeric',
    cell: (info) =>
      info.getValue() ? (
        <Badge color="gray" variant="soft">
          {formatLibrary(info.getValue())}
        </Badge>
      ) : null
  }),
  helper.accessor('sizeBytes', {
    header: 'Size',
    cell: (info) => <Text style={{ whiteSpace: 'nowrap' }}>{formatBytes(info.getValue())}</Text>
  }),
  helper.accessor('addedAt', {
    header: 'Added',
    cell: (info) => (
      <Text color="gray" style={{ whiteSpace: 'nowrap' }}>
        {formatDateTime(info.getValue())}
      </Text>
    )
  }),
  // One column per output profile, each with its own Convert / progress / Ready state.
  ...PROFILE_IDS.map((profile) =>
    helper.display({
      id: profile,
      header: () => (
        <Flex direction="column">
          <Text>{PROFILES[profile].label}</Text>
          <Text size="1" color="gray" weight="regular">
            {PROFILES[profile].summary}
          </Text>
        </Flex>
      ),
      cell: (info) => <OutputCell video={info.row.original} profile={profile} />
    })
  )
]);

const SortIcon = ({ direction }: { direction: false | 'asc' | 'desc' }) => {
  if (direction === 'asc') {
    return <ArrowUp size={14} aria-hidden />;
  }
  if (direction === 'desc') {
    return <ArrowDown size={14} aria-hidden />;
  }
  return null;
};

interface EmptyMessageProps extends Pick<VideosState, 'loading' | 'available'> {
  filtering: boolean;
}

const EmptyMessage = ({ loading, available, filtering }: EmptyMessageProps) => {
  if (filtering) {
    return <Text color="gray">No videos match the filter.</Text>;
  }
  if (loading) {
    return (
      <>
        <Spinner />
        <Text color="gray">Connecting…</Text>
      </>
    );
  }
  if (!available) {
    return <Text color="gray">Nothing to show until the media folder is available.</Text>;
  }
  return <Text color="gray">No videos yet — new downloads will appear here.</Text>;
};

// Every word typed must appear somewhere in the path, so "bluey s02" finds that season.
const matchesFilter = (video: Video, words: string[]) => {
  const haystack = video.relativePath.toLowerCase();
  return words.every((word) => haystack.includes(word));
};

export const VideoTable = ({ videos, loading, error, mediaDir, available }: VideosState) => {
  const [filter, setFilter] = useState('');
  const words = useMemo(() => filter.toLowerCase().split(/\s+/).filter(Boolean), [filter]);
  const shown = useMemo(
    () => (words.length === 0 ? videos : videos.filter((video) => matchesFilter(video, words))),
    [videos, words]
  );

  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (video) => video.id,
    initialState: { sorting: [{ id: 'addedAt', desc: true }] }
  });

  const rows = table.getRowModel().rows;
  // Only rows still shown count, so narrowing the filter can't queue something out of sight.
  const selected = table.getSelectedRowModel().rows.map((row) => row.original);

  return (
    <Flex direction="column" gap="3" p="4">
      {error && (
        <Callout.Root color="red">
          <Callout.Icon>
            <TriangleAlert size={16} />
          </Callout.Icon>
          <Callout.Text>Lost connection to the server: {error}</Callout.Text>
        </Callout.Root>
      )}

      {!error && mediaDir && !available && (
        <Callout.Root color="amber">
          <Callout.Icon>
            <FolderX size={16} />
          </Callout.Icon>
          <Callout.Text>
            Media folder not found or not readable: <Code>{mediaDir}</Code>. Check{' '}
            <Code>MEDIA_DIR</Code> in <Code>.env.local</Code>; it's rechecked periodically.
          </Callout.Text>
        </Callout.Root>
      )}

      <QueuePanel />

      <SelectionBar
        filter={filter}
        onFilterChange={setFilter}
        selected={selected}
        onClearSelection={() => table.resetRowSelection()}
      />

      <Table.Root variant="surface">
        <Table.Header>
          {table.getHeaderGroups().map((group) => (
            <Table.Row key={group.id}>
              {group.headers.map((header) => {
                const sortable = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                return (
                  <Table.ColumnHeaderCell
                    key={header.id}
                    onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                    style={sortable ? { cursor: 'pointer', userSelect: 'none' } : undefined}
                    aria-sort={
                      sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                    }
                  >
                    {!header.isPlaceholder && (
                      <Flex align="center" gap="1">
                        <table.FlexRender header={header} />
                        <SortIcon direction={sorted} />
                      </Flex>
                    )}
                  </Table.ColumnHeaderCell>
                );
              })}
            </Table.Row>
          ))}
        </Table.Header>

        <Table.Body>
          {rows.map((row) => (
            <Table.Row key={row.id} align="center">
              {row.getAllCells().map((cell) => (
                <Table.Cell key={cell.id}>
                  <table.FlexRender cell={cell} />
                </Table.Cell>
              ))}
            </Table.Row>
          ))}

          {rows.length === 0 && (
            <Table.Row>
              <Table.Cell colSpan={columns.length}>
                <Flex justify="center" align="center" gap="2" py="5">
                  <EmptyMessage
                    loading={loading}
                    available={available}
                    filtering={words.length > 0 && videos.length > 0}
                  />
                </Flex>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </Flex>
  );
};
