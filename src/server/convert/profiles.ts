import type { ProfileId } from '../../shared/profiles';

// Encoder settings per output profile. Both use H.264 + AAC stereo in MP4, which every target iPad
// decodes in hardware. The download server's 2011 Sandy Bridge CPU can't encode HEVC in hardware,
// and software HEVC would take many hours per film.
//
// Quality is "capped CRF": constant quality (`crf`, lower is better and bigger) with a bitrate
// ceiling (`maxrate`) so busy scenes can't balloon the file. Sources are never upscaled.
export interface EncoderProfile {
  maxWidth: number;
  maxHeight: number;
  crf: number;
  maxrateKbps: number;
  // H.264 level: an upper bound the decoder must support. 4.0 suits the A8X in the iPad Air 2.
  level: string;
  audioKbps: number;
}

export const ENCODER_PROFILES: Record<ProfileId, EncoderProfile> = {
  // Older, small-storage iPads, watched by kids: small files matter more than fine detail.
  kids: {
    maxWidth: 1280,
    maxHeight: 720,
    crf: 23,
    maxrateKbps: 2_500,
    level: '4.0',
    audioKbps: 128
  },
  // iPad 11th Gen: full HD, higher quality.
  ours: {
    maxWidth: 1920,
    maxHeight: 1080,
    crf: 21,
    maxrateKbps: 6_000,
    level: '4.1',
    audioKbps: 160
  }
};
