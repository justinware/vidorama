# Vidorama: one container running the Bun server, which hosts the built client, the tRPC API and
# downloads, and runs ffmpeg for conversions.
#
# Run it as the user that owns the media (no root needed), with the media and output folders both
# writable, e.g.:
#
#   docker run --init --user 1000:1000 -p 8085:3001 \
#     -v /path/to/media:/data/media -v /path/to/converted:/data/converted \
#     ghcr.io/justinware/vidorama:latest
#
# Deleting a source file from the library needs the media folder writable. Mount it with :ro if
# you'd rather Vidorama never touched it: everything else still works, and that delete just says
# it isn't allowed.
#
# For Intel GPU encoding add: --device /dev/dri --group-add <gid of /dev/dri/renderD128> \
#   -e VIDEO_ENCODER=vaapi

# ---- Build the client -------------------------------------------------------------------------
FROM oven/bun:1.4.4-slim AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN bun run build

# ---- Runtime ----------------------------------------------------------------------------------
FROM oven/bun:1.4.4-slim
WORKDIR /app

# Debian's ffmpeg includes libx264 and libass (so forced text subtitles can be burned in) and
# VA-API support. i965-va-driver is the VA-API driver for older Intel GPUs (Sandy Bridge to
# Skylake era), such as the 2011 Mac Mini's HD Graphics 3000.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg i965-va-driver \
  && rm -rf /var/lib/apt/lists/*

# Runtime dependencies only: the server runs TypeScript directly and needs no build tooling.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY src/server ./src/server
COPY src/shared ./src/shared
COPY --from=build /app/dist ./dist

# Container paths; mount the real folders here. Set as env, they take precedence over any .env.
# HOME points somewhere writable whatever --user the container runs as. LIBVA_DRIVER_NAME picks
# the i965 driver; it only matters when VIDEO_ENCODER=vaapi and a GPU is passed in.
ENV NODE_ENV=production \
  PORT=3001 \
  MEDIA_DIR=/data/media \
  OUTPUT_DIR=/data/converted \
  STATIC_DIR=/app/dist \
  HOME=/tmp \
  LIBVA_DRIVER_NAME=i965

EXPOSE 3001

# Non-root by default; `docker run --user` overrides it with the media owner's ids.
USER bun

CMD ["bun", "src/server/index.ts"]
