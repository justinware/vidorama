import { resolve } from 'node:path';

// Bun loads `.env` then `.env.local` from the working directory, so committed defaults live in
// `.env` and per-machine overrides (e.g. a local test folder on a dev Mac) in `.env.local`.

const readNumber = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw === '') {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number, got "${raw}"`);
  }
  return value;
};

const readMediaDir = (): string => {
  const raw = process.env.MEDIA_DIR;
  if (!raw) {
    throw new Error('MEDIA_DIR is not set — add it to .env or .env.local');
  }
  return resolve(raw);
};

export const config = {
  port: readNumber('PORT', 3001),
  // Root of the media library; every video file beneath it is listed.
  mediaDir: readMediaDir(),
  // Full rescan cadence: a safety net for missed watch events (network shares, Docker mounts).
  scanIntervalMs: readNumber('SCAN_INTERVAL_SECONDS', 60) * 1000,
  // A file counts as fully arrived once it hasn't been modified for this long.
  stableMs: readNumber('STABLE_SECONDS', 10) * 1000
} as const;
