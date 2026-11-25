import { join } from 'node:path';

import type { BunRequest } from 'bun';

import { isProfileId } from '../../shared/profiles';
import { DOWNLOAD_PATH, ORIGINAL } from '../../shared/routes';
import { config } from '../config';
import { outputPathFor } from '../convert/outputs';
import { videoStore } from '../videos';

// The last segment is an output profile, or `original` for the source file itself.
export const DOWNLOAD_ROUTE = `${DOWNLOAD_PATH}/:videoId/:variant` as const;

export const notFound = () => new Response('Not found', { status: 404 });

// `Content-Disposition` for a download, with an ASCII fallback name for old clients and the real
// (possibly non-ASCII) name in RFC 5987 form for everything else.
export const attachment = (fileName: string): string => {
  // Accents stripped (é → e) before anything still non-ASCII is replaced.
  const fallback = fileName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
};

const fileNameOf = (relativePath: string): string =>
  relativePath.slice(relativePath.lastIndexOf('/') + 1);

// Name a converted file is saved as: the source's name with an .mp4 extension, so it reads
// naturally in an iPad's Files app or video player.
const outputName = (relativePath: string): string =>
  `${fileNameOf(relativePath).replace(/\.[^.]+$/, '')}.mp4`;

const SOURCE_TYPES: Record<string, string> = {
  mkv: 'video/x-matroska',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  webm: 'video/webm'
};

const sourceType = (relativePath: string): string =>
  SOURCE_TYPES[relativePath.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream';

// Sends a file as a download, or 404 if it's not there.
export const sendFile = async (path: string, contentType: string, fileName: string) => {
  const file = Bun.file(path);
  if (!(await file.exists())) {
    return notFound();
  }
  return new Response(file, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': attachment(fileName),
      'Accept-Ranges': 'bytes',
      // A re-conversion can replace the file under the same URL.
      'Cache-Control': 'no-store'
    }
  });
};

// Serves a finished output, or the original source file (to check it before converting). Paths
// come from the store, never from the URL, so a request can only reach a listed video or a
// converted file. Bun answers Range requests itself, which lets a large download resume after a
// dropped connection.
export const handleDownload = async (request: BunRequest<typeof DOWNLOAD_ROUTE>) => {
  const { videoId, variant } = request.params;
  const video = videoStore.get(videoId);
  if (!video) {
    return notFound();
  }
  if (variant === ORIGINAL) {
    return sendFile(
      join(videoStore.mediaDir, video.relativePath),
      sourceType(video.relativePath),
      fileNameOf(video.relativePath)
    );
  }
  if (!isProfileId(variant) || video.outputs[variant]?.status !== 'done') {
    return notFound();
  }
  return sendFile(
    outputPathFor(config.outputDir, variant, video.relativePath),
    'video/mp4',
    outputName(video.relativePath)
  );
};
