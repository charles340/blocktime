import { join } from 'node:path';
import { createApp } from './app';
import { authConfigFromEnv, type AuthConfig } from './auth/config';
import { openDatabase } from './db/client';
import { env } from './env';
import { gracefulShutdown } from './shutdown';
import { UPSTREAM_TIMEOUT_MS } from './weather/upstream';

// A setup mistake gets its message and an exit, as a stack trace is noise.
function refuseToStart(message: string): never {
  console.error(message);
  process.exit(1);
}

let auth: AuthConfig;
try {
  auth = authConfigFromEnv(env);
} catch (err) {
  refuseToStart(err instanceof Error ? err.message : String(err));
}

if (
  env.WEB_DIST &&
  !(await Bun.file(join(env.WEB_DIST, 'index.html')).exists())
) {
  refuseToStart(
    `WEB_DIST is ${env.WEB_DIST}, but there is no index.html in it. Build the web app first (bun run build in apps/web).`,
  );
}

const { db, close } = await openDatabase(
  env.DATABASE_URL ? { url: env.DATABASE_URL } : { dataDir: env.PGLITE_DIR },
);
const app = createApp({
  db,
  auth,
  webDist: env.WEB_DIST,
  log: console.log,
});

const server = Bun.serve({
  port: env.PORT,
  fetch: app.fetch,
  // Bun drops a connection that is silent for 10 seconds by default, which is
  // shorter than a slow weather lookup. Seconds, with some headroom.
  idleTimeout: UPSTREAM_TIMEOUT_MS / 1000 + 10,
});
console.log(`Listening on ${server.url}`);

// A host stops a container with SIGTERM, and Ctrl+C sends SIGINT. Running as
// PID 1 in a container, the process has no default handler for either.
const shutdown = gracefulShutdown({ server, close });
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
