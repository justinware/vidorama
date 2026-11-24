import type { ProfileId } from './profiles';

// Plain HTTP routes served alongside tRPC. Downloads use ordinary links rather than tRPC so the
// browser handles them natively: progress, resuming, saving to Files on an iPad.

// The server builds its route pattern from this (src/server/http/download.ts).
export const DOWNLOAD_PATH = '/download';

// Downloads the source file as it is, rather than a converted output.
export const ORIGINAL = 'original';

export const downloadUrl = (videoId: string, variant: ProfileId | typeof ORIGINAL): string =>
  `${DOWNLOAD_PATH}/${encodeURIComponent(videoId)}/${variant}`;
