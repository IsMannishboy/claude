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
# "api..." = api plus the workspace packages it depends on.
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm install --frozen-lockfile --filter "api..."

# --- build + self-contained production bundle (dist, drizzle, prod node_modules) ---
FROM deps AS build
COPY apps/api apps/api
RUN pnpm --filter api build
RUN --mount=type=cache,id=pnpm-store,target=/root/.local/share/pnpm/store,sharing=locked \
    pnpm --filter api deploy --legacy --prod /out

# --- runtime ---
FROM node:22.23.5-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /out ./
USER app
EXPOSE 4000
# Drizzle migrations from ./drizzle are applied on startup.
CMD ["node", "dist/main.js"]
