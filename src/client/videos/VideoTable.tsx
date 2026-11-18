import { Badge, Callout, Code, Flex, Spinner, Table, Text } from '@radix-ui/themes';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, FolderX, TriangleAlert } from 'lucide-react';

import type { Video } from '../../shared/video';
import { formatBytes, formatDateTime, formatLibrary, formatSubfolder } from './format';
import type { VideosState } from './useVideos';

// Features and columns live at module scope so they stay referentially stable across renders.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const helper = createColumnHelper<typeof features, Video>();

const columns = helper.columns([
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'alphanumeric',
    cell: (info) => {
      const subfolder = formatSubfolder(info.row.original.relativePath);
      return (
        <Flex direction="column" gap="1">
          <Text weight="medium" style={{ wordBreak: 'break-all' }}>
            {info.getValue()}
          </Text>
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

const EmptyMessage = ({ loading, available }: Pick<VideosState, 'loading' | 'available'>) => {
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

export const VideoTable = ({ videos, loading, error, mediaDir, available }: VideosState) => {
  const table = useTable({
    features,
    columns,
    data: videos,
    getRowId: (video) => video.id,
    initialState: { sorting: [{ id: 'addedAt', desc: true }] }
  });

  const rows = table.getRowModel().rows;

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
                  <EmptyMessage loading={loading} available={available} />
                </Flex>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </Flex>
  );
};
