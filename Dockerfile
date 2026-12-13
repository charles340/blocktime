# One image for the whole site: the API serves the built web app.
#   docker build -t blocktime .
#   docker run -p 3000:3000 -e DATABASE_URL=... -e PUBLIC_URL=... blocktime
ARG BUN_VERSION=1.4.4

FROM oven/bun:${BUN_VERSION} AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN bun install --frozen-lockfile
COPY tsconfig.base.json ./
COPY apps/web apps/web
RUN cd apps/web && bun run build

FROM oven/bun:${BUN_VERSION}-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN bun install --frozen-lockfile --production --filter @blocktime/api
COPY apps/api/src apps/api/src
COPY apps/api/drizzle apps/api/drizzle
COPY --from=build /app/apps/web/dist apps/web/dist

# PGlite keeps its files here when DATABASE_URL is not set. Mount a volume on
# it, or the data goes with the container.
RUN mkdir /data && chown bun:bun /data
USER bun
ENV PORT=3000 \
    PGLITE_DIR=/data \
    WEB_DIST=/app/apps/web/dist
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["bun", "-e", "const r = await fetch(`http://localhost:${process.env.PORT}/api/health`); process.exit(r.ok ? 0 : 1)"]

# Exec form, so bun is PID 1 and receives SIGTERM itself.
CMD ["bun", "apps/api/src/index.ts"]
