import type { ProfileId } from '../../shared/profiles';

// Encoder settings per output profile. Both use H.264 + AAC stereo in MP4, which every target iPad
// decodes in hardware. The download server's 2011 Sandy Bridge CPU can't encode HEVC in hardware,
// and software HEVC would take many hours per film.
//
// With x264 (software), quality is "capped CRF": constant quality (`crf`, lower is better and
// bigger) with a bitrate ceiling (`maxrateKbps`) so busy scenes can't balloon the file. The cap
// also bounds the file size: roughly (maxrate + audio) × duration at worst.
//
// With VA-API (the Intel GPU), quality is constant QP (`vaapiQp`, lower is better and bigger): the
// closest hardware equivalent to CRF, and the mode the old i965 driver reliably supports. The GPU
// is several times faster than x264 but needs much more bitrate for the same quality (a 720p film
// came out around 2.4 GB), so only profiles where speed matters more than size use it
// (`useHardware`).
//
// Sources are never upscaled.
export interface EncoderProfile {
  maxWidth: number;
  maxHeight: number;
  // Encode on the GPU when one is available; otherwise always x264.
  useHardware: boolean;
  crf: number;
  maxrateKbps: number;
  vaapiQp: number;
  // H.264 level: an upper bound the decoder must support. 4.0 suits the A8X in the iPad Air 2.
  level: string;
  audioKbps: number;
}

export const ENCODER_PROFILES: Record<ProfileId, EncoderProfile> = {
  // Older, small-storage iPads, watched by kids: small files matter more than fine detail or
  // conversion time, so always the more efficient x264. The 1.3 Mbps cap keeps a 100-minute film
  // to about 1 GB at most; cartoons usually come in well under.
  kids: {
    maxWidth: 1280,
    maxHeight: 720,
    useHardware: false,
    crf: 23,
    maxrateKbps: 1_300,
    vaapiQp: 26,
    level: '4.0',
    audioKbps: 96
  },
  // iPad 11th Gen: full HD, higher quality, plenty of space, so the fast GPU encoder is fine.
  ours: {
    maxWidth: 1920,
    maxHeight: 1080,
    useHardware: true,
    crf: 21,
    maxrateKbps: 6_000,
    vaapiQp: 23,
    level: '4.1',
    audioKbps: 160
  }
};
