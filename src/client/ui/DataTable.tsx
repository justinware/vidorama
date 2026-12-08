import { Flex, Table } from '@radix-ui/themes';
import type { ReactTable, RowData, TableFeatures } from '@tanstack/react-table';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';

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
}

// The app's one table look (the library and the Files page): a Radix surface table with
// click-to-sort headers, rendered from a TanStack table that includes rowSortingFeature.
export const DataTable = <TFeatures extends TableFeatures, TData extends RowData>({
  table,
  empty,
  grow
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
                    ...(header.column.id === grow && { width: '100%' })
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
