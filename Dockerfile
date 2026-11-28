# syntax=docker/dockerfile:1

# Debian-slim (not Alpine): ffmpeg-static ships a prebuilt glibc-linked
# binary, so an Alpine/musl base would fail to run it without extra
# compatibility packages.
FROM node:24-bookworm-slim AS build

WORKDIR /app

# Matches the pinned `packageManager` field in package.json.
RUN corepack enable && corepack prepare pnpm@12.3.4 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Requires src/claude-reply/persona-data.ts to already exist in the build
# context (gitignored, copied by Docker like any other tracked-or-not file
# under src/) — see README "Self-hosting" for why this fails the image
# build rather than container start.
COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@12.3.4 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY --from=build /app/dist ./dist

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://localhost:' + (process.env.PORT || 3000) + '/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "dist/index.js"]
