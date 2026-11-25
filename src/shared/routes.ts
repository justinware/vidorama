import type { ProfileId } from './profiles';

// Plain HTTP routes served alongside tRPC. Downloads use ordinary links rather than tRPC so the
// browser handles them natively: progress, resuming, saving to Files on an iPad.

// The server builds its route pattern from this (src/server/http/download.ts).
export const DOWNLOAD_PATH = '/download';

// Downloads the source file as it is, rather than a converted output.
export const ORIGINAL = 'original';

export const downloadUrl = (videoId: string, variant: ProfileId | typeof ORIGINAL): string =>
  `${DOWNLOAD_PATH}/${encodeURIComponent(videoId)}/${variant}`;

// The Files page, and the readable, bookmarkable URLs of the converted files it lists:
// `/files/kids/tv/Some Show/Season 1/Ep.mp4`. Only finished MP4s are served there.
export const FILES_PATH = '/files';

export const convertedFileUrl = (profile: ProfileId, relativePath: string): string =>
  `${FILES_PATH}/${profile}/${relativePath.split('/').map(encodeURIComponent).join('/')}`;
