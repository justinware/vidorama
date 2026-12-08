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

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

// Just the day (`8 Dec 2026`), where a column is short of room; pair it with formatDateTime in a
// tooltip.
export const formatDate = (epochMillis: number): string => dateFormat.format(epochMillis);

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

// Time remaining, rounded to what's useful at a glance: `1h 05m`, `12m`, `<1m`.
export const formatEta = (seconds: number): string => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 1) {
    return '<1m';
  }
  if (minutes < 60) {
    return `${minutes}m`;
  }
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
};
