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

const readDir = (name: string): string => {
  const raw = process.env[name];
  if (!raw) {
    throw new Error(`${name} is not set — add it to .env or .env.local`);
  }
  return resolve(raw);
};

// x264 presets, fastest (biggest files) to slowest (smallest).
const X264_PRESETS = [
  'ultrafast',
  'superfast',
  'veryfast',
  'faster',
  'fast',
  'medium',
  'slow',
  'slower',
  'veryslow'
];

const readPreset = (): string => {
  const preset = process.env.X264_PRESET || 'medium';
  if (!X264_PRESETS.includes(preset)) {
    throw new Error(`X264_PRESET must be one of ${X264_PRESETS.join(', ')}, got "${preset}"`);
  }
  return preset;
};

const VIDEO_ENCODERS = ['x264', 'vaapi'] as const;

const readVideoEncoder = (): (typeof VIDEO_ENCODERS)[number] => {
  const encoder = process.env.VIDEO_ENCODER || 'x264';
  if (!(VIDEO_ENCODERS as readonly string[]).includes(encoder)) {
    throw new Error(`VIDEO_ENCODER must be one of ${VIDEO_ENCODERS.join(', ')}, got "${encoder}"`);
  }
  return encoder as (typeof VIDEO_ENCODERS)[number];
};

export const config = {
  port: readNumber('PORT', 3001),
  // Root of the media library; every video file beneath it is listed.
  mediaDir: readDir('MEDIA_DIR'),
  // Where converted MP4s are written, one subfolder per profile.
  outputDir: readDir('OUTPUT_DIR'),
  // The built client (`vite build` output) the server hosts in production.
  staticDir: resolve(process.env.STATIC_DIR || './dist'),
  // Full rescan cadence: a safety net for missed watch events (network shares, Docker mounts).
  scanIntervalMs: readNumber('SCAN_INTERVAL_SECONDS', 60) * 1000,
  // A file counts as fully arrived once it hasn't been modified for this long.
  stableMs: readNumber('STABLE_SECONDS', 10) * 1000,
  // ffmpeg processes allowed at once. Each already uses every CPU core, so 1 is usually right.
  maxConcurrentConversions: readNumber('MAX_CONCURRENT_CONVERSIONS', 1),
  x264Preset: readPreset(),
  // `vaapi` asks for Intel GPU encoding; startup checks it works and falls back to x264 if not.
  videoEncoder: readVideoEncoder(),
  vaapiDevice: process.env.VAAPI_DEVICE || '/dev/dri/renderD128'
} as const;
