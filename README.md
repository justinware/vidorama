# Vidorama

Video converter and download tool

A [Ware Square](https://www.npmjs.com/package/@ware-square/shell) app: a Vite + React client inside the shared `<Shell>`, talking to a Bun server over [tRPC](https://trpc.io) (batched HTTP for queries/mutations, Server-Sent Events for live updates).

## Commands

| Command            | What it does                                   |
| ------------------ | ---------------------------------------------- |
| `bun run dev`      | Start the Vite client (:5173) and Bun server (:3001) together |
| `bun run dev:client` / `dev:server` | Start either one on its own |
| `bun run build`    | Production build into `dist/`                  |
| `bun run preview`  | Serve the production build locally             |
| `bun run compile`  | TypeScript type check                          |
| `bun run fake-download [library] [name] [--mb=200] [--seconds=15]` | Simulate a download slowly landing in the local test library |
| `bun run favicons` | Regenerate `public/` favicons from the brand mark |

## Configuration

The server reads `.env` (committed defaults) and then `.env.local` (git-ignored, per machine); Vite reads the same files for the proxy port.

| Variable | Default | Meaning |
| --- | --- | --- |
| `MEDIA_DIR` | `/home/dockeruser/docker/data/media` | Media library root. Every video beneath it is listed; the first folder level (`movies/`, `tv/`) is the Library column. The server needs read access, so run it as the user owning the media. |
| `PORT` | `3001` | Bun server port |
| `SCAN_INTERVAL_SECONDS` | `60` | Full rescan cadence, a safety net for missed watch events |
| `STABLE_SECONDS` | `10` | A new file shows once it hasn't been modified for this long, so half-copied files stay hidden |

To try it on a dev machine: `cp .env.local.example .env.local` (points `MEDIA_DIR` at the git-ignored `./dev-media`), `bun run dev`, then `bun run fake-download` in another terminal.

## Where things live

- `src/shared/` — types shared by client and server (the `Video` model).
- `src/server/` — Bun HTTP server (`index.ts`), tRPC setup (`trpc.ts`), root router (`router.ts`, exports the `AppRouter` type), `config.ts` (env vars), and `videos/` (in-memory `VideoStore`, the `MediaWatcher` that syncs it with `MEDIA_DIR`, and the router).
- `src/client/` — React app: tRPC/React Query wiring (`trpc.ts`, `main.tsx`), the `<Shell>` (`App.tsx`), and `videos/` (`useVideos` subscription hook + TanStack Table v9 `VideoTable`).
- `index.html` / `public/site.webmanifest` — page title, meta description and icons.

In dev, Vite proxies `/trpc` to the Bun server, so the client always uses a relative URL.

The favicons in `public/` are drawn in `cyan` with the letter `V`. To change either, edit the `favicons` script in `package.json` and run it again — and keep `logoLetter` in `src/client/App.tsx` matching.
