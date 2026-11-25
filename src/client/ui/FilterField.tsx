import { Button, TextField } from '@radix-ui/themes';
import { Search, X } from 'lucide-react';

import { ICON_SIZE } from './actions';

interface FilterFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

// Every word typed must appear somewhere in `text`, so "bluey s02" finds that season.
export const matchesWords = (text: string, words: string[]) => {
  const haystack = text.toLowerCase();
  return words.every((word) => haystack.includes(word));
};

export const filterWords = (filter: string) => filter.toLowerCase().split(/\s+/).filter(Boolean);

// The search box above a table.
export const FilterField = ({
  value,
  onChange,
  placeholder = 'Filter by name or folder'
}: FilterFieldProps) => (
  <TextField.Root
    placeholder={placeholder}
    value={value}
    onChange={(event) => onChange(event.target.value)}
    style={{ width: 280 }}
    aria-label="Filter"
  >
    <TextField.Slot>
      <Search size={ICON_SIZE} />
    </TextField.Slot>
    {value && (
      <TextField.Slot>
        <Button
          size="1"
          variant="ghost"
          color="gray"
          aria-label="Clear filter"
          onClick={() => onChange('')}
        >
          <X size={14} />
        </Button>
      </TextField.Slot>
    )}
  </TextField.Root>
);
