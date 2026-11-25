# Vidorama

Video converter and download tool

A [Ware Square](https://www.npmjs.com/package/@ware-square/shell) app: a Vite + React client inside the shared `<Shell>`, talking to a Bun server over [tRPC](https://trpc.io) (batched HTTP for queries/mutations, Server-Sent Events for live updates).

## Commands

| Command            | What it does                                   |
| ------------------ | ---------------------------------------------- |
| `bun run dev`      | Start the Vite client (:5173) and Bun server (:3001) together |
| `bun run dev:client` / `dev:server` | Start either one on its own |
| `bun run build`    | Production build into `dist/`                  |
| `bun run start`    | Run the Bun server on its own, hosting the built app, API and downloads on one port (:3001) |
| `bun run preview`  | Serve the production build locally             |
| `bun run compile`  | TypeScript type check                          |
| `bun run fake-download [library] [name] [--mb=200] [--seconds=15]` | Simulate a download slowly landing in the local test library |
| `bun run sample-video [library] [name] [--seconds=60] [--size=1920x1080] [--subs] [--surround]` | Generate a real, playable test MKV in the local test library (needs ffmpeg) |
| `bun run favicons` | Regenerate `public/` favicons from the brand mark |

## Configuration

The server reads `.env` (committed defaults) and then `.env.local` (git-ignored, per machine); Vite reads the same files for the proxy port.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MEDIA_DIR` | `/home/dockeruser/docker/data/media` | Media library root. Every video beneath it is listed; the first folder level (`movies/`, `tv/`) is the Library column. The server needs read access, so run it as the user owning the media. |
| `PORT` | `3001` | Bun server port |
| `SCAN_INTERVAL_SECONDS` | `60` | Full rescan cadence, a safety net for missed watch events |
| `OUTPUT_DIR` | `./converted` | Where converted MP4s go: `<OUTPUT_DIR>/<profile>/<same path as the source>.mp4`. Needs write access. |
| `MAX_CONCURRENT_CONVERSIONS` | `1` | ffmpeg processes at once; each already uses every core |
| `X264_PRESET` | `medium` | x264 speed/size trade-off, `ultrafast` … `veryslow` |
| `VIDEO_ENCODER` | `x264` | `vaapi` encodes on an Intel GPU instead (see below) |
| `VAAPI_DEVICE` | `/dev/dri/renderD128` | GPU device for `vaapi` |
| `STATIC_DIR` | `./dist` | Built client that `bun run start` serves |
| `STABLE_SECONDS` | `10` | A new file shows once it hasn't been modified for this long, so half-copied files stay hidden |

To try it on a dev machine: `cp .env.local.example .env.local` (points `MEDIA_DIR` at the git-ignored `./dev-media`), `bun run dev`, then `bun run fake-download` in another terminal.

## Conversion

Nothing converts automatically: each row has a column per output profile (Kids, Ours) with a **Convert** button. Requests queue first-in first-out, `MAX_CONCURRENT_CONVERSIONS` at a time, and ffmpeg runs under `nice` so the server stays responsive. Running conversions can be stopped, queued ones removed, and failed ones retried.

### Batches and the queue

For a whole season at once, type in the filter box (every word must appear in the path, e.g. `bluey s02`), tick the header checkbox, and press **Kids** or **Ours** in the selection bar. Batches are queued in natural path order (S01E02 before S01E10), whatever the table is sorted by; anything already done or queued is skipped, and failed ones are retried.

The **queue drawer** slides in from the right, opened by the **Queue** button at the end of the library's filter row (it shows `3/13` while converting, with the full summary in its tooltip) or automatically when a batch is queued. The page behind it is dimmed while it's open; Escape, the close button or a click on the dimmed page closes it. It lists the entries in order with each one's state, plus overall progress and an estimate of time left (from each source's duration and the speed of recent jobs for that profile). The queue runs as soon as something is added. **Pause** suspends the running ffmpeg (`SIGSTOP`, so it frees the CPU/GPU but loses nothing) and holds the rest; **Resume** carries on where it stopped. Finished entries stay listed until **Clear finished**.

The queue is saved to `OUTPUT_DIR/.vidorama-queue.json` on every change, so it survives a restart: waiting entries (and the paused state) carry on, a conversion that was mid-way starts again from the beginning, and entries whose video has since gone are dropped. On shutdown the server kills its ffmpeg processes, including suspended ones.

| Profile | Video | Audio | For |
| --- | --- | --- | --- |
| Kids | H.264 High, up to 720p, always x264, CRF 23, max 1.3 Mbps (about 1 GB per 100 min at most) | AAC stereo 96k | iPad Air 2, iPad 6th Gen |
| Ours | H.264 High, up to 1080p, GPU when available (QP 23), else x264 CRF 21, max 6 Mbps | AAC stereo 160k | iPad 11th Gen |

Sources are never upscaled.

**GPU encoding:** with `VIDEO_ENCODER=vaapi`, profiles marked `useHardware` (Ours) encode on the Intel GPU. It's several times faster than x264 but needs much more bitrate for the same quality, so Kids, where file size matters most, always uses x264. Only the final encode moves to the GPU (VA-API, `h264_vaapi` at constant QP; see `vaapiQp` in `profiles.ts`). Decoding, scaling and subtitle burn-in still run in software, so nothing else changes. At startup the server encodes one second of test video on the GPU; if that fails it logs why and uses x264. If a GPU encode fails part-way through a job, the job reruns in software and the row shows a warning. The main audio track is the default one (else English, else the first, skipping commentary). A **forced** subtitle track, if present, is burned into the picture. Picture-based subtitles (PGS/DVD) work with any ffmpeg; text ones (SRT/ASS) need ffmpeg built with libass (the `subtitles` filter). Homebrew's ffmpeg lacks it, so on a Mac those convert without subtitles and the row shows a warning. The server logs what it found at startup.

Finished files are the record: a restart rediscovers them from `OUTPUT_DIR`, and deleting one by hand resets that row. Failed states shown in the table are in memory only (the queue panel keeps its own record until cleared). Files are written as `.partial` and renamed when complete; leftovers are removed at startup. Encoder settings live in `src/server/convert/profiles.ts`.

## Downloads

### Files page

`/files` lists every converted file (from `OUTPUT_DIR`, so including outputs whose source has since been deleted), with a filter, sizes and conversion dates, in the same table as the library. Switch to it with the view toggle in the nav bar (the pages slide across in step with the toggle's own animation: `ui/ViewSlider`, Binorama's Math/Table slide generalised to whole pages. As in Binorama, the shell is fixed height with the footer pinned and the content scrolling, and both pages are the height of the taller, so the slide is purely sideways), or open it directly on any device. It's deliberately static: the list is fetched when the page opens (or on Refresh, or on coming back to the tab), with no live stream. Each file has a readable, bookmarkable URL that downloads it: `/files/<profile>/<path in the media folder>.mp4`, e.g. `/files/kids/tv/Some Show/Season 1/Ep.mp4`. Only finished MP4s inside a profile folder are served there; never `.partial` files, the queue file, anything hidden, or anything outside `OUTPUT_DIR`.

Each row ends with a bin button that permanently deletes the video, after a confirmation naming what goes: the source file and its converted files (which would otherwise be stranded with nothing listing them), cancelling any queued conversions. It's for freeing space once a video is on the iPads. If Radarr or Sonarr still monitor it, they may treat it as missing and download it again; their **Unmonitor Deleted Movies / Episodes** settings (Settings → Media Management) prevent that.

A Ready output has a download button linking to `/download/<video id>/<profile>`, and each name in the table links to `/download/<video id>/original`, the source file as it is, to check it (audio, subtitles) before converting. The server looks the file up by id (the URL never carries a file path), sends it as an attachment named after the source (`Some.Film.2024.mp4`), and supports range requests, so an interrupted download can resume.

## Running it for real (and testing from an iPad)

`bun run dev` is for development: Vite serves the client on :5173 and proxies `/trpc` and `/download` to the Bun server. Vite only listens on localhost.

For everything else: `bun run build && bun run start`. The Bun server then hosts the whole app on :3001, on all network interfaces, so an iPad on the same network can open `http://<machine name>.local:3001` and download straight into Files. (On a Mac, allow the incoming connection if the firewall asks.)

## Docker

`Dockerfile` builds one image: Bun, Debian's ffmpeg (with libx264 and libass, so forced text subtitles do get burned in), the server, and the built client. The container listens on 3001 and expects:

| Mount | Access | Meaning |
| --- | --- | --- |
| `/data/media` | read-write | The media library (`movies/`, `tv/`); write access is only for deleting videos |
| `/data/converted` | read-write | Converted MP4s |

Run it as the user that owns those folders (`--user <uid>:<gid>`), with `--init` so ffmpeg processes are reaped. For GPU encoding, also pass `--device /dev/dri --group-add <gid of /dev/dri/renderD128> -e VIDEO_ENCODER=vaapi`. The image includes the i965 VA-API driver for older Intel GPUs. Any setting from the Configuration table can be overridden with `-e`, e.g. `-e X264_PRESET=fast`.

**Publishing:** `.github/workflows/docker.yml` type-checks, builds and pushes `ghcr.io/justinware/vidorama:latest` (and `:sha-<commit>`) on every push to `main`. The media server's setup scripts (`vidorama.sh` in the media-config repo) pull `:latest` and publish it on port 8085. The image is private, so the server needs a one-time `docker login ghcr.io` with a GitHub token that has `read:packages`.

## Where things live

- `src/shared/` — types shared by client and server (the `Video` and `QueueSnapshot` models, profiles, download URLs).
- `src/server/` — Bun HTTP server (`index.ts`: tRPC, download and static routes; `http/` holds the download and static handlers), tRPC setup (`trpc.ts`), root router (`router.ts`, exports the `AppRouter` type), `config.ts` (env vars), `convert/` (ffprobe stream picking, the ffmpeg runner, output paths, the persisted queue and its router), and `videos/` (in-memory `VideoStore`, the `MediaWatcher` that syncs it with `MEDIA_DIR`, and the router).
- `src/client/` — React app: tRPC/React Query wiring (`trpc.ts`, `main.tsx`), the `<Shell>` (`App.tsx`), `live.ts` (the one live stream: library, progress and queue, see below), `page.ts` / `PageToggle.tsx` (the two pages and the nav bar toggle between them), `ui/ViewSlider` (the slide between them), `files/` (the Files page), `queue/` (queue context, actions and drawer state, `QueueDrawer`, its nav bar `QueueButton`, and `summary.ts`), `ui/` (shared icon-button actions), and `videos/` (`useVideos` / `useConversionProgress`, derived from the live stream, the TanStack Table v9 `VideoTable`, rendered by the shared `ui/DataTable` with its `SelectionBar`, `OutputCell` for each profile column, and `DeleteVideo`).
- `index.html` / `public/site.webmanifest` — page title, meta description and icons.

Everything live reaches the page over a single server-sent-events stream (`live.onUpdate`, see `src/shared/live.ts`). Keep it to one: over plain http a browser allows only six connections per server across all its tabs, and each open stream holds one, so a stream per kind used them all up with two tabs open and downloads then hung.

In dev, Vite proxies `/trpc`, `/download` and the `.mp4` URLs under `/files` to the Bun server (the `/files` page itself is the client's), so the client always uses a relative URL.

The favicons in `public/` are drawn in `cyan` with the letter `V`. To change either, edit the `favicons` script in `package.json` and run it again — and keep `logoLetter` in `src/client/App.tsx` matching.
