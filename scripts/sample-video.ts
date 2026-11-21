// Generates a real, playable test MKV in the local test library, for trying out conversions
// without real media. Writes to a hidden temp file and renames it into place, like a mover would.
//
//   bun run sample-video                                   # movies/Sample Movie <time>.mkv, 60 s 1080p
//   bun run sample-video movies "Long Film" --seconds=600 --size=1920x1080 --subs
//
// Options: --seconds (length), --size (WxH), --subs (adds a forced English text subtitle track),
// --surround (5.1 audio instead of stereo, to exercise the downmix).

import { mkdir, rename } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    seconds: { type: 'string', default: '60' },
    size: { type: 'string', default: '1920x1080' },
    subs: { type: 'boolean', default: false },
    surround: { type: 'boolean', default: false }
  }
});

const mediaDir = resolve(process.env.MEDIA_DIR ?? './dev-media');
// Guard against writing test files into a real library: only allow a folder inside this repo.
if (relative(process.cwd(), mediaDir).startsWith('..')) {
  console.error(`Refusing to write outside the project: MEDIA_DIR is ${mediaDir}`);
  process.exit(1);
}

const [library = 'movies', name = `Sample Movie ${new Date().toLocaleTimeString()}`] = positionals;
const target = join(mediaDir, library, `${name.replaceAll(':', '.')}.mkv`);
// `name` may include subfolders (e.g. `Show/Season 1/Episode`); temp files sit beside the target.
const fileName = basename(target);
const temp = join(dirname(target), `.${fileName}.tmp`);
const seconds = Number(values.seconds);

await mkdir(dirname(target), { recursive: true });

const inputs = [
  ['-f', 'lavfi', '-i', `testsrc2=size=${values.size}:rate=24:duration=${seconds}`],
  ['-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`]
];
const maps = ['-map', '0:v', '-map', '1:a'];
const subtitleArgs: string[] = [];

if (values.subs) {
  // One forced cue every 10 seconds, like occasional foreign-language dialogue.
  const cues: string[] = [];
  for (let start = 2, n = 1; start < seconds; start += 10, n++) {
    const stamp = (s: number) =>
      `00:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')},000`;
    cues.push(
      `${n}\n${stamp(start)} --> ${stamp(Math.min(start + 4, seconds))}\nForced subtitle ${n}\n`
    );
  }
  const srt = join(dirname(target), `.${fileName}.srt`);
  await Bun.write(srt, cues.join('\n'));
  inputs.push(['-i', srt]);
  maps.push('-map', '2:s');
  subtitleArgs.push(
    '-c:s',
    'srt',
    '-disposition:s:0',
    'forced',
    '-metadata:s:s:0',
    'language=eng',
    '-metadata:s:s:0',
    'title=Forced'
  );
}

const command = [
  'ffmpeg',
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  ...inputs.flat(),
  ...maps,
  '-c:v',
  'libx264',
  '-preset',
  'ultrafast',
  '-crf',
  '18',
  '-c:a',
  'aac',
  '-ac',
  values.surround ? '6' : '2',
  ...subtitleArgs,
  '-f',
  'matroska',
  temp
];

console.log(`Generating ${seconds}s ${values.size} test video…`);
const proc = Bun.spawn(command, { stdout: 'inherit', stderr: 'inherit' });
if ((await proc.exited) !== 0) {
  console.error('ffmpeg failed');
  process.exit(1);
}
if (values.subs) {
  await Bun.file(join(dirname(target), `.${fileName}.srt`)).delete();
}
await rename(temp, target);
console.log(`Created ${target}`);
