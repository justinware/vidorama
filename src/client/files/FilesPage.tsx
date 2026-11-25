import { Badge, Callout, Flex, Link, Spinner, Text, Tooltip } from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable
} from '@tanstack/react-table';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { memo, useMemo, useState } from 'react';

import type { ConvertedFile } from '../../shared/files';
import { PROFILES } from '../../shared/profiles';
import { convertedFileUrl } from '../../shared/routes';
import { useTRPC } from '../trpc';
import { ActionButton, DownloadLink, ICON_SIZE } from '../ui/actions';
import { DataTable } from '../ui/DataTable';
import { FilterField, filterWords, matchesWords } from '../ui/FilterField';
import { formatBytes, formatDateTime, formatLibrary, formatSubfolder } from '../videos/format';

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric }
});

const helper = createColumnHelper<typeof features, ConvertedFile>();

const NO_FILES: ConvertedFile[] = [];

const columns = helper.columns([
  helper.accessor('name', {
    header: 'Name',
    sortFn: 'alphanumeric',
    cell: (info) => {
      const file = info.row.original;
      const subfolder = formatSubfolder(file.relativePath);
      return (
        <Flex direction="column" gap="1">
          <Link
            href={convertedFileUrl(file.profile, file.relativePath)}
            download
            weight="medium"
            color="gray"
            highContrast
            underline="hover"
            style={{ wordBreak: 'break-all' }}
          >
            {info.getValue()}
          </Link>
          {subfolder && (
            <Text size="1" color="gray" style={{ wordBreak: 'break-all' }}>
              {subfolder}
            </Text>
          )}
        </Flex>
      );
    }
  }),
  helper.accessor((file) => file.relativePath.split('/')[0] ?? '', {
    id: 'library',
    header: 'Library',
    sortFn: 'alphanumeric',
    cell: (info) => (
      <Badge color="gray" variant="soft">
        {formatLibrary(info.getValue())}
      </Badge>
    )
  }),
  helper.accessor('profile', {
    header: 'Profile',
    sortFn: 'alphanumeric',
    cell: (info) => (
      <Tooltip content={PROFILES[info.getValue()].summary}>
        <Badge variant="soft">{PROFILES[info.getValue()].label}</Badge>
      </Tooltip>
    )
  }),
  helper.accessor('sizeBytes', {
    header: 'Size',
    cell: (info) => <Text style={{ whiteSpace: 'nowrap' }}>{formatBytes(info.getValue())}</Text>
  }),
  helper.accessor('convertedAt', {
    header: 'Converted',
    cell: (info) => (
      <Text color="gray" style={{ whiteSpace: 'nowrap' }}>
        {formatDateTime(info.getValue())}
      </Text>
    )
  }),
  helper.display({
    id: 'download',
    header: () => null,
    cell: (info) => {
      const file = info.row.original;
      return (
        <DownloadLink
          href={convertedFileUrl(file.profile, file.relativePath)}
          label={`Download (${formatBytes(file.sizeBytes)})`}
        />
      );
    }
  })
]);

// Every converted file, for downloading onto any device from one address. Deliberately plain: the
// list is fetched each time the page is shown (and on refresh, or on coming back to the tab), with
// no live stream, and every link is an ordinary readable URL to the file itself. Stays mounted
// beside the library (for the slide), so `active` says when it's showing.
export const FilesPage = memo(function FilesPage({ active }: { active: boolean }) {
  const trpc = useTRPC();
  const { data, isPending, isFetching, error, refetch } = useQuery(
    // Enabling it again refetches, since the list is always stale.
    trpc.files.list.queryOptions(undefined, { enabled: active })
  );
  const files = data ?? NO_FILES;
  const [filter, setFilter] = useState('');
  const words = useMemo(() => filterWords(filter), [filter]);
  const shown = useMemo(
    () =>
      words.length === 0 ? files : files.filter((file) => matchesWords(file.relativePath, words)),
    [files, words]
  );

  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (file) => `${file.profile}/${file.relativePath}`,
    initialState: { sorting: [{ id: 'convertedAt', desc: true }] }
  });

  const totalBytes = shown.reduce((sum, file) => sum + file.sizeBytes, 0);

  let empty;
  if (isPending) {
    empty = (
      <>
        <Spinner />
        <Text color="gray">Loading…</Text>
      </>
    );
  } else if (files.length > 0) {
    empty = <Text color="gray">No files match the filter.</Text>;
  } else {
    empty = <Text color="gray">Nothing converted yet.</Text>;
  }

  return (
    <Flex direction="column" gap="3" p="4">
      {error && (
        <Callout.Root color="red">
          <Callout.Icon>
            <TriangleAlert size={16} />
          </Callout.Icon>
          <Callout.Text>Couldn't load the converted files: {error.message}</Callout.Text>
        </Callout.Root>
      )}

      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <FilterField value={filter} onChange={setFilter} />
        <Flex align="center" gap="3">
          {!isPending && (
            <Text size="2" color="gray">
              {shown.length} {shown.length === 1 ? 'file' : 'files'} · {formatBytes(totalBytes)}
            </Text>
          )}
          <ActionButton
            label="Refresh"
            icon={<RotateCw size={ICON_SIZE} />}
            color="gray"
            loading={isFetching}
            onClick={() => refetch()}
          />
        </Flex>
      </Flex>

      <DataTable table={table} empty={empty} />
    </Flex>
  );
});
