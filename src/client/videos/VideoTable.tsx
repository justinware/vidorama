import { Badge, Callout, Flex, Progress, Spinner, Table, Text } from '@radix-ui/themes';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, TriangleAlert } from 'lucide-react';

import type { Video, VideoStatus } from '../../shared/video';
import { formatBytes, formatDateTime } from './format';
import type { VideosState } from './useVideos';

// Features and columns live at module scope so they stay referentially stable across renders.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const STATUS_BADGES: Record<VideoStatus, { label: string; color: 'gray' | 'blue' | 'green' | 'red' }> =
  {
    queued: { label: 'Queued', color: 'gray' },
    converting: { label: 'Converting', color: 'blue' },
    done: { label: 'Ready', color: 'green' },
    error: { label: 'Failed', color: 'red' }
  };

const StatusCell = ({ video }: { video: Video }) => {
  const badge = STATUS_BADGES[video.status];
  if (video.status === 'converting') {
    return (
      <Flex align="center" gap="3">
        <Progress value={video.progress} size="2" style={{ minWidth: 120 }} />
        <Text size="1" color="gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {Math.round(video.progress)}%
        </Text>
      </Flex>
    );
  }
  return (
    <Badge color={badge.color} title={video.error}>
      {badge.label}
    </Badge>
  );
};

const helper = createColumnHelper<typeof features, Video>();

const columns = helper.columns([
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'alphanumeric',
    cell: (info) => (
      <Text weight="medium" style={{ wordBreak: 'break-all' }}>
        {info.getValue()}
      </Text>
    )
  }),
  helper.accessor('sizeBytes', {
    header: 'Size',
    cell: (info) => (
      <Text style={{ whiteSpace: 'nowrap' }}>{formatBytes(info.getValue())}</Text>
    )
  }),
  helper.accessor('addedAt', {
    header: 'Added',
    cell: (info) => (
      <Text color="gray" style={{ whiteSpace: 'nowrap' }}>
        {formatDateTime(info.getValue())}
      </Text>
    )
  }),
  helper.accessor('status', {
    header: 'Status',
    enableSorting: false,
    cell: (info) => <StatusCell video={info.row.original} />
  })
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

export const VideoTable = ({ videos, loading, error }: VideosState) => {
  const table = useTable({
    features,
    columns,
    data: videos,
    getRowId: (video) => video.id,
    initialState: { sorting: [{ id: 'addedAt', desc: true }] }
  });

  const rows = table.getRowModel().rows;
  const columnCount = columns.length;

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

      <Table.Root variant="surface">
        <Table.Header>
          {table.getHeaderGroups().map((group) => (
            <Table.Row key={group.id}>
              {group.headers.map((header) => {
                const sortable = header.column.getCanSort();
                return (
                  <Table.ColumnHeaderCell
                    key={header.id}
                    onClick={sortable ? header.column.getToggleSortingHandler() : undefined}
                    style={sortable ? { cursor: 'pointer', userSelect: 'none' } : undefined}
                    aria-sort={
                      header.column.getIsSorted() === 'asc'
                        ? 'ascending'
                        : header.column.getIsSorted() === 'desc'
                          ? 'descending'
                          : undefined
                    }
                  >
                    {!header.isPlaceholder && (
                      <Flex align="center" gap="1">
                        <table.FlexRender header={header} />
                        <SortIcon direction={header.column.getIsSorted()} />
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
              <Table.Cell colSpan={columnCount}>
                <Flex justify="center" align="center" gap="2" py="5">
                  {loading ? (
                    <>
                      <Spinner />
                      <Text color="gray">Connecting…</Text>
                    </>
                  ) : (
                    <Text color="gray">No videos yet — new downloads will appear here.</Text>
                  )}
                </Flex>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </Flex>
  );
};
