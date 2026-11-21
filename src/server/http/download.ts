import type { BunRequest } from 'bun';

import { isProfileId } from '../../shared/profiles';
import { DOWNLOAD_PATH } from '../../shared/routes';
import { config } from '../config';
import { outputPathFor } from '../convert/outputs';
import { videoStore } from '../videos';

export const DOWNLOAD_ROUTE = `${DOWNLOAD_PATH}/:videoId/:profile` as const;

const notFound = () => new Response('Not found', { status: 404 });

// `Content-Disposition` for a download, with an ASCII fallback name for old clients and the real
// (possibly non-ASCII) name in RFC 5987 form for everything else.
const attachment = (fileName: string): string => {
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

// Name the browser saves the file as: the source's name with an .mp4 extension, so it reads
// naturally in an iPad's Files app or video player.
const downloadName = (relativePath: string): string => {
  const base = relativePath.slice(relativePath.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
  return `${base}.mp4`;
};

// Serves a finished output. The path comes from the store, never from the URL, so a request can
// only ever reach a converted file. Bun answers Range requests itself, which lets a large download
// resume after a dropped connection.
export const handleDownload = async (request: BunRequest<typeof DOWNLOAD_ROUTE>) => {
  const { videoId, profile } = request.params;
  if (!isProfileId(profile)) {
    return notFound();
  }
  const video = videoStore.get(videoId);
  if (!video || video.outputs[profile]?.status !== 'done') {
    return notFound();
  }

  const file = Bun.file(outputPathFor(config.outputDir, profile, video.relativePath));
  if (!(await file.exists())) {
    return notFound();
  }

  return new Response(file, {
    headers: {
      'Content-Type': 'video/mp4',
      'Content-Disposition': attachment(downloadName(video.relativePath)),
      'Accept-Ranges': 'bytes',
      // A re-conversion can replace the file under the same URL.
      'Cache-Control': 'no-store'
    }
  });
};
