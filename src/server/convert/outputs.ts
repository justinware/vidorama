import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { PROFILE_IDS, type ProfileId } from '../../shared/profiles';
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
