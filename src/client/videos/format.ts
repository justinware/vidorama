const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export const formatBytes = (bytes: number): string => {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < SIZE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${SIZE_UNITS[unit]}`;
};

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short'
});

export const formatDateTime = (epochMillis: number): string => dateTimeFormat.format(epochMillis);

// Folder names as labels: `movies` → `Movies`, `tv` → `TV`.
export const formatLibrary = (library: string): string => {
  if (library.length <= 2) {
    return library.toUpperCase();
  }
  return library.charAt(0).toUpperCase() + library.slice(1);
};

// The folders between the library and the file, e.g. `Show Name/Season 1`; empty if none.
export const formatSubfolder = (relativePath: string): string => {
  const parts = relativePath.split('/');
  return parts.slice(1, -1).join(' / ');
};
