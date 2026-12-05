# syntax=docker/dockerfile:1
# Build context: repository root (see docker-compose.yml).

FROM node:22.23.5-alpine AS base
RUN npm install -g pnpm@11.18.0
WORKDIR /repo

# --- dependencies (cached until a lockfile / package.json changes) ---
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
# Shared contracts (small, built by its "prepare" script during install).
COPY packages/contracts packages/contracts
# "web..." = web plus the workspace packages it depends on.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --filter "web..."

# --- build ---
FROM deps AS build
COPY apps/web apps/web
# Rewrites (/v1/* -> api) are resolved at build time, so the api address is a build arg.
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL \
    NEXT_TELEMETRY_DISABLED=1 \
    # payload.config requires these to load; real values are injected at runtime.
    PAYLOAD_SECRET=build-time-placeholder \
    DATABASE_URL=postgres://build:build@localhost:5432/build
RUN pnpm --filter web build

# --- seed runner: full sources + dev deps, never shipped ---
# docker compose --profile seed run --rm seed [all|catalog|orders|reset]
FROM build AS seed
# Fonts so generated product images can render Cyrillic titles.
RUN apk add --no-cache font-dejavu fontconfig
ENV HOME=/tmp
ENTRYPOINT ["pnpm", "--filter", "web", "seed"]
CMD ["all"]

# --- runtime: Next.js standalone output, no dev dependencies ---
FROM node:22.23.5-alpine AS runner
WORKDIR /app
ARG API_INTERNAL_URL=http://api:4000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    API_INTERNAL_URL=$API_INTERNAL_URL \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    MEDIA_DIR=/data/media
RUN addgroup -S app && adduser -S app -G app \
    && mkdir -p /data/media && chown app:app /data/media
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
USER app
EXPOSE 3000
# Payload applies pending migrations on startup (prodMigrations).
CMD ["node", "apps/web/server.js"]
