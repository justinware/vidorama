import type { ProfileId } from './profiles';

// A finished converted file, as listed on the Files page.
export interface ConvertedFile {
  profile: ProfileId;
  // Within the profile's folder, mirroring the media folder: `tv/Some Show/Season 1/Ep.mp4`.
  relativePath: string;
  name: string;
  sizeBytes: number;
  // When the conversion finished (the file's modification time), epoch ms.
  convertedAt: number;
}
