# Production image of the Gründungsplattform.
# Build:  docker compose --profile app build
# Run:    docker compose --profile app up -d   (runs migrations on start)
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
# The built server is self-contained; the sources are kept only for the
# migration and seed scripts (tsx) that run against the same schema files.
COPY --from=build /app /app
# Uploaded files. A named volume mounted here takes over this ownership.
RUN mkdir -p /app/.data/storage && chown -R node:node /app/.data
USER node
EXPOSE 3000
# Apply migrations, then start. Seed demo data explicitly with `pnpm db:seed`.
# Calls tsx directly: no package manager (and no download) is needed at runtime.
CMD ["sh", "-c", "node_modules/.bin/tsx --tsconfig tsconfig.tools.json scripts/db-migrate.ts && node .output/server/index.mjs"]
