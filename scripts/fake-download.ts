// Simulates a download landing in the local test library, for exercising the folder watcher: makes
// a short real video in a temp folder, then trickles it into the media folder in chunks, the way a
// copy across disks would. The result is playable and converts like any other file.
//
//   bun run fake-download                             # movies/Fake Movie <time>.mkv, copied over 15 s
//   bun run fake-download tv "Show/Season 1/Show S01E01" --seconds=5
//
// --seconds is how long the copy takes, not the video's length (always 30 s of 720p). Needs ffmpeg.

import { mkdir, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    seconds: { type: 'string', default: '15' }
  }
});

const mediaDir = resolve(process.env.MEDIA_DIR ?? './dev-media');
// Guard against writing test files into a real library: only allow a folder inside this repo.
if (relative(process.cwd(), mediaDir).startsWith('..')) {
  console.error(`Refusing to write outside the project: MEDIA_DIR is ${mediaDir}`);
  process.exit(1);
}

const [library = 'movies', name = `Fake Movie ${new Date().toLocaleTimeString()}`] = positionals;
const target = join(mediaDir, library, `${name.replaceAll(':', '.')}.mkv`);
const copyMs = Number(values.seconds) * 1000;

// 1. Make the source video somewhere the watcher can't see it.
const workDir = await mkdtemp(join(tmpdir(), 'vidorama-fake-'));
const source = join(workDir, 'source.mkv');
const ffmpeg = Bun.spawn(
  [
    'ffmpeg',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=1280x720:rate=24:duration=30',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=330:duration=30',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-c:a',
    'aac',
    source
  ],
  { stdout: 'inherit', stderr: 'inherit' }
);
if ((await ffmpeg.exited) !== 0) {
  console.error('ffmpeg failed to make the source video');
  await rm(workDir, { recursive: true, force: true });
  process.exit(1);
}

// 2. Copy it into the media folder slowly.
const bytes = new Uint8Array(await Bun.file(source).arrayBuffer());
const CHUNKS = 50;
const chunkBytes = Math.ceil(bytes.length / CHUNKS);

await mkdir(dirname(target), { recursive: true });
const file = await open(target, 'w');
console.log(
  `Copying ${(bytes.length / 1024 / 1024).toFixed(1)} MB to ${target} over ${values.seconds}s…`
);
for (let offset = 0; offset < bytes.length; offset += chunkBytes) {
  await file.write(bytes.subarray(offset, offset + chunkBytes));
  await Bun.sleep(copyMs / CHUNKS);
}
await file.close();
await rm(workDir, { recursive: true, force: true });
console.log('Done. It should appear in the table once STABLE_SECONDS has passed.');
