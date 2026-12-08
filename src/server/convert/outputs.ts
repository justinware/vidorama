import { readdir, rm, stat } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';

import { PROFILE_IDS, type ProfileId } from '../../shared/profiles';
import type { ConvertedFile } from '../../shared/files';
import type { OutputState } from '../../shared/video';

// Converted files mirror the media folder's layout under one folder per profile, e.g.
// `<OUTPUT_DIR>/kids/movies/Some Film (2024)/Some.Film.2024.mp4`.
export const outputPathFor = (
  outputDir: string,
  profile: ProfileId,
  relativePath: string
): string => {
  const withoutExtension = relativePath.replace(/\.[^./]+$/, '');
  return join(outputDir, profile, `${withoutExtension}.mp4`);
};

// Finished outputs already on disk for a video, so conversions survive server restarts without a
// database: the file being there is the record.
export const findExistingOutputs = async (
  outputDir: string,
  relativePath: string
): Promise<Partial<Record<ProfileId, OutputState>>> => {
  const outputs: Partial<Record<ProfileId, OutputState>> = {};
  await Promise.all(
    PROFILE_IDS.map(async (profile) => {
      try {
        const info = await stat(outputPathFor(outputDir, profile, relativePath));
        if (info.isFile()) {
          outputs[profile] = { status: 'done', sizeBytes: info.size };
        }
      } catch {
        // Not converted to this profile.
      }
    })
  );
  return outputs;
};

// Removes `.partial` files left behind if the server stopped mid-conversion.
export const removeLeftoverPartials = async (outputDir: string): Promise<number> => {
  let entries;
  try {
    entries = await readdir(outputDir, { recursive: true, withFileTypes: true });
  } catch {
    // No output folder yet.
    return 0;
  }
  const partials = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.partial'));
  await Promise.all(
    partials.map((entry) => rm(join(entry.parentPath, entry.name), { force: true }))
  );
  return partials.length;
};

// A finished output: an .mp4 that isn't hidden (and so not the queue file, or anything else
// dotted). Unfinished ones end in .partial, so never match.
export const isConvertedFileName = (name: string) =>
  name.toLowerCase().endsWith('.mp4') && !name.startsWith('.');

// The file on disk that a converted file's path names (profile, then the path within its folder,
// as on the Files page), or null unless it's a finished MP4 inside that profile's folder: never a
// `.partial` file, the queue file, anything hidden, or anything outside OUTPUT_DIR.
export const resolveConvertedFile = (
  outputDir: string,
  profile: ProfileId,
  segments: string[]
): string | null => {
  if (!isConvertedFileName(segments.at(-1) ?? '')) {
    return null;
  }
  const unsafe = (segment: string) =>
    segment === '' || segment.startsWith('.') || /[/\\]/.test(segment);
  if (segments.some(unsafe)) {
    return null;
  }
  const root = resolve(outputDir, profile);
  const target = resolve(root, ...segments);
  return target.startsWith(root + sep) ? target : null;
};

// Every finished converted file, for the Files page. Read from disk each time, so it includes
// outputs whose source has since been removed from the media folder.
export const listConvertedFiles = async (outputDir: string): Promise<ConvertedFile[]> => {
  const perProfile = await Promise.all(
    PROFILE_IDS.map(async (profile) => {
      const root = join(outputDir, profile);
      let entries;
      try {
        entries = await readdir(root, { recursive: true, withFileTypes: true });
      } catch {
        // Nothing converted to this profile yet.
        return [];
      }
      const files = entries.filter((entry) => entry.isFile() && isConvertedFileName(entry.name));
      const listed = await Promise.all(
        files.map(async (entry): Promise<ConvertedFile | null> => {
          const path = join(entry.parentPath, entry.name);
          const relativePath = relative(root, path).split(sep).join('/');
          // Skip anything inside a hidden folder.
          if (relativePath.split('/').some((segment) => segment.startsWith('.'))) {
            return null;
          }
          try {
            const info = await stat(path);
            return {
              profile,
              relativePath,
              name: entry.name,
              sizeBytes: info.size,
              convertedAt: info.mtimeMs
            };
          } catch {
            // Deleted while listing.
            return null;
          }
        })
      );
      return listed.filter((file) => file !== null);
    })
  );
  return perProfile.flat();
};
