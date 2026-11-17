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
| `bun run favicons` | Regenerate `public/` favicons from the brand mark |

## Where things live

- `src/shared/` — types shared by client and server (the `Video` model).
- `src/server/` — Bun HTTP server (`index.ts`), tRPC setup (`trpc.ts`), root router (`router.ts`, exports the `AppRouter` type), and `videos/` (in-memory `VideoStore` + its router).
- `src/client/` — React app: tRPC/React Query wiring (`trpc.ts`, `main.tsx`), the `<Shell>` (`App.tsx`), and `videos/` (`useVideos` subscription hook + TanStack Table v9 `VideoTable`).
- `index.html` / `public/site.webmanifest` — page title, meta description and icons.

In dev, Vite proxies `/trpc` to the Bun server, so the client always uses a relative URL.

The favicons in `public/` are drawn in `cyan` with the letter `V`. To change either, edit the `favicons` script in `package.json` and run it again — and keep `logoLetter` in `src/client/App.tsx` matching.
