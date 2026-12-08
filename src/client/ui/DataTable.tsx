import { Flex, Table } from '@radix-ui/themes';
import type { ReactTable, RowData, TableFeatures } from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';

// Widths for the columns the tables share (all scale with the text), wide enough for their
// widest content: a "Movies" badge, "1023 MB", "24 Nov 2026" (padding included).
export const COLUMN_WIDTH = {
  library: 'calc(80px * var(--scaling))',
  size: 'calc(88px * var(--scaling))',
  date: 'calc(124px * var(--scaling))'
} as const;

const SortIcon = ({ direction }: { direction: false | 'asc' | 'desc' }) => {
  if (direction === 'asc') {
    return <ArrowUp size={14} aria-hidden />;
  }
  if (direction === 'desc') {
    return <ArrowDown size={14} aria-hidden />;
  }
  return null;
};

// The sorting part of a column. TypeScript can't see it on a column of a generic feature set,
// though every table rendered here has rowSortingFeature.
interface SortableColumn {
  getCanSort: () => boolean;
  getIsSorted: () => false | 'asc' | 'desc';
  getToggleSortingHandler: () => ((event: unknown) => void) | undefined;
}

interface DataTableProps<TFeatures extends TableFeatures, TData extends RowData> {
  table: ReactTable<TFeatures, TData, unknown>;
  // Shown across the whole table when there are no rows.
  empty: ReactNode;
  // The column (normally the name) that takes all the spare width, the rest keeping to the width
  // of their content. Left to itself the browser shares spare width out by content length, so a
  // wide date or progress column could leave the name squeezed into a narrow, many-line stack.
  grow?: string;
  // Minimum widths (CSS lengths) for columns whose content varies by row, keyed by column id, so they
  // don't change size as filtering changes the rows: a TV-only list has narrower badges, sizes and
  // dates than one with Movies in it. Content wider than this still widens the column.
  widths?: Record<string, string>;
}

// The app's one table look (the library and the Files page): a Radix surface table with
// click-to-sort headers, rendered from a TanStack table that includes rowSortingFeature.
export const DataTable = <TFeatures extends TableFeatures, TData extends RowData>({
  table,
  empty,
  grow,
  widths
}: DataTableProps<TFeatures, TData>) => {
  const rows = table.getRowModel().rows;

  return (
    <Table.Root variant="surface">
      <Table.Header>
        {table.getHeaderGroups().map((group) => (
          <Table.Row key={group.id}>
            {group.headers.map((header) => {
              const column = header.column as unknown as SortableColumn;
              const sortable = column.getCanSort();
              const sorted = column.getIsSorted();
              return (
                <Table.ColumnHeaderCell
                  key={header.id}
                  onClick={sortable ? column.getToggleSortingHandler() : undefined}
                  style={{
                    ...(sortable && { cursor: 'pointer', userSelect: 'none' }),
                    // A minimum, not a width: a squeezed table shrinks columns below their width,
                    // by different amounts for different rows.
                    ...(header.column.id === grow
                      ? { width: '100%' }
                      : { minWidth: widths?.[header.column.id] })
                  }}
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
            <Table.Cell colSpan={table.getAllLeafColumns().length}>
              <Flex justify="center" align="center" gap="2" py="5">
                {empty}
              </Flex>
            </Table.Cell>
          </Table.Row>
        )}
      </Table.Body>
    </Table.Root>
  );
};
