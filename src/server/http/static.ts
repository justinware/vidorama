import { stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';

// Serves the built client (`vite build` output) so one Bun process runs the whole app. In dev,
// Vite serves the client instead and this folder may not exist.

const isFile = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

export const hasBuiltClient = (staticDir: string): Promise<boolean> =>
  isFile(join(staticDir, 'index.html'));

export const createStaticHandler = (staticDir: string) => {
  const root = resolve(staticDir);
  const indexPath = join(root, 'index.html');

  return async (request: Request): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405 });
    }

    let pathname: string;
    try {
      pathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response('Bad request', { status: 400 });
    }

    // Resolve inside the static folder only; `..` can't climb out of it.
    const filePath = resolve(root, `.${pathname}`);
    const insideRoot = filePath.startsWith(root + sep);
    if (insideRoot && (await isFile(filePath))) {
      // Vite fingerprints everything under assets/, so those can be cached for good.
      const immutable = pathname.startsWith('/assets/');
      return new Response(Bun.file(filePath), {
        headers: {
          'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache'
        }
      });
    }

    // A missing file with an extension is a real 404; anything else gets the app.
    if (extname(pathname) !== '' || !(await isFile(indexPath))) {
      return new Response('Not found', { status: 404 });
    }
    return new Response(Bun.file(indexPath), { headers: { 'Cache-Control': 'no-cache' } });
  };
};
