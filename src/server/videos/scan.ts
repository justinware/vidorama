import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const VIDEO_EXTENSIONS = new Set([
  '.mkv',
  '.mp4',
  '.m4v',
  '.avi',
  '.mov',
  '.wmv',
  '.webm',
  '.ts',
  '.m2ts'
]);

// Release "sample" clips that sometimes travel with a download, e.g. `film-sample.mkv`.
const SAMPLE_PATTERN = /(^|[\W_])sample([\W_]|$)/i;

export interface FileInfo {
  // Always `/`-separated, whatever the platform.
  relativePath: string;
  name: string;
  sizeBytes: number;
  mtimeMs: number;
  // Status-change time: when the file was moved into the folder (a rename updates it).
  ctimeMs: number;
}

const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf('.');
  return dot === -1 ? '' : name.slice(dot).toLowerCase();
};

const isHidden = (relativePath: string): boolean =>
  relativePath.split('/').some((segment) => segment.startsWith('.'));

export const isVideoFile = (name: string): boolean =>
  VIDEO_EXTENSIONS.has(extensionOf(name)) && !SAMPLE_PATTERN.test(name);

// True when the folder exists and is a directory we can read.
export const isReadableDirectory = async (path: string): Promise<boolean> => {
  try {
    const info = await stat(path);
    if (!info.isDirectory()) {
      return false;
    }
    await readdir(path);
    return true;
  } catch {
    return false;
  }
};

// Every video file anywhere under `root`. Hidden files and folders are skipped, which also skips
// the dot-prefixed temp files that tools like rsync write before renaming into place.
export const scanVideoFiles = async (root: string): Promise<FileInfo[]> => {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });

  const candidates = entries
    .filter((entry) => entry.isFile() && isVideoFile(entry.name))
    .map((entry) => {
      const absolutePath = join(entry.parentPath, entry.name);
      return { absolutePath, relativePath: relative(root, absolutePath).split(sep).join('/') };
    })
    .filter(({ relativePath }) => !isHidden(relativePath));

  const results = await Promise.all(
    candidates.map(async ({ absolutePath, relativePath }): Promise<FileInfo | null> => {
      try {
        const info = await stat(absolutePath);
        return {
          relativePath,
          name: relativePath.slice(relativePath.lastIndexOf('/') + 1),
          sizeBytes: info.size,
          mtimeMs: info.mtimeMs,
          ctimeMs: info.ctimeMs
        };
      } catch {
        // Deleted or moved between readdir and stat.
        return null;
      }
    })
  );

  return results.filter((file): file is FileInfo => file !== null);
};
