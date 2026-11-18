// Simulates a download landing in the local test library, for exercising the folder watcher
// without real media: writes a junk `.mkv` slowly, the way a copy across disks would.
//
//   bun run fake-download                       # movies/Fake Movie <time>.mkv, 200 MB over 15 s
//   bun run fake-download tv "Show/Season 1/Show S01E01" --mb=50 --seconds=5
//
// The file isn't a playable video; drop a real MKV into dev-media/ to test conversion later.

import { mkdir, open } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({
  args: Bun.argv.slice(2),
  allowPositionals: true,
  options: {
    mb: { type: 'string', default: '200' },
    seconds: { type: 'string', default: '15' }
  }
});

const mediaDir = resolve(process.env.MEDIA_DIR ?? './dev-media');
// Guard against writing junk into a real library: only allow a folder inside this repo.
if (relative(process.cwd(), mediaDir).startsWith('..')) {
  console.error(`Refusing to write outside the project: MEDIA_DIR is ${mediaDir}`);
  process.exit(1);
}

const [library = 'movies', name = `Fake Movie ${new Date().toLocaleTimeString()}`] = positionals;
const target = join(mediaDir, library, `${name.replaceAll(':', '.')}.mkv`);
const totalBytes = Number(values.mb) * 1024 * 1024;
const durationMs = Number(values.seconds) * 1000;

const CHUNK_BYTES = 1024 * 1024;
const chunks = Math.ceil(totalBytes / CHUNK_BYTES);
const delayMs = durationMs / chunks;
const chunk = new Uint8Array(CHUNK_BYTES);

await mkdir(dirname(target), { recursive: true });
const file = await open(target, 'w');
console.log(`Writing ${values.mb} MB to ${target} over ${values.seconds}s…`);
for (let i = 0; i < chunks; i++) {
  await file.write(chunk);
  await Bun.sleep(delayMs);
}
await file.close();
console.log('Done. It should appear in the table once STABLE_SECONDS has passed.');
