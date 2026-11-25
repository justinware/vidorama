import { resolve, sep } from 'node:path';

import { isProfileId } from '../../shared/profiles';
import { FILES_PATH } from '../../shared/routes';
import { config } from '../config';
import { isConvertedFileName } from '../convert/outputs';
import { notFound, sendFile } from './download';

export const FILES_ROUTE = `${FILES_PATH}/*` as const;

type Handler = (request: Request) => Response | Promise<Response>;

// Serves converted files at readable URLs (`/files/kids/tv/Some Show/Season 1/Ep.mp4`) for the
// Files page, as downloads. Only finished MP4s inside a profile's folder: never `.partial` files,
// the queue file or anything hidden, and nothing outside OUTPUT_DIR. Any other path under
// /files is the page itself, so it goes to `page` (the built client).
export const createFilesHandler =
  (page: Handler): Handler =>
  async (request) => {
    const rest = new URL(request.url).pathname.slice(FILES_PATH.length + 1);
    let segments: string[];
    try {
      segments = rest.split('/').map(decodeURIComponent);
    } catch {
      return notFound();
    }

    const [profile = '', ...path] = segments;
    const fileName = path.at(-1) ?? '';
    if (!isProfileId(profile) || !isConvertedFileName(fileName)) {
      // Something that looks like a file but isn't one we serve, or else a page URL.
      return rest.includes('.') ? notFound() : page(request);
    }
    if (
      path.some((segment) => segment === '' || segment.startsWith('.') || /[/\\]/.test(segment))
    ) {
      return notFound();
    }

    const root = resolve(config.outputDir, profile);
    const target = resolve(root, ...path);
    if (!target.startsWith(root + sep)) {
      return notFound();
    }
    return sendFile(target, 'video/mp4', fileName);
  };
