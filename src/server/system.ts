import { existsSync } from 'node:fs';
import { arch, platform } from 'node:os';

import { PROFILE_IDS } from '../shared/profiles';
import type { SystemInfo, SystemSetting } from '../shared/system';
import { config } from './config';
import { describeEncoder, type FfmpegCapabilities, type VideoEncoder } from './convert/ffmpeg';
import { ENCODER_PROFILES } from './convert/profiles';
import { checkWritable, processUser } from './permissions';
import { publicProcedure, router } from './trpc';

// What startup found out, beyond the static config: the ffmpeg build, and which encoder is
// actually in use (VA-API can be requested but fail its check).
interface RuntimeState {
  ffmpeg: FfmpegCapabilities;
  encoder: VideoEncoder;
  // Why a requested VA-API encoder isn't being used, if it isn't.
  vaapiProblem: string | null;
}

let runtime: RuntimeState | null = null;
const startedAt = new Date();

export const setRuntimeState = (state: RuntimeState) => {
  runtime = state;
};

const isUnset = (env: string) => !process.env[env];

// A setting read from an environment variable.
const fromEnv = (label: string, env: string, value: string | number): SystemSetting => ({
  label,
  value: String(value),
  env,
  isDefault: isUnset(env)
});

const plain = (label: string, value: string): SystemSetting => ({ label, value });

const formatMbps = (kbps: number) =>
  `${(kbps / 1000).toLocaleString('en', { maximumFractionDigits: 1 })} Mbps`;

// e.g. "2026-12-03 07:06 UTC": the container's clock is usually UTC anyway.
const formatUtc = (date: Date) => `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

const describeProfileEncoding = (profile: (typeof PROFILE_IDS)[number], encoder: VideoEncoder) => {
  const settings = ENCODER_PROFILES[profile];
  const usesGpu = settings.useHardware && encoder.kind === 'vaapi';
  const quality = usesGpu
    ? `VA-API · QP ${settings.vaapiQp}`
    : `x264 ${config.x264Preset} · CRF ${settings.crf} · ≤${formatMbps(settings.maxrateKbps)}`;
  return `${quality} · ${settings.maxHeight}p · AAC ${settings.audioKbps}k`;
};

export const getSystemInfo = async (): Promise<SystemInfo> => {
  const encoder = runtime?.encoder ?? { kind: 'x264', preset: config.x264Preset };
  const ffmpeg = runtime?.ffmpeg;
  const vaapiRequested = config.videoEncoder === 'vaapi';

  const activeEncoder: SystemSetting = {
    label: 'Active encoder',
    value: describeEncoder(encoder)
  };
  if (vaapiRequested && encoder.kind !== 'vaapi') {
    activeEncoder.warning = runtime?.vaapiProblem
      ? `VA-API unavailable: ${runtime.vaapiProblem}`
      : 'VA-API unavailable';
  }

  const user = processUser();
  // Both must be writable for the delete buttons: sources in the media folder, conversions in
  // the output folder (which conversions themselves need too).
  const [mediaProblem, outputProblem] = await Promise.all([
    checkWritable(config.mediaDir, 'MEDIA_DIR'),
    checkWritable(config.outputDir, 'OUTPUT_DIR')
  ]);
  const folder = (label: string, env: string, dir: string, problem: string | null) => ({
    ...fromEnv(label, env, dir),
    ...(problem ? { warning: problem } : {})
  });

  return {
    sections: [
      {
        title: 'Server',
        settings: [
          fromEnv('Mode', 'NODE_ENV', process.env.NODE_ENV || 'development'),
          plain('Runtime', `Bun ${Bun.version} · ${platform()}/${arch()}`),
          plain('In Docker', existsSync('/.dockerenv') ? 'Yes' : 'No'),
          ...(user ? [plain('User', user)] : []),
          fromEnv('Port', 'PORT', config.port),
          plain('Started', formatUtc(startedAt))
        ]
      },
      {
        title: 'Folders',
        settings: [
          folder('Media', 'MEDIA_DIR', config.mediaDir, mediaProblem),
          folder('Output', 'OUTPUT_DIR', config.outputDir, outputProblem),
          fromEnv('Client', 'STATIC_DIR', config.staticDir)
        ]
      },
      {
        title: 'Library',
        settings: [
          fromEnv('Rescan every', 'SCAN_INTERVAL_SECONDS', `${config.scanIntervalMs / 1000}s`),
          fromEnv('Stable after', 'STABLE_SECONDS', `${config.stableMs / 1000}s`)
        ]
      },
      {
        title: 'ffmpeg',
        settings: [
          {
            label: 'Version',
            value: ffmpeg?.version ?? 'Not found',
            ...(ffmpeg?.version ? {} : { warning: 'Conversions are disabled' })
          },
          plain('Subtitle burn-in', ffmpeg?.canBurnTextSubtitles ? 'Yes (libass)' : 'No libass'),
          fromEnv('Requested encoder', 'VIDEO_ENCODER', config.videoEncoder),
          activeEncoder,
          fromEnv('x264 preset', 'X264_PRESET', config.x264Preset),
          ...(vaapiRequested
            ? [
                fromEnv('VA-API device', 'VAAPI_DEVICE', config.vaapiDevice),
                fromEnv(
                  'VA-API driver',
                  'LIBVA_DRIVER_NAME',
                  process.env.LIBVA_DRIVER_NAME || 'auto'
                )
              ]
            : []),
          fromEnv('Max at once', 'MAX_CONCURRENT_CONVERSIONS', config.maxConcurrentConversions)
        ]
      }
    ],
    profiles: PROFILE_IDS.map((profile) => ({
      profile,
      summary: describeProfileEncoding(profile, encoder)
    }))
  };
};

export const systemRouter = router({
  info: publicProcedure.query(() => getSystemInfo())
});
