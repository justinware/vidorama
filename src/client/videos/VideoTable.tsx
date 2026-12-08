import {
  Badge,
  Callout,
  Checkbox,
  Code,
  Flex,
  Link,
  Spinner,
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
import { FolderX, TriangleAlert } from 'lucide-react';
import { memo, useMemo, useState } from 'react';

import { PROFILES, PROFILE_IDS } from '../../shared/profiles';
import { downloadUrl, ORIGINAL } from '../../shared/routes';
import type { Video } from '../../shared/video';
import { COLUMN_WIDTH, DataTable } from '../ui/DataTable';
import { filterWords, matchesWords } from '../ui/FilterField';
import { ALL, effectiveFilter, libraryOptions, SegmentedFilter } from '../ui/SegmentedFilter';
import { DeleteVideo } from './DeleteVideo';
import { OutputCell } from './OutputCell';
import { SelectionBar } from './SelectionBar';
import { formatBytes, formatDate, formatDateTime, formatLibrary, formatSubfolder } from './format';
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
              style={{ overflowWrap: 'anywhere' }}
            >
              {info.getValue()}
            </Link>
          </Tooltip>
          {subfolder && (
            <Text size="1" color="gray" style={{ overflowWrap: 'anywhere' }}>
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
    // The day alone, leaving the room to the name; the time is in the tooltip.
    cell: (info) => (
      <Tooltip content={formatDateTime(info.getValue())}>
        <Text color="gray" style={{ whiteSpace: 'nowrap' }}>
          {formatDate(info.getValue())}
        </Text>
      </Tooltip>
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
  ),
  helper.display({
    id: 'delete',
    header: () => null,
    cell: (info) => <DeleteVideo video={info.row.original} />
  })
]);

const LIBRARY_WIDTHS = {
  library: COLUMN_WIDTH.library,
  sizeBytes: COLUMN_WIDTH.size,
  addedAt: COLUMN_WIDTH.date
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

// Memoised: switching pages re-renders App, and re-rendering every row just as the slide starts is
// what made it lag. Its props only change when the library does.
export const VideoTable = memo(function VideoTable({
  videos,
  loading,
  error,
  mediaDir,
  available
}: VideosState) {
  const [filter, setFilter] = useState('');
  const [librarySelected, setLibrary] = useState(ALL);
  const libraries = useMemo(() => libraryOptions(videos.map((video) => video.library)), [videos]);
  const library = effectiveFilter(librarySelected, libraries);
  const words = useMemo(() => filterWords(filter), [filter]);
  const shown = useMemo(
    () =>
      videos.filter(
        (video) =>
          (library === ALL || video.library === library) &&
          (words.length === 0 || matchesWords(video.relativePath, words))
      ),
    [videos, library, words]
  );

  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (video) => video.id,
    initialState: { sorting: [{ id: 'addedAt', desc: true }] }
  });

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

      <SelectionBar
        filter={filter}
        onFilterChange={setFilter}
        filters={
          <SegmentedFilter
            label="Library"
            options={libraries}
            value={library}
            onChange={setLibrary}
          />
        }
        selected={selected}
        onClearSelection={() => table.resetRowSelection()}
      />

      <DataTable
        table={table}
        grow="name"
        widths={LIBRARY_WIDTHS}
        empty={
          <EmptyMessage
            loading={loading}
            available={available}
            filtering={(words.length > 0 || library !== ALL) && videos.length > 0}
          />
        }
      />
    </Flex>
  );
});
