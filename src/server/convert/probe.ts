// Reads a source file's streams with ffprobe and picks what to convert: the main video, the main
// audio track, and a forced subtitle track (the foreign-language-dialogue kind) if there is one.

interface ProbeStream {
  index: number;
  codec_type: 'video' | 'audio' | 'subtitle' | 'data' | 'attachment';
  codec_name?: string;
  disposition?: Record<string, number>;
  tags?: Record<string, string>;
}

interface ProbeOutput {
  streams: ProbeStream[];
  format: { duration?: string };
}

// Subtitle codecs that are pictures rather than text; they burn in with `overlay`, not libass.
const IMAGE_SUBTITLE_CODECS = new Set([
  'hdmv_pgs_subtitle',
  'dvd_subtitle',
  'dvb_subtitle',
  'xsub'
]);

export interface ForcedSubtitle {
  // Absolute stream index, for `-map`/`[0:N]`.
  streamIndex: number;
  // Position among subtitle streams only, which is what the `subtitles` filter's `si` expects.
  subtitleIndex: number;
  kind: 'text' | 'image';
  codec: string;
}

export interface ProbeResult {
  durationSeconds: number;
  videoStreamIndex: number;
  audioStreamIndex: number | null;
  forcedSubtitle: ForcedSubtitle | null;
}

const tag = (stream: ProbeStream, name: string): string =>
  stream.tags?.[name] ?? stream.tags?.[name.toUpperCase()] ?? '';

const isFlagged = (stream: ProbeStream, flag: string): boolean => stream.disposition?.[flag] === 1;

const isEnglish = (stream: ProbeStream): boolean => ['eng', 'en'].includes(tag(stream, 'language'));

const isCommentary = (stream: ProbeStream): boolean =>
  isFlagged(stream, 'comment') || /commentary/i.test(tag(stream, 'title'));

// The main audio track: the default one, else English, else the first; commentary tracks last.
const pickAudio = (streams: ProbeStream[]): ProbeStream | undefined => {
  const audio = streams.filter((s) => s.codec_type === 'audio');
  const candidates = audio.filter((s) => !isCommentary(s));
  const pool = candidates.length > 0 ? candidates : audio;
  return pool.find((s) => isFlagged(s, 'default')) ?? pool.find(isEnglish) ?? pool[0];
};

// A forced track (flagged, or titled "Forced"), preferring English when there are several.
const pickForcedSubtitle = (streams: ProbeStream[]): ForcedSubtitle | null => {
  const subtitles = streams.filter((s) => s.codec_type === 'subtitle');
  const forced = subtitles.filter(
    (s) => isFlagged(s, 'forced') || /\bforced\b/i.test(tag(s, 'title'))
  );
  const chosen = forced.find(isEnglish) ?? forced[0];
  if (!chosen) {
    return null;
  }
  const codec = chosen.codec_name ?? 'unknown';
  return {
    streamIndex: chosen.index,
    subtitleIndex: subtitles.indexOf(chosen),
    kind: IMAGE_SUBTITLE_CODECS.has(codec) ? 'image' : 'text',
    codec
  };
};

export const probeVideo = async (input: string, signal: AbortSignal): Promise<ProbeResult> => {
  const proc = Bun.spawn(
    ['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', input],
    { stdout: 'pipe', stderr: 'pipe', signal }
  );
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited
  ]);
  if (exitCode !== 0) {
    // ffprobe prefixes errors with the input path, which the row already shows.
    const lastLine = stderr.trim().split('\n').at(-1)?.replace(`${input}: `, '');
    const reason = lastLine || `exit code ${exitCode}`;
    throw new Error(
      `Not a video ffmpeg can read: the file may be incomplete or corrupt (${reason})`
    );
  }

  const { streams, format } = JSON.parse(stdout) as ProbeOutput;
  // Skip embedded cover art, which shows up as a one-frame video stream.
  const video = streams.find((s) => s.codec_type === 'video' && !isFlagged(s, 'attached_pic'));
  if (!video) {
    throw new Error('No video stream found');
  }
  const durationSeconds = Number(format.duration);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error('Could not determine the video duration');
  }

  return {
    durationSeconds,
    videoStreamIndex: video.index,
    audioStreamIndex: pickAudio(streams)?.index ?? null,
    forcedSubtitle: pickForcedSubtitle(streams)
  };
};
