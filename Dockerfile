# syntax=docker/dockerfile:1

# Debian-slim (not Alpine): ffmpeg-static ships a prebuilt glibc-linked
# binary, so an Alpine/musl base would fail to run it without extra
# compatibility packages.
FROM node:24-bookworm-slim AS build

WORKDIR /app

# python3/make/g++: @discordjs/opus is a native addon. If npm's prebuilt
# binary doesn't match this image's Node ABI/glibc, node-gyp falls back to
# compiling from source, which needs this toolchain present.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Matches the pinned `packageManager` field in package.json.
RUN corepack enable && corepack prepare pnpm@12.3.4 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# src/claude-reply/persona-data.ts is gitignored, so a build from a plain git
# checkout (Railway, CI) won't have it on disk. `pnpm build` runs
# scripts/generate-persona-data.mjs first, which writes that file from
# PERSONA_DATA_JSON if it isn't already present — see README "Self-hosting".
# Railway injects service variables as build args for Dockerfile builds, so
# declaring the ARG here is enough to surface it to that script via ENV.
ARG PERSONA_DATA_JSON
ENV PERSONA_DATA_JSON=$PERSONA_DATA_JSON

COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

# Same native-addon fallback as the build stage — this stage reinstalls
# deps from scratch rather than reusing the build stage's node_modules.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@12.3.4 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=build /app/dist ./dist

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "dist/index.js"]
