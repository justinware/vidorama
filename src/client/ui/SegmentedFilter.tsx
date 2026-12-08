import { SegmentedControl } from '@radix-ui/themes';

import { formatLibrary } from '../videos/format';

// Matches everything: the first segment of every SegmentedFilter.
export const ALL = 'all';

export interface FilterOption {
  value: string;
  label: string;
}

interface SegmentedFilterProps {
  // Accessible name, e.g. "Library".
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
}

// A row of buttons above a table (All | Movies | TV) narrowing it to one value. Hidden when there's
// nothing to choose between.
export const SegmentedFilter = ({ label, options, value, onChange }: SegmentedFilterProps) => {
  if (options.length < 2) {
    return null;
  }
  return (
    <SegmentedControl.Root size="2" value={value} onValueChange={onChange} aria-label={label}>
      <SegmentedControl.Item value={ALL}>All</SegmentedControl.Item>
      {options.map((option) => (
        <SegmentedControl.Item key={option.value} value={option.value}>
          {option.label}
        </SegmentedControl.Item>
      ))}
    </SegmentedControl.Root>
  );
};

// The libraries (top-level media folders: movies, tv, …) present in some rows, as filter options.
// Files at the media folder's root belong to none, so they only show under All.
export const libraryOptions = (libraries: Iterable<string>): FilterOption[] =>
  [...new Set(libraries)]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .map((library) => ({ value: library, label: formatLibrary(library) }));

// The selected value, or All if it no longer matches any option (e.g. the last TV file went), so a
// stale choice can't hide every row behind a filter that isn't shown.
export const effectiveFilter = (value: string, options: FilterOption[]) =>
  options.length >= 2 && options.some((option) => option.value === value) ? value : ALL;
