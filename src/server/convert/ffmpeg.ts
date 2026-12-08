import { mkdir, rename, rm, symlink } from 'node:fs/promises';
import type { Subprocess } from 'bun';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join } from 'node:path';

import type { ProfileId } from '../../shared/profiles';
import { type EncoderProfile, ENCODER_PROFILES } from './profiles';
import { type ProbeResult, probeVideo } from './probe';

export interface FfmpegCapabilities {
  // Null when ffmpeg isn't installed / on the PATH.
  version: string | null;
  // The libass-backed `subtitles` filter, needed to burn in text subtitles.
  canBurnTextSubtitles: boolean;
}

// How the video is encoded. Everything before the encoder (decoding, scaling, subtitle burn-in)
// runs in software either way; with VA-API only the final, most expensive step moves to the GPU.
export type VideoEncoder = { kind: 'x264'; preset: string } | { kind: 'vaapi'; device: string };

export const describeEncoder = (encoder: VideoEncoder): string =>
  encoder.kind === 'x264'
    ? `x264 (software, preset ${encoder.preset})`
    : `VA-API (GPU, ${encoder.device})`;

const runForText = async (command: string[]): Promise<string | null> => {
  try {
    const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'ignore' });
    const [text, exitCode] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
    return exitCode === 0 ? text : null;
  } catch {
    return null;
  }
};

export const detectFfmpeg = async (): Promise<FfmpegCapabilities> => {
  const [versionText, filters, probeVersion] = await Promise.all([
    runForText(['ffmpeg', '-hide_banner', '-version']),
    runForText(['ffmpeg', '-hide_banner', '-filters']),
    runForText(['ffprobe', '-hide_banner', '-version'])
  ]);
  if (!versionText || !probeVersion) {
    return { version: null, canBurnTextSubtitles: false };
  }
  return {
    version: versionText.split('\n')[0]?.replace('ffmpeg version ', '').split(' ')[0] ?? 'unknown',
    canBurnTextSubtitles: /^\s*\S+\s+subtitles\s/m.test(filters ?? '')
  };
};

// Options that go before the input: VA-API needs its device opened up front.
const globalArgs = (encoder: VideoEncoder): string[] =>
  encoder.kind === 'vaapi' ? ['-vaapi_device', encoder.device] : [];

// The last filter step, which hands frames to the encoder in the form it wants: 8-bit 4:2:0 in
// memory for x264 (what iPad decoders expect, whatever the source), or uploaded to the GPU (NV12
// is the same 4:2:0 layout) for VA-API.
const encoderInputFilter = (encoder: VideoEncoder): string =>
  encoder.kind === 'vaapi' ? 'format=nv12,hwupload' : 'format=yuv420p';

const videoCodecArgs = (encoder: VideoEncoder, settings: EncoderProfile): string[] => {
  if (encoder.kind === 'vaapi') {
    return [
      '-c:v',
      'h264_vaapi',
      '-rc_mode',
      'CQP',
      '-qp',
      String(settings.vaapiQp),
      '-profile:v',
      'high',
      // h264_vaapi names levels without a trailing `.0` (`4`, `4.1`).
      '-level',
      settings.level.replace(/\.0$/, '')
    ];
  }
  return [
    '-c:v',
    'libx264',
    '-preset',
    encoder.preset,
    '-crf',
    String(settings.crf),
    '-maxrate',
    `${settings.maxrateKbps}k`,
    '-bufsize',
    `${settings.maxrateKbps * 2}k`,
    '-profile:v',
    'high',
    '-level:v',
    settings.level
  ];
};

// Checks VA-API encoding really works on this machine (driver, device permissions, H.264 support)
// by encoding one second of test video with the same settings a conversion uses. Returns null when
// it works, otherwise the reason it doesn't.
export const checkVaapi = async (device: string): Promise<string | null> => {
  const encoder: VideoEncoder = { kind: 'vaapi', device };
  try {
    const proc = Bun.spawn(
      [
        'ffmpeg',
        '-hide_banner',
        '-nostdin',
        '-loglevel',
        'error',
        ...globalArgs(encoder),
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=1280x720:rate=24:duration=1',
        '-vf',
        encoderInputFilter(encoder),
        // The settings of the profile that actually uses the GPU.
        ...videoCodecArgs(encoder, ENCODER_PROFILES.ours),
        '-f',
        'null',
        '-'
      ],
      { stdout: 'ignore', stderr: 'pipe' }
    );
    const [stderr, exitCode] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
    if (exitCode === 0) {
      return null;
    }
    return stderr.trim().split('\n').at(-1) || `ffmpeg exited with code ${exitCode}`;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

export interface ConvertOptions {
  input: string;
  output: string;
  profile: ProfileId;
  encoder: VideoEncoder;
  capabilities: FfmpegCapabilities;
  signal: AbortSignal;
  // `speed` is ffmpeg's encoding speed as a multiple of real time, once known.
  onProgress: (fraction: number, etaSeconds: number | null, speed: number | null) => void;
  // Hands over the ffmpeg process as it starts, so the queue can suspend and resume it.
  onSpawn?: (process: Subprocess) => void;
}

export interface ConvertResult {
  warning?: string;
}

export class ConversionCancelled extends Error {
  constructor() {
    super('Conversion cancelled');
  }
}

// ffmpeg itself failed while encoding (as opposed to the source being unreadable), which is worth
// retrying with a different encoder.
export class EncodeFailed extends Error {}

// The `subtitles` filter takes a file path inside the filter graph, where quotes, colons and
// backslashes all need escaping. Rather than escape arbitrary media paths, point it at a symlink
// with a known-safe name.
const SAFE_FILTER_PATH = /^[\w./-]+$/;

const createSubtitleSourceLink = async (input: string): Promise<string> => {
  const dir = join(tmpdir(), 'vidorama-subtitles');
  await mkdir(dir, { recursive: true });
  const link = join(dir, `${crypto.randomUUID()}${extname(input)}`);
  if (!SAFE_FILTER_PATH.test(link)) {
    throw new Error(`Temp folder path can't be used in a filter graph: ${link}`);
  }
  await symlink(input, link);
  return link;
};

interface VideoFilter {
  graph: string;
  warning?: string;
}

const buildVideoFilter = (
  probe: ProbeResult,
  options: ConvertOptions,
  subtitleSource: string | null
): VideoFilter => {
  const { maxWidth, maxHeight } = ENCODER_PROFILES[options.profile];
  // Fit within the profile's box, keep the aspect ratio, never upscale, keep dimensions even.
  const scale =
    `scale=w='min(${maxWidth},iw)':h='min(${maxHeight},ih)'` +
    ':force_original_aspect_ratio=decrease:force_divisible_by=2';
  const finish = `${encoderInputFilter(options.encoder)}[v]`;
  const video = `[0:${probe.videoStreamIndex}]`;
  const forced = probe.forcedSubtitle;

  if (forced?.kind === 'image') {
    // Picture subtitles are composited at source resolution, then scaled with the video.
    return {
      graph: `${video}[0:${forced.streamIndex}]overlay=eof_action=pass,${scale},${finish}`
    };
  }
  if (forced?.kind === 'text' && subtitleSource) {
    return {
      graph: `${video}${scale},subtitles=filename=${subtitleSource}:si=${forced.subtitleIndex},${finish}`
    };
  }
  if (forced?.kind === 'text' && !options.capabilities.canBurnTextSubtitles) {
    return {
      graph: `${video}${scale},${finish}`,
      warning: `Forced ${forced.codec} subtitles were not burned in: this ffmpeg has no libass (subtitles filter)`
    };
  }
  return { graph: `${video}${scale},${finish}` };
};

const buildArgs = (
  probe: ProbeResult,
  options: ConvertOptions,
  filterGraph: string,
  partialOutput: string
): string[] => {
  const settings = ENCODER_PROFILES[options.profile];
  const audio =
    probe.audioStreamIndex === null
      ? ['-an']
      : [
          '-map',
          `0:${probe.audioStreamIndex}`,
          '-c:a',
          'aac',
          '-b:a',
          `${settings.audioKbps}k`,
          // Downmix surround to stereo: iPad speakers and headphones are two channels anyway.
          '-ac',
          '2'
        ];

  return [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-nostats',
    '-progress',
    'pipe:1',
    '-stats_period',
    '1',
    ...globalArgs(options.encoder),
    '-i',
    options.input,
    '-filter_complex',
    filterGraph,
    '-map',
    '[v]',
    ...videoCodecArgs(options.encoder, settings),
    ...audio,
    // No other subtitle or data streams: forced subtitles are already in the picture.
    '-sn',
    '-dn',
    // The title players show is the file's name (as Radarr/Sonarr named it), not the source's
    // own title tag, which ffmpeg would otherwise copy over and is often the original release
    // name (`Film.2012.1080p.BluRay…`).
    '-metadata',
    `title=${basename(options.input, extname(options.input))}`,
    // Index at the front, so playback can start before the whole file is read.
    '-movflags',
    '+faststart',
    '-f',
    'mp4',
    '-y',
    partialOutput
  ];
};

// Reads ffmpeg's `-progress` key=value blocks from stdout and reports each completed block.
const readProgress = async (
  stdout: ReadableStream<Uint8Array>,
  durationSeconds: number,
  onProgress: ConvertOptions['onProgress']
) => {
  const decoder = new TextDecoder();
  let buffer = '';
  let outTimeSeconds = 0;
  let speed: number | null = null;

  for await (const chunk of stdout) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      const [key, value = ''] = line.trim().split('=');
      if (key === 'out_time_us') {
        const micros = Number(value);
        if (Number.isFinite(micros) && micros >= 0) {
          outTimeSeconds = micros / 1_000_000;
        }
      } else if (key === 'speed') {
        const parsed = Number.parseFloat(value);
        speed = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
      } else if (key === 'progress') {
        const fraction = Math.min(outTimeSeconds / durationSeconds, 1);
        const eta = speed ? Math.max(durationSeconds - outTimeSeconds, 0) / speed : null;
        onProgress(fraction, eta, speed);
      }
    }
  }
};

// Converts `input` to an iPad-friendly MP4 at `output`. Writes to a `.partial` file first and only
// renames on success, so a finished-looking file is always complete.
export const convertVideo = async (options: ConvertOptions): Promise<ConvertResult> => {
  const { input, output, capabilities, signal, onProgress, onSpawn } = options;

  const probe = await probeVideo(input, signal);
  const partialOutput = `${output}.partial`;
  await mkdir(dirname(output), { recursive: true });

  const needsSubtitleSource =
    probe.forcedSubtitle?.kind === 'text' && capabilities.canBurnTextSubtitles;
  const subtitleSource = needsSubtitleSource ? await createSubtitleSourceLink(input) : null;
  const filter = buildVideoFilter(probe, options, subtitleSource);

  try {
    // `nice` keeps the download server responsive: conversion yields to everything else.
    const proc = Bun.spawn(
      ['nice', '-n', '10', 'ffmpeg', ...buildArgs(probe, options, filter.graph, partialOutput)],
      { stdout: 'pipe', stderr: 'pipe', signal }
    );
    onSpawn?.(proc);
    const [, stderr, exitCode] = await Promise.all([
      readProgress(proc.stdout, probe.durationSeconds, onProgress),
      new Response(proc.stderr).text(),
      proc.exited
    ]);

    if (signal.aborted) {
      throw new ConversionCancelled();
    }
    if (exitCode !== 0) {
      const reason = stderr.trim().split('\n').at(-1);
      throw new EncodeFailed(reason ? `ffmpeg: ${reason}` : `ffmpeg exited with code ${exitCode}`);
    }

    await rename(partialOutput, output);
    return filter.warning ? { warning: filter.warning } : {};
  } catch (error) {
    await rm(partialOutput, { force: true });
    throw signal.aborted ? new ConversionCancelled() : error;
  } finally {
    if (subtitleSource) {
      await rm(subtitleSource, { force: true });
    }
  }
};
